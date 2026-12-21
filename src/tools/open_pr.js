function openPr(mockGitHub, branch, base, title, body) {
  const existing = mockGitHub.findPr(branch, base);
  if (existing) return existing;
  return mockGitHub.createPr(branch, base, title, body);
}
module.exports = { openPr };
