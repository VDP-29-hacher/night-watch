// The item workflow end to end on Omega, with a fake model and fake git/npm/GitHub/SonarQube.
const fs = require('fs');
const assert = require('assert');
const { describe, it } = require('node:test');
const { createNightContext, processItem } = require('../src/night');
const { buildQueue } = require('../src/queue');
const { createFakeGit, createFakeNpm, createFakeGitHub, fakeSonar, fakeModel, tempConfig, AUDIT, OUTDATED, DEPS } = require('./helpers/fakes');

async function setup({ testsPass = true, gate = 'OK', installFails = false } = {}) {
  const config = tempConfig();
  fs.mkdirSync(config.stateDir, { recursive: true });
  const git = createFakeGit();
  const npm = createFakeNpm({ testsPass, installFails });
  const github = createFakeGitHub();
  const logs = [];
  const ctx = createNightContext(config, { model: fakeModel(), git, npm, github, sonar: fakeSonar(gate), sonarOpts: { intervalMs: 1 }, log: (e) => logs.push(e) });
  await ctx.store.load();
  const lodash = buildQueue(AUDIT, OUTDATED, DEPS).queue.find((it) => it.name === 'lodash');
  await ctx.store.addNew([lodash], 'queued');
  return { ctx, git, npm, github, logs, item: ctx.store.get(lodash.key) };
}

describe('item workflow', () => {
  it('accepted: branch, install, tests, PR with the Fixer description, gate OK, nothing reverted', async () => {
    const { ctx, git, npm, github, item } = await setup();
    await processItem(ctx, item);
    const done = ctx.store.get(item.key);
    assert.strictEqual(done.status, 'fixed');
    assert.strictEqual(done.prUrl, 'https://github.com/o/r/pull/1');
    assert.deepStrictEqual(npm.calls.install, ['lodash@4.17.21']);
    assert.ok(git.ops.includes('checkout -b nightwatch/lodash-4.17.21'));
    assert.ok(git.ops.includes('push nightwatch/lodash-4.17.21'));
    assert.match(github.calls.createPr[0].body, /^fixer: Package lodash/);
    assert.match(done.verifierNote, /^verifier: Update lodash@4.17.21\. Verdict: accepted/);
    assert.strictEqual(done.revert, undefined);
    assert.strictEqual(github.closed.length, 0);
  });

  it('tests fail: no PR, the branch is deleted and the base branch checked out again', async () => {
    const { ctx, git, github, item } = await setup({ testsPass: false });
    await processItem(ctx, item);
    const done = ctx.store.get(item.key);
    assert.strictEqual(done.status, 'failed');
    assert.match(done.failReason, /tests failed after the update: 1 failing: renders date/);
    assert.strictEqual(github.calls.createPr.length, 0);
    assert.ok(git.ops.includes('branch -D nightwatch/lodash-4.17.21'));
    assert.strictEqual(git.current(), 'main');
    assert.strictEqual(done.revert.reverted, true);
  });

  it('quality gate fails: the PR is closed and the branch deleted locally and on GitHub', async () => {
    const { ctx, git, github, item } = await setup({ gate: 'ERROR' });
    await processItem(ctx, item);
    const done = ctx.store.get(item.key);
    assert.strictEqual(done.status, 'failed');
    assert.match(done.failReason, /quality gate is ERROR: new_coverage 40 \(limit 80\)/);
    assert.strictEqual(github.closed[0].number, 1);
    assert.ok(git.ops.includes('push --delete nightwatch/lodash-4.17.21'));
    assert.ok(git.ops.includes('branch -D nightwatch/lodash-4.17.21'));
  });

  it('install fails: tests are not run and the item is failed with the npm error', async () => {
    const { ctx, npm, item } = await setup({ installFails: true });
    await processItem(ctx, item);
    const done = ctx.store.get(item.key);
    assert.strictEqual(done.status, 'failed');
    assert.match(done.failReason, /could not be applied: npm install lodash@4.17.21 failed/);
    assert.strictEqual(npm.calls.test, 0);
  });
});
