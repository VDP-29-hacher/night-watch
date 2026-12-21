// Apply update: checkout or create branch, install pkg@ver, commit
// Strict allowlist: only git branch listing/checkout, npm install <pkg>@<version>, git add ., git commit.
// git object and npmCmd are allowlisted adapters (injected for tests).
function applyUpdate(targetDir, pkg, version, branch, git, npmCmd) {
  const installArgs = ['install', `${pkg}@${version}`];
  // 1. Create or switch to branch
  const branchExists = git.branchList().includes(branch);
  if (!branchExists) {
    git.checkoutNew(branch);
  } else {
    git.checkout(branch);
  }
  // 2. Install package (strict: npm install <pkg>@<version> only)
  npmCmd('npm', installArgs, { cwd: targetDir });
  // 3. Commit
  git.add('.');
  git.commit(`Update ${pkg} to ${version}`);
}
module.exports = { applyUpdate };
