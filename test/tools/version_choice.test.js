const { chooseTargetVersion, compareSemver } = require('../../src/tools/version_choice');
const { describe, it } = require('node:test');
const assert = require('assert');

describe('version_choice', () => {
  it('picks smallest same-major fixing version over a major bump', () => {
    const res = chooseTargetVersion('1.2.3', ['2.0.0', '1.3.0', '1.2.4']);
    assert.strictEqual(res.version, '1.2.4');
    assert.ok(res.reason.includes('minor/patch'));
  });
  it('picks smallest minor bump within same major when no patch fixes it', () => {
    const res = chooseTargetVersion('1.2.3', ['1.3.0', '2.0.0']);
    assert.strictEqual(res.version, '1.3.0');
  });
  it('takes the major bump only when no minor/patch fixing version exists and says why', () => {
    const res = chooseTargetVersion('1.2.3', ['2.0.0', '2.1.0']);
    assert.strictEqual(res.version, '2.0.0');
    assert.ok(res.reason.includes('major bump required'));
  });
  it('sorts versions by semver', () => {
    assert.ok(compareSemver('1.10.0', '2.0.0') < 0);
    assert.ok(compareSemver('2.0.0', '1.10.0') > 0);
    assert.strictEqual(compareSemver('1.2.3', '1.2.3'), 0);
  });
});
