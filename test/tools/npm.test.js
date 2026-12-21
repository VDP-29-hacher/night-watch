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
