const { execFile } = require('child_process');

// Strict allowlist of git commands Night Watch may run.
// Placeholders: <nw> a nightwatch/ branch, <ref> a plain branch name, <msg> a commit message.
// Anything that creates, pushes or deletes a branch only accepts nightwatch/ branches,
// so Night Watch can never push to or delete main.
const NIGHTWATCH_PREFIX = 'nightwatch/';
const ALLOWED_GIT = [
  ['branch', '--list'],
  ['rev-parse', 'HEAD'],
  ['status', '--porcelain'],
  ['add', 'package.json', 'package-lock.json'],
  ['checkout', '<ref>'],
  ['checkout', '-b', '<nw>'],
  ['commit', '-m', '<msg>'],
  ['push', '-u', 'origin', '<nw>'],
  ['push', 'origin', '--delete', '<nw>'],
  ['branch', '-D', '<nw>'],
];

const REF_PATTERN = /^[A-Za-z0-9][\w./@-]*$/;

function isRef(value) {
  return typeof value === 'string' && REF_PATTERN.test(value) && !value.includes('..');
}

function isNightwatchBranch(value) {
  return isRef(value) && value.startsWith(NIGHTWATCH_PREFIX) && value.length > NIGHTWATCH_PREFIX.length;
}

function partMatches(pattern, value) {
  if (pattern === '<nw>') return isNightwatchBranch(value);
  if (pattern === '<ref>') return isRef(value);
  if (pattern === '<msg>') return typeof value === 'string' && value.length > 0 && !value.startsWith('-');
  return pattern === value;
}

function assertGitAllowlisted(args) {
  if (!Array.isArray(args)) throw new Error('git args must be an array');
  const ok = ALLOWED_GIT.some((rule) => rule.length === args.length && rule.every((part, i) => partMatches(part, args[i])));
  if (!ok) throw new Error(`git command not allowlisted: git ${args.join(' ')}`);
}

async function gitRun(args, cwd, execFileImpl) {
  assertGitAllowlisted(args);
  const run = execFileImpl || execFile;
  return new Promise((resolve, reject) => {
    run('git', args, { cwd, maxBuffer: 10 * 1024 * 1024 }, (err, stdout) => {
      if (err) return reject(err);
      resolve(String(stdout || ''));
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

async function addLockfiles(cwd, execFileImpl) {
  await gitRun(['add', 'package.json', 'package-lock.json'], cwd, execFileImpl);
}

async function commit(msg, cwd, execFileImpl) {
  await gitRun(['commit', '-m', msg], cwd, execFileImpl);
}

// Adapter bound to one working copy, used by the Night Watch tools.
function createGit(cwd, execFileImpl) {
  return {
    branchList: () => branchList(cwd, execFileImpl),
    checkout: (branch) => checkout(branch, cwd, execFileImpl),
    checkoutNew: (branch) => checkoutNew(branch, cwd, execFileImpl),
    addLockfiles: () => addLockfiles(cwd, execFileImpl),
    commit: (msg) => commit(msg, cwd, execFileImpl),
    headSha: async () => (await gitRun(['rev-parse', 'HEAD'], cwd, execFileImpl)).trim(),
    isClean: async () => (await gitRun(['status', '--porcelain'], cwd, execFileImpl)).trim() === '',
    pushBranch: (branch) => gitRun(['push', '-u', 'origin', branch], cwd, execFileImpl),
    deleteRemoteBranch: (branch) => gitRun(['push', 'origin', '--delete', branch], cwd, execFileImpl),
    deleteLocalBranch: (branch) => gitRun(['branch', '-D', branch], cwd, execFileImpl),
  };
}

module.exports = {
  NIGHTWATCH_PREFIX, ALLOWED_GIT, gitRun, assertGitAllowlisted, isNightwatchBranch,
  branchList, checkoutNew, checkout, addLockfiles, commit, createGit,
};
