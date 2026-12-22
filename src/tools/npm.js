const { execFile } = require('child_process');

// Strict allowlist for npm commands Night Watch may run.
// Patterns: exact arrays, plus `install <pkg>@<version>` with a valid package name and version.
const ALLOWED_NPM_COMMANDS = [
  ['audit', '--json'],
  ['outdated', '--json'],
  ['test'],
  ['ci'],
];

const PACKAGE_NAME = /^(?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i;
const EXACT_VERSION = /^\d+\.\d+\.\d+(?:[-+][\w.+-]*)?$/;

// `<pkg>@<version>` with a valid package name and an exact version (no range, no tag).
function isInstallSpec(spec) {
  const at = String(spec).lastIndexOf('@');
  if (at <= 0) return false;
  return PACKAGE_NAME.test(spec.slice(0, at)) && EXACT_VERSION.test(spec.slice(at + 1));
}

function assertNpmAllowlisted(args) {
  if (!Array.isArray(args)) throw new Error('npm args must be an array');
  const joined = args.join(' ');
  const allowed = ALLOWED_NPM_COMMANDS.some((a) => a.join(' ') === joined);
  if (allowed) return;
  // allow npm install <pkg>@<version>
  if (args.length === 2 && args[0] === 'install' && isInstallSpec(args[1])) {
    return;
  }
  throw new Error(`npm command not allowlisted: npm ${joined}`);
}

// Resolves { code, stdout, stderr } instead of rejecting, so a failing `npm test`
// is a result, not a crash. Only a refused command or a missing npm rejects.
async function npmRun(args, cwd, execFileImpl, timeoutMs = 15 * 60 * 1000) {
  assertNpmAllowlisted(args);
  const run = execFileImpl || execFile;
  return new Promise((resolve, reject) => {
    run('npm', args, { cwd, timeout: timeoutMs, maxBuffer: 20 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err && err.code === 'ENOENT') return reject(err);
      const code = err ? (typeof err.code === 'number' ? err.code : 1) : 0;
      resolve({ code, stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

const tail = (text, lines = 30) => String(text || '').trim().split('\n').slice(-lines).join('\n');

// Adapter bound to one working copy, used by the Night Watch tools.
function createNpm(cwd, execFileImpl) {
  return {
    async install(name, version) {
      const res = await npmRun(['install', `${name}@${version}`], cwd, execFileImpl);
      if (res.code !== 0) throw new Error(`npm install ${name}@${version} failed: ${tail(res.stderr, 10)}`);
      return res;
    },
    async ci() {
      const res = await npmRun(['ci'], cwd, execFileImpl);
      if (res.code !== 0) throw new Error(`npm ci failed: ${tail(res.stderr, 10)}`);
      return res;
    },
    async test() {
      const res = await npmRun(['test'], cwd, execFileImpl);
      return { passed: res.code === 0, outputTail: tail(`${res.stdout}\n${res.stderr}`) };
    },
  };
}

module.exports = { npmRun, assertNpmAllowlisted, ALLOWED_NPM_COMMANDS, createNpm };
