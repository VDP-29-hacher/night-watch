// The night loop: a whole night on a fake clock, resume after a restart, and resume of a
// package interrupted mid-workflow from its Omega checkpoint.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { describe, it } = require('node:test');
const { createNightContext, runNight, processItem, loadOrStartNight } = require('../src/night');
const { writeJsonAtomic } = require('../src/state');
const { readLogLines } = require('../src/log');
const { buildQueue } = require('../src/queue');
const { writeMorningReport } = require('../src/report');
const { createFakeGit, createFakeNpm, createFakeGitHub, fakeSonar, fakeModel, tempConfig, AUDIT, OUTDATED, DEPS } = require('./helpers/fakes');

function fakeClock(start = Date.parse('2026-12-22T22:00:00Z')) {
  let now = start;
  return { clock: () => now, sleep: async (ms) => { now += ms; }, advance: (ms) => { now += ms; } };
}

function nightContext(config, extra = {}) {
  const time = extra.time || fakeClock();
  const scans = { count: 0 };
  const ctx = createNightContext(config, {
    model: fakeModel(),
    git: extra.git || createFakeGit(),
    npm: extra.npm || createFakeNpm(),
    github: extra.github || createFakeGitHub(),
    sonar: fakeSonar('OK'),
    sonarOpts: { intervalMs: 1 },
    clock: time.clock,
    sleep: time.sleep,
    scan: async () => { scans.count += 1; return { audit: AUDIT, outdated: OUTDATED }; },
    readDirectDeps: () => DEPS,
  });
  return { ctx, time, scans };
}

