const { sonarGate } = require('../../src/tools/sonar_gate');
const { describe, it } = require('node:test');
const assert = require('assert');

describe('sonarGate', () => {
  it('awaits status from mock client', async () => {
    const sonar = { getQualityGateStatus: async (prId) => ({ status: 'ok', prId }) };
    const res = await sonarGate(sonar, 'pr123');
    assert.deepStrictEqual(res, { status: 'ok', prId: 'pr123' });
  });
});
