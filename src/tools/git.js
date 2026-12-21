const { execFile } = require('child_process');

// Strict allowlist of git commands Night Watch may run (nightwatch/ branches and PRs only).
const ALLOWED_GIT = [
  { args: ['branch', '--list'], exact: true },
  { args: ['add', '.'], exact: true },
  { args: ['checkout', '-b'], exact: false },   // + branch name
  { args: ['checkout'], exact: false },          // + branch name
  { args: ['commit', '-m'], exact: false },      // + message
];

function assertGitAllowlisted(args) {
  if (!Array.isArray(args)) throw new Error('git args must be an array');
  const ok = ALLOWED_GIT.some((rule) => {
    const prefixOk = rule.args.every((part, i) => args[i] === part);
    if (!prefixOk) return false;
    if (rule.exact) return args.length === rule.args.length;
    return args.length === rule.args.length + 1;
  });
  if (!ok) throw new Error(`git command not allowlisted: git ${args.join(' ')}`);
}

async function gitRun(args, cwd, execFileImpl) {
  assertGitAllowlisted(args);
  const run = execFileImpl || execFile;
  return new Promise((resolve, reject) => {
    run('git', args, { cwd }, (err, stdout) => {
      if (err) return reject(err);
      resolve(stdout);
    });
  });
}

async function branchList(cwd, execFileImpl) {
  const out = await gitRun(['branch', '--list'], cwd, execFileImpl);
  return out.split('\n').map((l) => l.trim().replace(/^\* /, '')).filter(Boolean);
}

async function checkoutNew(branch, cwd, execFileImpl) {
  await gitRun(['checkout', '-b', branch], cwd, execFileImpl);
}

async function checkout(branch, cwd, execFileImpl) {
  await gitRun(['checkout', branch], cwd, execFileImpl);
}

async function add(what, cwd, execFileImpl) {
  await gitRun(['add', what], cwd, execFileImpl);
}

async function commit(msg, cwd, execFileImpl) {
  await gitRun(['commit', '-m', msg], cwd, execFileImpl);
}

module.exports = {
  gitRun, assertGitAllowlisted, ALLOWED_GIT,
  branchList, checkoutNew, checkout, add, commit,
};
