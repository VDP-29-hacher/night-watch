// src/report.js
// Writes runs/morning-report-<date>.md from state/queue.json and the night's run log.
// The tables are built in code from the facts; the Reporter agent only writes the opening
// paragraph, and a plain paragraph is used if the model is unavailable.
const fs = require('fs');
const path = require('path');
const { readJson } = require('./state');
const { readLogLines } = require('./log');
const { buildReportWorkflow } = require('./workflow');

const byStatus = (items, status) => items.filter((it) => it.status === status);

function totals(items) {
  return {
    fixed: byStatus(items, 'fixed').length,
    failed: byStatus(items, 'failed').length,
    skipped: byStatus(items, 'skipped').length,
    notReached: items.filter((it) => it.status === 'queued' || it.status === 'in_progress').length,
  };
}

function reportFacts(items, night) {
  const t = totals(items);
  const lines = [`Night ${night.startedAt} to ${night.endsAt}. Fixed ${t.fixed}, failed ${t.failed}, skipped ${t.skipped}, not reached ${t.notReached}.`];
  for (const it of items) {
    const detail = it.status === 'fixed' ? `PR ${it.prUrl}` : (it.failReason || '');
    lines.push(`- ${it.name} ${it.current || '?'} -> ${it.version || 'no fix'} (${it.severity}): ${it.status}. ${detail}`);
  }
  return lines.join('\n');
}

function plainIntro(items) {
  const t = totals(items);
  if (items.length === 0) return 'Night Watch found nothing to update last night.';
  return `Night Watch looked at ${items.length} package(s) last night: ${t.fixed} fixed with a pull request, `
    + `${t.failed} failed and reverted, ${t.skipped} skipped with a question for you, ${t.notReached} not reached.`;
}

function renderReport({ night, items, intro, logFile, logLines }) {
  const t = totals(items);
  const out = [];
  out.push(`# Night Watch morning report, ${night.startedAt.slice(0, 10)}`, '');
  out.push(`Night: ${night.startedAt} to ${night.endsAt} (UTC). Run log: \`${path.basename(logFile)}\` (${logLines} lines).`, '');
  out.push(intro, '');
  out.push('## Totals', '', '| Fixed | Failed | Skipped | Not reached |', '| --- | --- | --- | --- |', `| ${t.fixed} | ${t.failed} | ${t.skipped} | ${t.notReached} |`, '');

  out.push('## Fixed', '');
  const fixed = byStatus(items, 'fixed');
  if (fixed.length === 0) out.push('Nothing was fixed.');
  for (const it of fixed) {
    out.push(`- **${it.name}** ${it.current} -> ${it.version} (${it.severity}): ${it.prUrl}`);
    if (it.verifierNote) out.push(`  - Verifier: ${it.verifierNote.replace(/\s+/g, ' ').trim()}`);
  }
  out.push('');

  out.push('## Failed (reverted)', '');
  const failed = byStatus(items, 'failed');
  if (failed.length === 0) out.push('Nothing failed.');
  for (const it of failed) {
    const revert = it.revert || {};
    const reverted = revert.actions ? (revert.reverted ? 'reverted' : `revert incomplete: ${revert.actions.filter((a) => !a.ok).map((a) => a.action).join(', ')}`) : 'nothing to revert';
    out.push(`- **${it.name}** ${it.current} -> ${it.version} (${it.severity}): ${it.failReason} (${reverted})`);
  }
  out.push('');

  out.push('## Skipped, with open questions for you', '');
  const skipped = byStatus(items, 'skipped');
  if (skipped.length === 0) out.push('No open questions.');
  for (const it of skipped) out.push(`- **${it.name}** (${it.severity}): ${it.failReason}`);
  out.push('');

  const notReached = items.filter((it) => it.status === 'queued' || it.status === 'in_progress');
  if (notReached.length > 0) {
    out.push('## Not reached before the end of the night', '');
    for (const it of notReached) out.push(`- ${it.name} ${it.current} -> ${it.version} (${it.severity})`);
    out.push('');
  }
  return out.join('\n');
}

async function writeIntro(ctx, items, night) {
  if (!ctx.makeRunner || !ctx.agents) return plainIntro(items);
  try {
    const run = await ctx.makeRunner().run(buildReportWorkflow(ctx.agents), { input: { facts: reportFacts(items, night) } });
    if (run.status === 'succeeded' && String(run.output || '').trim()) return String(run.output).trim();
  } catch (err) {
    // The report must be written even if the model is down.
  }
  return plainIntro(items);
}

