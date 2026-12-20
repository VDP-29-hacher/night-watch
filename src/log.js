const fs = require('fs');
const path = require('path');

// Append one log line (object, encoded as JSON with timestamp) to a JSONL file
function appendLogLine(file, obj) {
  const line = JSON.stringify({ ...obj, timestamp: new Date().toISOString() }) + '\n';
  fs.appendFileSync(file, line);
}

// Read all log lines into array of objects
function readLogLines(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map(line => JSON.parse(line));
}

module.exports = {
  appendLogLine,
  readLogLines,
};
