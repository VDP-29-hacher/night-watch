// Revert a rejected update: close the PR Night Watch opened (if any), go back to the base
// branch, delete the nightwatch/ branch locally and on GitHub, and restore node_modules.
// Only nightwatch/ branches can be deleted (the git allowlist enforces it too).
// Each action is attempted even if an earlier one failed, and every outcome is reported.
const { isNightwatchBranch } = require('./git');

async function revertUpdate({ git, github, npm }, { branch, base, prNumber, reason }) {
  if (!isNightwatchBranch(branch)) throw new Error(`refusing to revert a non nightwatch/ branch: ${branch}`);
  const actions = [];
  const attempt = async (label, fn) => {
    try {
      await fn();
      actions.push({ action: label, ok: true });
    } catch (err) {
      actions.push({ action: label, ok: false, error: err.message });
    }
  };
  if (prNumber) await attempt(`close PR #${prNumber}`, () => github.closePr(prNumber, `Closed by Night Watch: ${reason}`));
  await attempt(`checkout ${base}`, () => git.checkout(base));
  if ((await git.branchList().catch(() => [])).includes(branch)) {
    await attempt(`delete local ${branch}`, () => git.deleteLocalBranch(branch));
  }
  if (prNumber) await attempt(`delete remote ${branch}`, () => git.deleteRemoteBranch(branch));
  await attempt('npm ci', () => npm.ci());
  return { reverted: actions.every((a) => a.ok), actions };
}

module.exports = { revertUpdate };
