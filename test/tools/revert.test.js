const { revertUpdate } = require('../../src/tools/revert');
const { createFakeGit, createFakeNpm, createFakeGitHub } = require('../helpers/fakes');
const { describe, it } = require('node:test');
const assert = require('assert');

describe('revertUpdate', () => {
  it('closes the PR, deletes the branch locally and remotely, restores the base branch', async () => {
    const git = createFakeGit(['main', 'nightwatch/pkg-2.0.0']);
    const github = createFakeGitHub();
    const npm = createFakeNpm();
    const res = await revertUpdate({ git, github, npm }, { branch: 'nightwatch/pkg-2.0.0', base: 'main', prNumber: 4, reason: 'gate ERROR' });
    assert.strictEqual(res.reverted, true);
    assert.deepStrictEqual(github.closed, [{ number: 4, note: 'Closed by Night Watch: gate ERROR' }]);
    assert.deepStrictEqual(git.ops, ['checkout main', 'branch -D nightwatch/pkg-2.0.0', 'push --delete nightwatch/pkg-2.0.0']);
    assert.strictEqual(npm.calls.ci, 1);
  });
  it('without a PR, touches nothing on GitHub', async () => {
    const git = createFakeGit(['main', 'nightwatch/pkg-2.0.0']);
    const github = createFakeGitHub();
    await revertUpdate({ git, github, npm: createFakeNpm() }, { branch: 'nightwatch/pkg-2.0.0', base: 'main', reason: 'tests failed' });
    assert.strictEqual(github.closed.length, 0);
    assert.ok(!git.ops.some((op) => op.startsWith('push')));
  });
  it('refuses to revert a branch that is not a nightwatch/ branch', async () => {
    await assert.rejects(() => revertUpdate({ git: createFakeGit(), github: createFakeGitHub(), npm: createFakeNpm() }, { branch: 'main', base: 'main' }));
  });
  it('keeps going and reports an action that failed', async () => {
    const git = createFakeGit(['main', 'nightwatch/pkg-2.0.0']);
    git.deleteRemoteBranch = async () => { throw new Error('remote ref does not exist'); };
    const res = await revertUpdate({ git, github: createFakeGitHub(), npm: createFakeNpm() }, { branch: 'nightwatch/pkg-2.0.0', base: 'main', prNumber: 2, reason: 'x' });
    assert.strictEqual(res.reverted, false);
    assert.ok(res.actions.find((a) => a.action === 'npm ci').ok);
  });
});
