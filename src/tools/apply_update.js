// Apply update: create (or reuse) the nightwatch/ branch from the base branch,
// install <pkg>@<version>, commit package.json and package-lock.json.
// Idempotent: after a crash the branch is reused, and a commit is only made when
// the install changed something. Never throws: a failure is returned as { applied: false }.
async function applyUpdate({ git, npm }, { name, version, branch, base }) {
  try {
    const exists = (await git.branchList()).includes(branch);
    if (exists) {
      await git.checkout(branch);
    } else {
      await git.checkout(base);
      await git.checkoutNew(branch);
    }
    await npm.install(name, version);
    if (!(await git.isClean())) {
      await git.addLockfiles();
      await git.commit(`Night Watch: update ${name} to ${version}`);
    }
    return { applied: true, reused: exists, branch, sha: await git.headSha() };
  } catch (err) {
    return { applied: false, branch, error: err.message };
  }
}
module.exports = { applyUpdate };
