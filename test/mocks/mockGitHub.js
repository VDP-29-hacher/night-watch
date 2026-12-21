// Mock GitHub client for tests: records calls, reuses existing PRs per branch+base.
function createMockGitHub(existingPrs = []) {
  const prs = existingPrs.map((p) => ({ ...p }));
  const calls = { findPr: [], createPr: [] };
  return {
    prs,
    calls,
    findPr(branch, base) {
      calls.findPr.push({ branch, base });
      const found = prs.find((p) => p.branch === branch && p.base === base);
      return found ? { ...found } : null;
    },
    createPr(branch, base, title, body) {
      calls.createPr.push({ branch, base, title, body });
      const pr = { id: `pr-${calls.createPr.length}`, branch, base, title, body };
      prs.push(pr);
      return { ...pr };
    },
  };
}

module.exports = { createMockGitHub };