describe('night loop', () => {
  it('runs a whole night: scans, fixes the queue, rescans, logs heartbeats and writes the report', async () => {
    const config = tempConfig({ nightHours: 2, rescanMinutes: 30 });
    const { ctx, scans } = nightContext(config);
    const reportFile = await runNight(ctx);

    const items = ctx.store.all();
    assert.deepStrictEqual(items.map((it) => `${it.name}:${it.status}`).sort(), ['express:fixed', 'lodash:fixed', 'mkdirp:fixed', 'old-lib:skipped']);
    assert.ok(scans.count >= 4, `rescanned every 30 minutes (got ${scans.count})`);
    for (const it of items.filter((i) => i.status === 'fixed')) {
      assert.deepStrictEqual(it.backToBase, { ok: true }, `${it.name} went back to main after its PR`);
    }
    assert.strictEqual(ctx.git.current(), 'main', 'the target ends the night on the base branch');

    const lines = readLogLines(ctx.logFile);
    assert.strictEqual(lines[0].step, 'night_started');
    assert.ok(lines.some((l) => l.step === 'heartbeat'));
    assert.strictEqual(lines.at(-1).step, 'morning_report');
    assert.ok(lines.every((l) => l.timestamp && l.agent && l.step));

    const report = fs.readFileSync(reportFile, 'utf8');
    assert.match(report, /# Night Watch morning report, 2026-12-22/);
    assert.match(report, /\| 3 \| 0 \| 1 \| 0 \|/);
    assert.match(report, /old-lib.*No fixed version/);
  });

  it('after a restart, resumes the same night and skips packages already finished', async () => {
    const config = tempConfig({ nightHours: 1 });
    const time = fakeClock();
    fs.mkdirSync(config.stateDir, { recursive: true });
    const { queue } = buildQueue(AUDIT, OUTDATED, DEPS);
    await writeJsonAtomic(path.join(config.stateDir, 'night.json'), { startedAt: new Date(time.clock() - 30 * 60000).toISOString(), endsAt: new Date(time.clock() + 30 * 60000).toISOString() });
    await writeJsonAtomic(path.join(config.stateDir, 'queue.json'), {
      items: queue.map((it) => ({ ...it, status: it.name === 'lodash' ? 'queued' : 'fixed', prUrl: 'https://github.com/o/r/pull/9' })),
    });
    const npm = createFakeNpm();
    const { ctx } = nightContext(config, { time, npm });
    await runNight(ctx);

    assert.deepStrictEqual(npm.calls.install, ['lodash@4.17.21'], 'finished packages are not processed again');
    assert.strictEqual(readLogLines(ctx.logFile)[0].step, 'night_resumed');
  });

  it('resumes a package interrupted mid-workflow from its checkpoint, without re-running finished steps', async () => {
    const config = tempConfig();
    fs.mkdirSync(config.stateDir, { recursive: true });
    const npm = createFakeNpm();
    const git = createFakeGit();
    let reachedPush;
    const pushed = new Promise((resolve) => { reachedPush = resolve; });
    git.pushBranch = async () => { reachedPush(); return new Promise(() => {}); }; // the process "dies" here

    const first = nightContext(config, { git, npm });
    first.ctx.log = () => {};
    await first.ctx.store.load();
    const lodash = buildQueue(AUDIT, OUTDATED, DEPS).queue.find((it) => it.name === 'lodash');
    await first.ctx.store.addNew([lodash], 'queued');
    processItem(first.ctx, first.ctx.store.get(lodash.key)); // never finishes
    await pushed;

    // A new process: fresh store read from disk, working git.
    const git2 = createFakeGit(['main', 'nightwatch/lodash-4.17.21']);
    const second = nightContext(config, { git: git2, npm });
    const logs = [];
    second.ctx.log = (e) => logs.push(e);
    await second.ctx.store.load();
    const interrupted = second.ctx.store.next();
    assert.strictEqual(interrupted.status, 'in_progress');
    await processItem(second.ctx, interrupted);

    assert.strictEqual(second.ctx.store.get(lodash.key).status, 'fixed');
    assert.deepStrictEqual(npm.calls.install, ['lodash@4.17.21'], 'apply_update was not run again');
    assert.strictEqual(npm.calls.test, 1, 'tests were not run again');
    assert.ok(logs.some((l) => l.step === 'resume_from_checkpoint'));
    assert.ok(git2.ops.includes('push nightwatch/lodash-4.17.21'));
  });
});

describe('writeMorningReport', () => {
  it('writes a report with Mistakes and limits after Skipped items', async () => {
    const config = tempConfig({ nightHours: 2 });
    const { ctx } = nightContext(config);
    
    // Set up night and logFile like runNight does
    const { night } = await loadOrStartNight(config, Date.parse('2026-12-22T22:00:00Z'));
    ctx.night = night;
    const path = require('path');
    ctx.logFile = path.join(config.runsDir, `${night.startedAt.slice(0, 10)}.jsonl`);
    
    // Ensure runs directory exists
    const fs = require('fs');
    fs.mkdirSync(config.runsDir, { recursive: true });
    
    // Add some items: one skipped, one fixed with PR
    const { queue, skipped } = buildQueue(AUDIT, OUTDATED, DEPS);
    const skippedItem = skipped.find(it => it.name === 'old-lib');
    const fixedItem = queue.find(it => it.name === 'express');
    
    // addNew overrides status with its second argument, so add separately
    await ctx.store.addNew([skippedItem], 'skipped');
    await ctx.store.update(skippedItem.key, { failReason: 'needs decision' });
    await ctx.store.addNew([fixedItem], 'fixed');
    await ctx.store.update(fixedItem.key, { prUrl: 'https://github.com/o/r/pull/1' });
    
    // Add log lines with a pause > 15 minutes (write directly to preserve timestamps)
    const logFile = ctx.logFile;
    fs.writeFileSync(logFile,
      JSON.stringify({ agent: 'Test', step: 'start', timestamp: '2026-12-22T22:00:00Z' }) + '\n' +
      JSON.stringify({ agent: 'Test', step: 'pause', timestamp: '2026-12-22T22:20:00Z' }) + '\n' +
      JSON.stringify({ agent: 'Test', step: 'resume', timestamp: '2026-12-22T22:25:00Z' }) + '\n'
    );
    
    const reportFile = await writeMorningReport(ctx);
    const report = fs.readFileSync(reportFile, 'utf8');
    
    // Verify Mistakes and limits section exists
    assert.match(report, /## Mistakes and limits/);
    
    // Verify it comes after Skipped section items
    const skippedIdx = report.indexOf('## Skipped, with open questions for you');
    const mistakesIdx = report.indexOf('## Mistakes and limits');
    const notReachedIdx = report.indexOf('## Not reached');
    assert.ok(skippedIdx !== -1, 'Skipped section should exist');
    assert.ok(mistakesIdx !== -1, 'Mistakes section should exist');
    assert.ok(mistakesIdx > skippedIdx, 'Mistakes section should come after Skipped section');
    if (notReachedIdx !== -1) {
      assert.ok(mistakesIdx < notReachedIdx, 'Mistakes section should come before Not reached section');
    }
    
    // Verify bullet points in Mistakes section
    const mistakesSection = report.slice(mistakesIdx);
    const bulletLines = mistakesSection.split('\n').filter(l => l.trim().startsWith('- '));
    assert.ok(bulletLines.length >= 2, 'Should have bullet points for pause and open PR');
    
    // Verify pause is reported (gap between 22:00 and 22:20 = 20 min)
    assert.match(report, /paused from 22:00 to 22:20/);
    
    // Verify open PR is reported
    assert.match(report, /for express is open and waiting/);
  });
});
