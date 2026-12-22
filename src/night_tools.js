// src/night_tools.js
// The Omega tools of the Night Watch workflows. Each one wraps an allowlisted tool from
// src/tools/, records what it found on the queue item (state/queue.json) and logs one line.
// Per-package tools take the queue item key, so a resumed run reads the same facts.
const fs = require('fs');
const path = require('path');
const { tool } = require('@future-agi/omega-core');
const { scanDependencies } = require('./tools/scan_dependencies');
const { applyUpdate } = require('./tools/apply_update');
const { runTests } = require('./tools/run_tests');
const { openPr } = require('./tools/open_pr');
const { sonarGate } = require('./tools/sonar_gate');
const { failedConditions } = require('./tools/sonar');
const { revertUpdate } = require('./tools/revert');
const { buildQueue } = require('./queue');
const { decide } = require('./verdict');

const PR_FOOTER = '\n\n---\nOpened by Night Watch, a dependency night crew running on Omega. Tests passed before this PR was opened; it stays open only if the SonarQube quality gate passes. Night Watch never merges.';

function readDirectDeps(targetDir) {
  const pkg = JSON.parse(fs.readFileSync(path.join(targetDir, 'package.json'), 'utf8'));
  return { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
}

function summarizeQueue(queue, skipped) {
  const lines = queue.map((it, i) => `${i + 1}. ${it.name} ${it.current} -> ${it.version} (${it.severity}; ${it.reason})`);
  if (skipped.length > 0) lines.push(`Not fixable by Night Watch: ${skipped.map((s) => `${s.name} (${s.severity})`).join(', ')}`);
  return lines.length > 0 ? lines.join('\n') : 'Nothing to update.';
}

// Scan step shared by the scan workflow and the fallback used when the model is down.
async function scanTarget(ctx) {
  const { audit, outdated } = await (ctx.scan || scanDependencies)(ctx.config.targetDir);
  const deps = (ctx.readDirectDeps || readDirectDeps)(ctx.config.targetDir);
  const { queue, skipped } = buildQueue(audit, outdated, deps);
  return { queue, skipped, summary: summarizeQueue(queue, skipped) };
}

function createNightTools(ctx) {
  const { store, config } = ctx;
  const log = (entry) => ctx.log(entry);
  const base = config.baseBranch;

  const itemStep = (agent, step, fn) => async (args) => {
    const started = Date.now();
    const item = store.get(args.key);
    if (!item) throw new Error(`unknown queue item ${args.key}`);
    const result = await fn(item, args);
    await store.update(item.key, { [step]: result });
    log({ agent, package: item.key, step, result, durationMs: Date.now() - started });
    return result;
  };
  const keyOnly = { key: 'string' };

  return [
    tool({
      name: 'scan_dependencies',
      description: 'Run npm audit and npm outdated in the target repository and build the queue ordered by severity.',
      inputSchema: {},
      execute: async () => {
        const started = Date.now();
        const result = await scanTarget(ctx);
        log({ agent: 'Scout', package: null, step: 'scan_dependencies', result: { queued: result.queue.length, skipped: result.skipped.length }, durationMs: Date.now() - started });
        return result;
      },
    }),
    tool({
      name: 'apply_update',
      description: 'Create or reuse the nightwatch/ branch, install the chosen version and commit it.',
      inputSchema: keyOnly,
      execute: itemStep('Fixer', 'apply_update', (item) => applyUpdate(ctx, { name: item.name, version: item.version, branch: item.branch, base })),
    }),
    tool({
      name: 'run_tests',
      description: 'Run npm test on the update branch.',
      inputSchema: keyOnly,
      execute: itemStep('Verifier', 'run_tests', () => runTests(ctx)),
    }),
    tool({
      name: 'open_pr',
      description: 'Push the nightwatch/ branch and open its pull request, or return the existing one.',
      inputSchema: { key: 'string', body: 'string' },
      execute: itemStep('Verifier', 'open_pr', async (item, { body }) => {
        try {
          await ctx.git.pushBranch(item.branch);
          const title = `Night Watch: update ${item.name} to ${item.version}`;
          const pr = await openPr(ctx.github, item.branch, base, title, `${body || title}${PR_FOOTER}`);
          return { opened: true, prNumber: pr.number, prUrl: pr.html_url, reused: pr.reused };
        } catch (err) {
          return { opened: false, error: err.message };
        }
      }),
    }),
    tool({
      name: 'sonar_gate',
      description: 'Poll the SonarQube Cloud quality gate of the pull request.',
      inputSchema: keyOnly,
      execute: itemStep('Verifier', 'sonar_gate', async (item) => {
        try {
          const gate = await sonarGate(ctx.sonar, item.open_pr.prNumber, ctx.sonarOpts);
          return { ...gate, failed: failedConditions(gate.conditions) };
        } catch (err) {
          return { status: null, error: err.message };
        }
      }),
    }),
    tool({
      name: 'decide',
      description: 'Accept the update only if it was applied, tests pass, the PR is open and the quality gate is OK.',
      inputSchema: keyOnly,
      execute: itemStep('Verifier', 'decide', (item) => decide(item)),
    }),
    tool({
      name: 'revert',
      description: 'Close the pull request, delete the nightwatch/ branch locally and on GitHub, and check out the base branch.',
      inputSchema: keyOnly,
      execute: itemStep('Verifier', 'revert', (item) => revertUpdate(ctx, {
        branch: item.branch, base, prNumber: item.open_pr && item.open_pr.prNumber, reason: item.decide && item.decide.reason,
      })),
    }),
  ];
}

module.exports = { createNightTools, scanTarget, summarizeQueue, readDirectDeps, PR_FOOTER };
