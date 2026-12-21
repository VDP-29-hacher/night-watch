// Apply update: checkout or create branch, install pkg@ver, commit
// Strict allowlist: only receives current branch list, git checkout, npm install, git add, git commit as fns
function applyUpdate(targetDir, pkg, version, branch, git, npmCmd) {
  // 1. Create or switch to branch
  const branchExists = git.branchList().includes(branch);
  if (!branchExists) {
    git.checkoutNew(branch);
  } else {
    git.checkout(branch);
  }
  // 2. Install package
  npmCmd('npm', ['install', `${pkg}@${version}`], { cwd: targetDir });
  // 3. Commit
  git.add('.');
  git.commit(`Update ${pkg} to ${version}`);
}
module.exports = { applyUpdate };
