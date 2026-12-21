const { execFile } = require('child_process');

// Only allowed commands: 'npm audit --json' and 'npm outdated --json'. Always use these (never substitute or pass arbitrary args).
async function scanDependencies(targetDir, execJsonImpl) {
  const execJson = execJsonImpl || defaultExecJson;
  const audit = await execJson(['npm', 'audit', '--json'], targetDir);
  const outdated = await execJson(['npm', 'outdated', '--json'], targetDir);
  return { audit, outdated };
}

function defaultExecJson(cmdArray, cwd) {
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

module.exports = { scanDependencies, defaultExecJson };
