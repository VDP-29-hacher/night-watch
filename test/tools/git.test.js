const { gitRun, assertGitAllowlisted, branchList } = require('../../src/tools/git');
const { describe, it } = require('node:test');
const assert = require('assert');

describe('git allowlist', () => {
  it('allows the nightwatch command set', () => {
    assert.doesNotThrow(() => assertGitAllowlisted(['branch', '--list']));
    assert.doesNotThrow(() => assertGitAllowlisted(['add', '.']));
    assert.doesNotThrow(() => assertGitAllowlisted(['checkout', '-b', 'nightwatch/pkg-1.0.0']));
    assert.doesNotThrow(() => assertGitAllowlisted(['checkout', 'nightwatch/pkg-1.0.0']));
    assert.doesNotThrow(() => assertGitAllowlisted(['commit', '-m', 'Update pkg to 1.0.0']));
  });
  it('rejects destructive or arbitrary git commands', () => {
    assert.throws(() => assertGitAllowlisted(['branch', '-D', 'nightwatch/x']));
    assert.throws(() => assertGitAllowlisted(['push', 'origin', 'main']));
    assert.throws(() => assertGitAllowlisted(['checkout', '--force', 'main']));
    assert.throws(() => assertGitAllowlisted(['add', '.', '--force']));
    assert.throws(() => assertGitAllowlisted(['merge', 'main']));
  });
  it('gitRun refuses non-allowlisted command before executing anything', async () => {
    let executed = false;
    const spy = () => { executed = true; };
    await assert.rejects(() => gitRun(['push', 'origin', 'main'], '/tmp', spy));
    assert.strictEqual(executed, false);
  });
  it('branchList parses git branch output', async () => {
    const spy = (cmd, args, opts, cb) => cb(null, '* main\n  nightwatch/pkg-1.0.0\n');
    const spyWrap = (c, a, o, cb) => spy(c, a, o, cb);
    const branches = await branchList('/tmp', spyWrap);
    assert.deepStrictEqual(branches, ['main', 'nightwatch/pkg-1.0.0']);
  });
});
