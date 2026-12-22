// src/night.js
// The night loop. Runs for NIGHT_HOURS: scans the target repository, processes the queue one
// package at a time with the Omega item workflow, waits RESCAN_MINUTES when the queue is empty,
// rescans, and writes the morning report at the end. It never stops to ask the human:
// questions go in the report and the item is skipped.
//
// Crash safety (pull-the-plug test):
//   state/night.json       the night window; a restart before its end resumes the same night
//   state/queue.json       every package and its status, written atomically after each change
//   state/checkpoint.json  the Omega checkpoint of the package in progress, written after each
//                          superstep (as in cookbook 39); on restart, runner.resume() continues it
const fs = require('fs');
const path = require('path');
const { loadEnvFile, readConfig, missingSettings } = require('./config');
const { writeJsonAtomic, readJson } = require('./state');
const { appendLogLine } = require('./log');
const { createStore } = require('./store');
const { createModel } = require('./model');
const { createAgents } = require('./agents');
const { createRunner } = require('./runner');
const { createNightTools, scanTarget } = require('./night_tools');
const { buildScanWorkflow, buildItemWorkflow } = require('./workflow');
const { createGit } = require('./tools/git');
const { createNpm } = require('./tools/npm');
const { createGitHubClient } = require('./tools/github');
const { createSonarClient } = require('./tools/sonar');
const { revertUpdate } = require('./tools/revert');
const { writeMorningReport } = require('./report');

const HEARTBEAT_MS = 10 * 60 * 1000;
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const nightFile = (stateDir) => path.join(stateDir, 'night.json');
const checkpointFile = (stateDir) => path.join(stateDir, 'checkpoint.json');
const logFileFor = (runsDir, night) => path.join(runsDir, `${night.startedAt.slice(0, 10)}.jsonl`);

function createLogger(file, echo) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  return (entry) => {
    const line = { agent: entry.agent, package: entry.package || null, step: entry.step, result: entry.result, durationMs: entry.durationMs || 0 };
    appendLogLine(file, line);
    if (echo) echo(`${new Date().toISOString()} ${line.agent} ${line.step}${line.package ? ` ${line.package}` : ''}`);
  };
}

// Resumes tonight's night if it has not ended, otherwise starts a new one (and archives
// the previous queue, so last night's fixed packages are not mixed with tonight's).
async function loadOrStartNight(config, now) {
  await fs.promises.mkdir(config.stateDir, { recursive: true });
  const file = nightFile(config.stateDir);
  if (fs.existsSync(file)) {
    const night = await readJson(file);
    if (now < Date.parse(night.endsAt)) return { night, resumed: true };
    const queueFile = path.join(config.stateDir, 'queue.json');
    if (fs.existsSync(queueFile)) await fs.promises.rename(queueFile, path.join(config.stateDir, `queue-${night.startedAt.replace(/[:.]/g, '-')}.json`));
    if (fs.existsSync(checkpointFile(config.stateDir))) await fs.promises.unlink(checkpointFile(config.stateDir));
  }
  const night = {
    startedAt: new Date(now).toISOString(),
    endsAt: new Date(now + config.nightHours * 60 * 60 * 1000).toISOString(),
  };
  await writeJsonAtomic(file, night);
  return { night, resumed: false };
}

function checkpointSaver(stateDir, key) {
  return async (event) => {
    if (event.kind !== 'workflow.checkpointed') return;
    await writeJsonAtomic(checkpointFile(stateDir), { key, workflowRunId: event.workflowRunId, checkpoint: event.checkpoint });
  };
}

async function readCheckpoint(stateDir, key) {
  const file = checkpointFile(stateDir);
  if (!fs.existsSync(file)) return null;
  const saved = await readJson(file);
  return saved.key === key ? saved : null;
}

async function clearCheckpoint(stateDir) {
  await fs.promises.rm(checkpointFile(stateDir), { force: true });
}

function runError(run) {
  if (!run) return 'no result';
  if (run.statusReason) return run.statusReason;
  const failed = (run.steps || []).find((s) => s.status === 'failed');
  if (failed) return `step ${failed.nodeId} failed: ${failed.error || 'unknown error'}`;
  return `workflow ended ${run.status}`;
}

const itemInput = (item) => ({
  key: item.key, name: item.name, current: item.current, version: item.version, severity: item.severity,
  reason: item.reason, advisoryText: (item.advisories || []).join(', ') || 'none (outdated only)',
});

