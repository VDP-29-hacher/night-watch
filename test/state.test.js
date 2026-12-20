const { writeJsonAtomic, readJson } = require('../src/state');
const fs = require('fs');
const path = require('path');
const os = require('os');
const assert = require('assert');
const { describe, it, afterEach } = require('node:test');

describe('state.js', () => {
  const tmpFile = path.join(os.tmpdir(), `test-state-${Date.now()}.json`);
  afterEach(() => { if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile); });

  it('should write and read JSON atomically', async () => {
    const obj = { a: 1, b: 'hi' };
    await writeJsonAtomic(tmpFile, obj);
    const read = await readJson(tmpFile);
    assert.deepStrictEqual(read, obj);
  });
});
