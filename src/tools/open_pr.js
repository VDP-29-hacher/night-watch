// Open a pull request, or return the one that already exists for branch+base (idempotent).
async function openPr(github, branch, base, title, body) {
  const existing = await github.findPr(branch, base);
  if (existing) return { ...existing, reused: true };
  const created = await github.createPr(branch, base, title, body);
  return { ...created, reused: false };
}
module.exports = { openPr };