async function backToBase({ git, npm, config }) {
  try {
    await git.checkout(config.baseBranch);
    await npm.ci();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function processItem(ctx, item) {
  const { store, config, log } = ctx;
  const started = ctx.clock();
  const saved = item.status === 'in_progress' ? await readCheckpoint(config.stateDir, item.key) : null;
  if (item.status !== 'in_progress') {
    await store.update(item.key, { status: 'in_progress', startedAt: new Date(started).toISOString() });
  }
  log({ agent: 'NightWatch', package: item.key, step: saved ? 'resume_from_checkpoint' : 'start_item', result: { severity: item.severity, branch: item.branch } });

  let run = null;
  try {
    const runner = ctx.makeRunner(checkpointSaver(config.stateDir, item.key));
    run = saved
      ? await runner.resume(ctx.workflows.item, { input: saved.checkpoint.state.input }, { checkpoint: saved.checkpoint })
      : await runner.run(ctx.workflows.item, { input: itemInput(item) });
  } catch (err) {
    run = { status: 'failed', statusReason: err.message };
  }

  const facts = store.get(item.key);
  const note = run && run.status === 'succeeded' ? String(run.output || '') : null;
  let patch;
  if (facts.decide && facts.decide.accepted) {
    // The gate in code accepted the update; a missing explanation does not change that.
    patch = { status: 'fixed', prUrl: facts.open_pr.prUrl, verifierNote: note };
    // The PR branch stays on GitHub; locally, go back to the base branch so later scans and
    // updates start from it, not from this update's branch.
    patch.backToBase = await backToBase(ctx);
  } else if (facts.decide) {
    patch = { status: 'failed', failReason: facts.decide.reason, verifierNote: note };
  } else {
    // The workflow stopped before a verdict: undo whatever was started, then record why.
    const failReason = `the workflow stopped before a verdict: ${runError(run)}`;
    const cleanup = item.branch
      ? await revertUpdate(ctx, { branch: item.branch, base: config.baseBranch, prNumber: facts.open_pr && facts.open_pr.prNumber, reason: failReason })
      : null;
    log({ agent: 'Verifier', package: item.key, step: 'cleanup_after_error', result: cleanup });
    patch = { status: 'failed', failReason, revert: cleanup };
  }
  await store.update(item.key, { ...patch, finishedAt: new Date(ctx.clock()).toISOString() });
  await clearCheckpoint(config.stateDir);
  log({ agent: 'NightWatch', package: item.key, step: 'finish_item', result: { status: patch.status, reason: patch.failReason || null, prUrl: patch.prUrl || null }, durationMs: ctx.clock() - started });
}

async function rescan(ctx) {
  const { store, log } = ctx;
  let found = null;
  let scoutNote = null;
  try {
    const run = await ctx.makeRunner().run(ctx.workflows.scan, { input: {} });
    const scanStep = (run.steps || []).find((s) => s.nodeId === 'scan_dependencies' && s.status === 'succeeded');
    if (scanStep) found = scanStep.output.content;
    if (run.status === 'succeeded') scoutNote = String(run.output || '');
    else log({ agent: 'Scout', step: 'scout_unavailable', result: { error: runError(run) } });
  } catch (err) {
    log({ agent: 'Scout', step: 'scout_unavailable', result: { error: err.message } });
  }
  try {
    if (!found) found = await scanTarget(ctx);
  } catch (err) {
    log({ agent: 'Scout', step: 'scan_failed', result: { error: err.message } });
    return;
  }
  const queued = await store.addNew(found.queue, 'queued');
  const skipped = await store.addNew(found.skipped.map((s) => ({ ...s, failReason: s.question })), 'skipped');
  log({ agent: 'Scout', step: 'rescan', result: { newQueued: queued.length, newSkipped: skipped.length, scoutNote } });
}

async function runNight(ctx) {
  const { config, store } = ctx;
  const { night, resumed } = await loadOrStartNight(config, ctx.clock());
  ctx.night = night;
  ctx.logFile = logFileFor(config.runsDir, night);
  ctx.log = createLogger(ctx.logFile, ctx.echo);
  await store.load();
  ctx.log({ agent: 'NightWatch', step: resumed ? 'night_resumed' : 'night_started', result: { startedAt: night.startedAt, endsAt: night.endsAt, model: config.model } });

  const endsAt = Date.parse(night.endsAt);
  const rescanMs = config.rescanMinutes * 60 * 1000;
  let lastScan = -Infinity;
  while (ctx.clock() < endsAt) {
    const pending = store.next();
    if (pending) {
      await processItem(ctx, pending);
      continue;
    }
    if (ctx.clock() - lastScan >= rescanMs) {
      await rescan(ctx);
      lastScan = ctx.clock();
      continue;
    }
    const items = store.all();
    ctx.log({ agent: 'NightWatch', step: 'heartbeat', result: { endsAt: night.endsAt, total: items.length, fixed: items.filter((i) => i.status === 'fixed').length, failed: items.filter((i) => i.status === 'failed').length } });
    const wait = Math.min(HEARTBEAT_MS, endsAt - ctx.clock(), lastScan + rescanMs - ctx.clock());
    await ctx.sleep(Math.max(wait, 0));
  }
  ctx.log({ agent: 'NightWatch', step: 'night_finished', result: { endsAt: night.endsAt } });
  return writeMorningReport(ctx);
}

function createNightContext(config, overrides = {}) {
  const ctx = {
    config,
    store: createStore(config.stateDir),
    clock: Date.now,
    sleep: defaultSleep,
    log: () => {},
    git: createGit(config.targetDir),
    npm: createNpm(config.targetDir),
    github: createGitHubClient(config.owner, config.repo, config.githubToken),
    sonar: createSonarClient({ host: config.sonarHost, token: config.sonarToken, projectKey: config.sonarProjectKey }),
    sonarOpts: {},
    ...overrides,
  };
  ctx.model = ctx.model || createModel(config);
  ctx.agents = createAgents(ctx.model);
  ctx.tools = createNightTools(ctx);
  ctx.workflows = { scan: buildScanWorkflow(ctx.agents), item: buildItemWorkflow(ctx.agents) };
  ctx.makeRunner = (onEvent) => createRunner({ model: ctx.model, tools: ctx.tools, agents: ctx.agents, onEvent });
  return ctx;
}

async function main() {
  loadEnvFile();
  const config = readConfig();
  const missing = missingSettings(config);
  if (missing.length > 0) {
    console.error(`Night Watch cannot start. Missing or invalid settings in .env: ${missing.join(', ')}`);
    process.exitCode = 1;
    return;
  }
  if (!process.env.OMEGA_TRACE_FILE) process.env.OMEGA_TRACE_FILE = path.join(config.rootDir, '.omega', 'trace.json');
  const ctx = createNightContext(config, { echo: (line) => console.log(line) });
  const reportFile = await runNight(ctx);
  console.log(`Morning report: ${reportFile}`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}

module.exports = { runNight, processItem, rescan, loadOrStartNight, createNightContext, readCheckpoint, HEARTBEAT_MS };