async function writeMorningReport(ctx) {
  const { config } = ctx;
  const night = ctx.night || await readJson(path.join(config.stateDir, 'night.json'));
  const items = ctx.store.all();
  const logFile = ctx.logFile || path.join(config.runsDir, `${night.startedAt.slice(0, 10)}.jsonl`);
  const intro = await writeIntro(ctx, items, night);
  const markdown = renderReport({ night, items, intro, logFile, logLines: readLogLines(logFile).length });
  await fs.promises.mkdir(config.runsDir, { recursive: true });
  const file = path.join(config.runsDir, `morning-report-${night.startedAt.slice(0, 10)}.md`);
  await fs.promises.writeFile(file, `${markdown}\n`);
  if (ctx.log) ctx.log({ agent: 'Reporter', step: 'morning_report', result: { file: path.basename(file), ...totals(items) } });
  return file;
}

async function main() {
  // Loaded here to keep this module free of a require cycle with src/night.js.
  const { loadEnvFile, readConfig } = require('./config');
  const { createStore } = require('./store');
  const { createModel } = require('./model');
  const { createAgents } = require('./agents');
  const { createRunner } = require('./runner');
  loadEnvFile();
  const config = readConfig();
  const store = createStore(config.stateDir);
  await store.load();
  const ctx = { config, store };
  try {
    ctx.model = createModel(config);
    ctx.agents = createAgents(ctx.model);
    ctx.makeRunner = () => createRunner({ model: ctx.model, tools: [], agents: ctx.agents });
  } catch (err) {
    console.error(`Reporter model unavailable (${err.message}); writing the report without it.`);
  }
  console.log(`Morning report: ${await writeMorningReport(ctx)}`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}

// --- Task 1 additions: Mistakes and limits section ---
// Helper: finds pauses in log lines
function findPauses(logLines, minutes) {
  const result = [];
  if (!Array.isArray(logLines) || logLines.length < 2) return result;
  const msGap = minutes * 60 * 1000;
  for (let i = 1; i < logLines.length; i++) {
    const prev = Date.parse(logLines[i-1].timestamp);
    const curr = Date.parse(logLines[i].timestamp);
    const gap = curr - prev;
    if (!isNaN(prev) && !isNaN(curr) && gap > msGap) {
      result.push({
        start: new Date(prev).toISOString(),
        end: new Date(curr).toISOString(),
        minutes: Math.round(gap / 60000)
      });
    }
  }
  return result;
}

// Given all context, append "Mistakes and limits" as required
function makeMistakesSection({ items, logLines }) {
  const out = [];
  // 1. Pauses
  const pauses = findPauses(logLines, 15);
  if (pauses.length) {
    pauses.forEach(p => {
      const st = p.start.slice(11, 16), en = p.end.slice(11, 16);
      out.push(`Night Watch was paused from ${st} to ${en} UTC (${p.minutes} minutes).`);
    });
  } else {
    out.push('No pause: a log line at least every 15 minutes.');
  }
  // 2. Open PRs
  const openPRs = (items || []).filter(it => it.status === 'fixed' && it.prUrl);
  if (openPRs.length) {
    openPRs.forEach(it => {
      out.push(`Pull request for ${it.name} is open and waiting for a human review; Night Watch never merges.`);
    });
  }
  // 3. Verifier note PR mistake
  (items || []).forEach(it => {
    if (it.status === 'fixed' && it.verifierNote) {
      const m = it.verifierNote.match(/(?:accepted|approved|merged|reviewed)/i);
      if (m) {
        out.push(`The Verifier note for ${it.name} says the PR was ${m[0].toLowerCase()}; it was not: it is open, waiting for your review.`);
      }
    }
  });
  // 4. Failed reverts
  (items || []).forEach(it => {
    if (it.status === 'failed' && it.revert && it.revert.reverted === false) {
      out.push(`Failed revert for ${it.name}: actions incomplete.`);
    }
  });
  return out.length ? '## Mistakes and limits\n\n' + out.join('\n') + '\n' : '';
}

// Patch the report: insert after Skipped
function patchedRenderReport(args, renderFn) {
  const { night, items, intro, logFile, logLines } = args;
  if (!night) night = {startedAt:'',endsAt:''};
  const render = renderFn || renderReport;
  let out = render({ night, items, intro, logFile, logLines });
  // Insert the new section after Skipped
  const marker = '## Skipped, with open questions for you\n';
  const idx = out.indexOf(marker);
  if (idx !== -1) {
    const idx2 = out.indexOf('\n', idx + marker.length);
    let pre = out.slice(0, idx2 + 1);
    let post = out.slice(idx2 + 1);
    out = pre + makeMistakesSection({ items, logLines: logLines || [] }) + post;
  } else {
    out = out + '\n' + makeMistakesSection({ items, logLines: logLines || [] });
  }
  return out;
}

module.exports = { writeMorningReport, renderReport, reportFacts, plainIntro, totals, findPauses, makeMistakesSection, patchedRenderReport };
