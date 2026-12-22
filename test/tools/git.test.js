const { gitRun, assertGitAllowlisted, branchList } = require('../../src/tools/git');
const { describe, it } = require('node:test');
const assert = require('assert');

describe('git allowlist', () => {
  it('allows the nightwatch command set', () => {
    assert.doesNotThrow(() => assertGitAllowlisted(['branch', '--list']));
    assert.doesNotThrow(() => assertGitAllowlisted(['add', 'package.json', 'package-lock.json']));
    assert.doesNotThrow(() => assertGitAllowlisted(['checkout', '-b', 'nightwatch/pkg-1.0.0']));
    assert.doesNotThrow(() => assertGitAllowlisted(['checkout', 'nightwatch/pkg-1.0.0']));
    assert.doesNotThrow(() => assertGitAllowlisted(['checkout', 'main']));
    assert.doesNotThrow(() => assertGitAllowlisted(['commit', '-m', 'Update pkg to 1.0.0']));
    assert.doesNotThrow(() => assertGitAllowlisted(['push', '-u', 'origin', 'nightwatch/pkg-1.0.0']));
    assert.doesNotThrow(() => assertGitAllowlisted(['push', 'origin', '--delete', 'nightwatch/pkg-1.0.0']));
    assert.doesNotThrow(() => assertGitAllowlisted(['branch', '-D', 'nightwatch/pkg-1.0.0']));
  });
  it('never pushes, deletes or creates anything but a nightwatch/ branch', () => {
    assert.throws(() => assertGitAllowlisted(['push', '-u', 'origin', 'main']));
    assert.throws(() => assertGitAllowlisted(['push', 'origin', '--delete', 'main']));
    assert.throws(() => assertGitAllowlisted(['branch', '-D', 'main']));
    assert.throws(() => assertGitAllowlisted(['checkout', '-b', 'feature/x']));
    assert.throws(() => assertGitAllowlisted(['push', '-u', 'origin', 'nightwatch/']));
    assert.throws(() => assertGitAllowlisted(['push', '-u', 'origin', 'nightwatch/../main']));
  });
  it('rejects destructive or arbitrary git commands', () => {
    assert.throws(() => assertGitAllowlisted(['push', 'origin', 'main']));
    assert.throws(() => assertGitAllowlisted(['push', '--force', 'origin', 'nightwatch/x']));
    assert.throws(() => assertGitAllowlisted(['checkout', '--force', 'main']));
    assert.throws(() => assertGitAllowlisted(['add', '.']));
    assert.throws(() => assertGitAllowlisted(['commit', '-m', '--amend']));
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
    const branches = await branchList('/tmp', spy);
    assert.deepStrictEqual(branches, ['main', 'nightwatch/pkg-1.0.0']);
  });
});
