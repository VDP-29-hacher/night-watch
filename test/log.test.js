const { appendLogLine, readLogLines } = require('../src/log');
const fs = require('fs');
const path = require('path');
const os = require('os');
const assert = require('assert');
const { describe, it, afterEach } = require('node:test');

describe('log.js', () => {
  const tmpFile = path.join(os.tmpdir(), `test-log-${Date.now()}.jsonl`);
  afterEach(() => { if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile); });

  it('should append and read log lines', () => {
    appendLogLine(tmpFile, { event: 'run', step: 1 });
    appendLogLine(tmpFile, { event: 'finish', ok: true });
    const lines = readLogLines(tmpFile);
    assert.strictEqual(lines.length, 2);
    assert.strictEqual(lines[0].event, 'run');
    assert.ok(lines[0].timestamp);
    assert.strictEqual(lines[1].event, 'finish');
  });
});
