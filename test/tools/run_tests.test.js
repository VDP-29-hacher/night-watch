const { runTests } = require('../../src/tools/run_tests');
const { createFakeNpm } = require('../helpers/fakes');
const { describe, it } = require('node:test');
const assert = require('assert');

describe('runTests', () => {
  it('reports a passing suite', async () => {
    assert.strictEqual((await runTests({ npm: createFakeNpm() })).passed, true);
  });
  it('reports a failing suite with the end of its output', async () => {
    const out = await runTests({ npm: createFakeNpm({ testsPass: false }) });
    assert.strictEqual(out.passed, false);
    assert.match(out.outputTail, /1 failing/);
  });
  it('turns an npm crash into a failed result', async () => {
    const out = await runTests({ npm: { test: async () => { throw new Error('spawn npm ENOENT'); } } });
    assert.strictEqual(out.passed, false);
    assert.match(out.outputTail, /ENOENT/);
  });
});
