const { runTests } = require('../../src/tools/run_tests');
const { describe, it } = require('node:test');
const assert = require('assert');

describe('runTests', () => {
  it('returns true on success', () => {
    const npmCmd = (cmd, args, opts) => true;
    assert(runTests('.', npmCmd).success);
  });
  it('returns false and error on failure', () => {
    const npmCmd = () => { throw new Error('fail'); };
    const out = runTests('.', npmCmd);
    assert(!out.success);
    assert(out.error.includes('fail'));
  });
});
