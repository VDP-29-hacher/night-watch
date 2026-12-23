const fs = require('fs');
const path = require('path');
const os = require('os');
const assert = require('assert');
const { describe, it, beforeEach, afterEach } = require('node:test');

const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'nightwatch-test-'));

// Setup minimal state for status.js
function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data));
}

describe('status.js', () => {
  let dir;
  beforeEach(() => {
    dir = tempDir();
  });
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('outputs state lines or "No night has started yet."', async () => {
    const { run } = require('../src/status');
    const stateDir = path.join(dir, 'state');
    const runsDir = path.join(dir, 'runs');
    
    // No files - should print "No night has started yet."
    let out = '';
    const originalLog = console.log;
    console.log = (msg) => { out += msg + '\n'; };
    try {
      await run({ stateDir, runsDir });
    } catch (e) {
      // process.exit(0) throws, ignore
    }
    console.log = originalLog;
    assert.match(out, /No night has started yet/);
    
    // With state files
    fs.mkdirSync(stateDir); fs.mkdirSync(runsDir);
    const night = { startedAt: '2026-12-22T22:00:00Z', endsAt: '2026-12-23T02:00:00Z' };
    const queue = { items: [
      {name: 'pkg1', current: '1.0', version: '2.0', severity: 'critical', status: 'fixed', prUrl: 'u1'},
      {name: 'pkg2', current: '0.1', version: '1.0', severity: 'moderate', status: 'failed'}
    ]};
    writeJson(path.join(stateDir, 'night.json'), night);
    writeJson(path.join(stateDir, 'queue.json'), queue);
    const logLines = [
      { timestamp: '2026-12-22T22:05:00Z' },
    ];
    fs.writeFileSync(path.join(runsDir, '2026-12-22.jsonl'), logLines.map(l => JSON.stringify(l)).join('\n'));
    
    out = '';
    console.log = (msg) => { out += msg + '\n'; };
    try {
      await run({ stateDir, runsDir });
    } catch (e) {
      // process.exit(0) throws, ignore
    }
    console.log = originalLog;
    assert.match(out, /Night: 2026-12-22T22:00:00Z to 2026-12-23T02:00:00Z UTC/);
    assert.match(out, /pkg1 1.0 -> 2.0.*critical.*fixed.*u1/);
    assert.match(out, /pkg2 0.1 -> 1.0.*moderate.*failed/);
    assert.match(out, /Last run log line: 2026-12-22T22:05:00Z/);
  });
});
