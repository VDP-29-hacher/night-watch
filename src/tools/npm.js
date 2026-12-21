const { execFile } = require('child_process');

// Strict allowlist for npm commands Night Watch may run.
// Patterns: exact arrays; 'install' entry may be any `install <pkg>@<version>`.
const ALLOWED_NPM_COMMANDS = [
  ['audit', '--json'],
  ['outdated', '--json'],
  ['test'],
];

function assertNpmAllowlisted(args) {
  if (!Array.isArray(args)) throw new Error('npm args must be an array');
  const joined = args.join(' ');
  const allowed = ALLOWED_NPM_COMMANDS.some((a) => a.join(' ') === joined);
  if (allowed) return;
  // allow npm install <pkg>@<version>
  if (args.length === 2 && args[0] === 'install' && typeof args[1] === 'string' && args[1].includes('@')) {
    return;
  }
  throw new Error(`npm command not allowlisted: npm ${joined}`);
}

async function npmRun(args, cwd, execFileImpl) {
  assertNpmAllowlisted(args);
  const run = execFileImpl || execFile;
  return new Promise((resolve, reject) => {
    run('npm', args, { cwd }, (err, stdout, stderr) => {
      if (err) return reject(err);
      resolve(stdout);
    });
  });
}

module.exports = { npmRun, assertNpmAllowlisted, ALLOWED_NPM_COMMANDS };
