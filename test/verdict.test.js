const { decide } = require('../src/verdict');
const assert = require('assert');
const { describe, it } = require('node:test');

const green = {
  apply_update: { applied: true },
  run_tests: { passed: true },
  open_pr: { opened: true, prUrl: 'https://github.com/o/r/pull/1' },
  sonar_gate: { status: 'OK' },
};

describe('decide (the Verifier gate in code)', () => {
  it('accepts only when every check is green', () => {
    const verdict = decide(green);
    assert.strictEqual(verdict.accepted, true);
    assert.match(verdict.summary, /pull\/1/);
  });
  it('rejects an update that could not be applied', () => {
    assert.strictEqual(decide({ apply_update: { applied: false, error: 'ERESOLVE' } }).accepted, false);
  });
  it('rejects failing tests with the end of their output', () => {
    const verdict = decide({ ...green, run_tests: { passed: false, outputTail: '1 failing: renders date' } });
    assert.strictEqual(verdict.accepted, false);
    assert.match(verdict.reason, /renders date/);
  });
  it('rejects a failed or missing quality gate', () => {
    assert.match(decide({ ...green, sonar_gate: { status: 'ERROR', failed: 'new_coverage 40 (limit 80)' } }).reason, /ERROR: new_coverage/);
    assert.match(decide({ ...green, sonar_gate: { status: 'PENDING', timedOut: true } }).reason, /15 minutes/);
    assert.strictEqual(decide({ ...green, sonar_gate: undefined }).accepted, false);
  });
});
