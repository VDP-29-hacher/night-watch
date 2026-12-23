// src/status.js
// Print night window, per-package status, and last run log line.
const fs = require('fs');
const path = require('path');
const { readJson } = require('./state');
const { readLogLines } = require('./log');

async function run({ stateDir = 'state', runsDir = 'runs' } = {}) {
  let night, queue, nightPath, queuePath;
  try {
    nightPath = path.join(stateDir, 'night.json');
    queuePath = path.join(stateDir, 'queue.json');
    night = await readJson(nightPath);
    queue = await readJson(queuePath);
  } catch (e) {
    console.log('No night has started yet.');
    process.exit(0);
  }
  console.log(`Night: ${night.startedAt} to ${night.endsAt} UTC`);
  (queue.items || []).forEach(it => {
    let t = `${it.name} ${it.current || '?'} -> ${it.version || 'no fix'} (${it.severity}): ${it.status}`;
    if (it.prUrl) t += ` (PR: ${it.prUrl})`;
    console.log(t);
  });
  // Find today's run log
  const date = (night.startedAt || '').slice(0, 10);
  const logFile = path.join(runsDir, `${date}.jsonl`);
  let lastTime = null;
  if (fs.existsSync(logFile)) {
    const lines = readLogLines(logFile);
    if (lines.length > 0) lastTime = lines[lines.length-1].timestamp;
  }
  if (lastTime) {
    console.log(`Last run log line: ${lastTime}`);
  }
}

if (require.main === module) {
  Promise.resolve(run()).catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}

module.exports = { run };