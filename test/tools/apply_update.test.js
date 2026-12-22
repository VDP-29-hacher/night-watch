const { applyUpdate } = require('../../src/tools/apply_update');
const { createFakeGit, createFakeNpm } = require('../helpers/fakes');
const { describe, it } = require('node:test');
const assert = require('assert');

describe('applyUpdate', () => {
  const target = { name: 'pkg', version: '2.0.0', branch: 'nightwatch/pkg-2.0.0', base: 'main' };

  it('creates the branch from the base branch, installs and commits', async () => {
    const git = createFakeGit();
    const npm = createFakeNpm();
    const res = await applyUpdate({ git, npm }, target);
    assert.strictEqual(res.applied, true);
    assert.strictEqual(res.reused, false);
    assert.deepStrictEqual(git.ops.slice(0, 2), ['checkout main', 'checkout -b nightwatch/pkg-2.0.0']);
    assert.deepStrictEqual(npm.calls.install, ['pkg@2.0.0']);
    assert.ok(git.ops.includes('commit Night Watch: update pkg to 2.0.0'));
  });

  it('reuses an existing branch (idempotent after a crash)', async () => {
    const git = createFakeGit(['main', 'nightwatch/pkg-2.0.0']);
    const res = await applyUpdate({ git, npm: createFakeNpm() }, target);
    assert.strictEqual(res.reused, true);
    assert.ok(git.ops.includes('checkout nightwatch/pkg-2.0.0'));
    assert.ok(!git.ops.some((op) => op.startsWith('checkout -b')));
  });

  it('returns applied: false with the error instead of throwing', async () => {
    const res = await applyUpdate({ git: createFakeGit(), npm: createFakeNpm({ installFails: true }) }, target);
    assert.strictEqual(res.applied, false);
    assert.match(res.error, /ERESOLVE/);
  });
});
