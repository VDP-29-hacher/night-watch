// src/agents.js
// Agents: Scout, Fixer, Verifier, Reporter — for Night Watch workflow (Omega build)
// Only uses imports actually present in omega-core >=1.8.3, CommonJS style.

const { agent } = require('@future-agi/omega-core');

// --- Scout: scan dependencies and suggest upgrades.
const Scout = agent({
  name: 'Scout',
  instructions: 'Scans for risky or outdated dependencies and recommends updates.',
  description: 'Scans for risky or outdated dependencies and recommends updates.',
  inputs: {
    dependencyReport: { type: 'object', description: 'Output from scan_dependencies' },
  },
  outputs: {
    suggestions: { type: 'object', description: 'Suggested updates with reasons' },
  },
});
Scout.run = async function({ tools, dependencyReport }) {
  // Pass through scan result for now (scan_dependencies tool does the work)
  return { suggestions: dependencyReport };
};

// --- Fixer: applies one dependency update.
const Fixer = agent({
  name: 'Fixer',
  instructions: 'Updates one dependency using apply_update, then runs tests via run_tests.' ,
  description: 'Updates one dependency, runs tests, posts candidate commit.',
  inputs: {
    suggestion: { type: 'object', description: 'Single dep upgrade request' },
  },
  outputs: {
    updateResult: { type: 'object', description: 'Result: did it apply, did tests pass?' },
  },
});
Fixer.run = async function({ tools, suggestion }) {
  // Delegate to apply_update tool, then run_tests
  const updateRes = await tools.apply_update(suggestion);
  const testRes = await tools.run_tests();
  return { updateResult: { apply_update: updateRes, run_tests: testRes } };
};

// --- Verifier: checks CI, sonar/quality gates.
const Verifier = agent({
  name: 'Verifier',
  instructions: 'Verifies PR builds, SonarQube gate and test status after update. Approves only if both tests and SonarQube pass.',
  description: 'Verifies PR builds, SonarQube gate and test status after update.',
  inputs: {
    updateResult: { type: 'object', description: 'Fixer output' },
  },
  outputs: {
    verdict: { type: 'boolean', description: 'true if update is production safe' },
    details: { type: 'object', description: 'Explanation/context for the verdict' },
  },
});
Verifier.run = async function({ tools, updateResult }) {
  // Evaluate result: require run_tests.pass and sonar_gate.pass
  const testOk = updateResult?.run_tests?.pass;
  const gate = await tools.sonar_gate();
  const verdict = Boolean(testOk && gate.pass);
  return { verdict, details: { run_tests: updateResult?.run_tests, sonar_gate: gate } };
};

// --- Reporter: posts actionable summary report.
const Reporter = agent({
  name: 'Reporter',
  instructions: 'Posts a summary of nightly upgrade and verification results.',
  description: 'Posts a summary of nightly upgrade and verification results.',
  inputs: {
    allResults: { type: 'object', description: 'Aggregate: updates, passed/verdicts, failures' },
  },
  outputs: {
    report: { type: 'object', description: 'Report contents; to be posted or logged' },
  },
});
Reporter.run = async function({ allResults }) {
  // Compose summary (no tool use; just package results)
  const report = {
    updated: allResults.filter(r => r.verdict === true),
    failed: allResults.filter(r => r.verdict !== true),
  };
  return { report };
};

module.exports = { Scout, Fixer, Verifier, Reporter };
