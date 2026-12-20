const fs = require('fs');
const path = require('path');

// Atomic JSON write: write to temp, then rename
async function writeJsonAtomic(file, data) {
  const dir = path.dirname(file);
  const tmpFile = path.join(dir, `.tmp-${path.basename(file)}-${Date.now()}`);
  await fs.promises.writeFile(tmpFile, JSON.stringify(data, null, 2));
  await fs.promises.rename(tmpFile, file);
}

// Atomic read (just normal readFile, with JSON parse)
async function readJson(file) {
  const raw = await fs.promises.readFile(file, 'utf8');
  return JSON.parse(raw);
}

module.exports = {
  writeJsonAtomic,
  readJson,
};
