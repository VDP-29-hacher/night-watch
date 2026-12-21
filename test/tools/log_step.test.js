const { logStep } = require('../../src/tools/log_step');
const { describe, it } = require('node:test');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

describe('logStep', () => {
  it('writes log line to file', () => {
    const tmpFile = path.join(os.tmpdir(), `log-step-${Date.now()}.jsonl`);
    logStep(tmpFile, {foo: 1});
    const txt = fs.readFileSync(tmpFile, 'utf8');
    assert(txt.includes('foo'));
  });
});
