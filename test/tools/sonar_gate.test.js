const { sonarGate } = require('../../src/tools/sonar_gate');
const { describe, it } = require('node:test');
const assert = require('assert');

describe('sonarGate', () => {
  it('awaits terminal status from mock client without extra polls', async () => {
    let calls = 0;
    const sonar = { getQualityGateStatus: async (prId) => { calls += 1; return { status: 'OK', prId }; } };
    const res = await sonarGate(sonar, 'pr123', { intervalMs: 5, maxDurationMs: 1000 });
    assert.strictEqual(res.status, 'OK');
    assert.strictEqual(res.timedOut, false);
    assert.strictEqual(res.attempts, 1);
    assert.strictEqual(calls, 1);
  });
  it('polls again while gate is pending', async () => {
    const responses = [{ status: 'PENDING' }, { status: 'ERROR' }];
    let i = 0;
    const sonar = { getQualityGateStatus: async () => responses[Math.min(i++, responses.length - 1)] };
    const res = await sonarGate(sonar, 'pr123', { intervalMs: 5, maxDurationMs: 2000 });
    assert.strictEqual(res.status, 'ERROR');
    assert.strictEqual(res.timedOut, false);
    assert.ok(res.attempts >= 2);
  });
  it('times out when gate never becomes terminal', async () => {
    const sonar = { getQualityGateStatus: async () => ({ status: 'PENDING' }) };
    const res = await sonarGate(sonar, 'pr123', { intervalMs: 5, maxDurationMs: 30 });
    assert.strictEqual(res.timedOut, true);
    assert.ok(res.attempts >= 1);
  });
});
