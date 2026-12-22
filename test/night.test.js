// The night loop: a whole night on a fake clock, resume after a restart, and resume of a
// package interrupted mid-workflow from its Omega checkpoint.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { describe, it } = require('node:test');
const { createNightContext, runNight, processItem } = require('../src/night');
const { writeJsonAtomic } = require('../src/state');
const { readLogLines } = require('../src/log');
const { buildQueue } = require('../src/queue');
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
