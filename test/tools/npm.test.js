const { npmRun, assertNpmAllowlisted } = require('../../src/tools/npm');
const { describe, it } = require('node:test');
const assert = require('assert');

describe('npm allowlist', () => {
  it('allows npm test, audit --json, outdated --json', () => {
    assert.doesNotThrow(() => assertNpmAllowlisted(['test']));
    assert.doesNotThrow(() => assertNpmAllowlisted(['audit', '--json']));
    assert.doesNotThrow(() => assertNpmAllowlisted(['outdated', '--json']));
  });
  it('allows npm install <pkg>@<version>', () => {
    assert.doesNotThrow(() => assertNpmAllowlisted(['install', 'lodash@4.17.21']));
    assert.doesNotThrow(() => assertNpmAllowlisted(['install', '@scope/pkg@1.2.3-beta.1']));
    assert.throws(() => assertNpmAllowlisted(['install', 'lodash@^4.17.21']));
    assert.throws(() => assertNpmAllowlisted(['install', 'lodash@latest']));
    assert.throws(() => assertNpmAllowlisted(['install', 'https://evil.example/x.tgz@1.0.0']));
  });
  it('rejects arbitrary npm commands', () => {
    assert.throws(() => assertNpmAllowlisted(['exec', 'rm -rf /']));
    assert.throws(() => assertNpmAllowlisted(['install']));
    assert.throws(() => assertNpmAllowlisted(['install', 'lodash']));
    assert.throws(() => assertNpmAllowlisted(['run', 'evil']));
  });
  it('npmRun refuses non-allowlisted command before executing anything', async () => {
    let executed = false;
    const spy = () => { executed = true; };
    await assert.rejects(() => npmRun(['run', 'evil'], '/tmp', spy));
    assert.strictEqual(executed, false);
  });
});
