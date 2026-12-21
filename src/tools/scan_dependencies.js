const { execFile } = require('child_process');

// Strict command allowlist: only these exact commands may run.
const ALLOWED_COMMANDS = [
  ['npm', 'audit', '--json'],
  ['npm', 'outdated', '--json'],
];

function assertAllowlisted(cmdArray) {
  const joined = cmdArray.join(' ');
  const allowed = ALLOWED_COMMANDS.some((allowedCmd) => allowedCmd.join(' ') === joined);
  if (!allowed) {
    throw new Error(`command not allowlisted: ${joined}`);
  }
}

async function scanDependencies(targetDir, execJsonImpl) {
  const execJson = execJsonImpl || defaultExecJson;
  const audit = await execJson(['npm', 'audit', '--json'], targetDir);
  const outdated = await execJson(['npm', 'outdated', '--json'], targetDir);
  return { audit, outdated };
}

function defaultExecJson(cmdArray, cwd) {
  assertAllowlisted(cmdArray);
  return new Promise((resolve, reject) => {
    execFile(cmdArray[0], cmdArray.slice(1), { cwd }, (err, stdout, stderr) => {
      if (err) {
        // npm returns error code on some outdated states, so parse if output exists
        if (stdout) {
          try { return resolve(JSON.parse(stdout)); } catch (e) { /* fallthrough */ }
        }
        return reject(err);
      }
      try {
        resolve(JSON.parse(stdout));
      } catch (e) {
        reject(e);
      }
    });
  });
}

module.exports = { scanDependencies, defaultExecJson, assertAllowlisted, ALLOWED_COMMANDS };
