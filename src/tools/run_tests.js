// Strict allowlist: only permitted command is npm test (via npmCmd adapter)
function runTests(targetDir, npmCmd) {
  try {
    npmCmd('npm', ['test'], { cwd: targetDir });
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}
module.exports = { runTests };
