// Strict allowlist: only permitted command is npm test (via the npm adapter).
// A failing suite is a result ({ passed: false }), not an exception.
async function runTests({ npm }) {
  try {
    return await npm.test();
  } catch (e) {
    return { passed: false, outputTail: e.message };
  }
}
module.exports = { runTests };
