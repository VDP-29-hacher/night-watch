// test/workflow.test.js
// Night Watch workflow test: omega-core scriptedModel
const { defineWorkflow, AgentWorkflowRunner } = require('@future-agi/omega-core');
const { scriptedModel } = require('@future-agi/omega-core/testing');
const { nightWatchWorkflow } = require('../src/workflow');
const { Scout, Fixer, Verifier, Reporter } = require('../src/agents');
const test = require('node:test');
const assert = require('assert');

test('Night Watch workflow (smoke, single suggestion, green path)', async () => {
  // 1 dep update, all passes
  const script = [
    // tools.scan_dependencies
    { tool_calls: [{ tool: 'scan_dependencies', arguments: {}, result: { lodash: 'patch' } }] },
    // Scout (suggests)
    { tool_calls: [{ tool: Scout, arguments: { dependencyReport: { lodash: 'patch' } }, result: { suggestions: { lodash: 'patch' } } }] },
    // Fixer on lodash
    { tool_calls: [{ tool: Fixer, arguments: { suggestion: { lodash: 'patch' } }, result: { updateResult: { apply_update: { applied: true }, run_tests: { pass: true } } } }] },
    // Verifier: pass
    { tool_calls: [{ tool: Verifier, arguments: { updateResult: { apply_update: { applied: true }, run_tests: { pass: true } } }, result: { verdict: true, details: { run_tests: { pass: true }, sonar_gate: { pass: true } } } }] },
    // Reporter
    { tool_calls: [{ tool: Reporter, arguments: { allResults: [{ verdict: true, details: { run_tests: { pass: true }, sonar_gate: { pass: true } } }] }, result: { report: { updated: [{ verdict: true, details: { run_tests: { pass: true }, sonar_gate: { pass: true } } }], failed: [] } } }] },
  ];
  const model = scriptedModel({ script });
  const runner = new AgentWorkflowRunner(nightWatchWorkflow, { model });
  const result = await runner.run({});
  assert(result.success, 'workflow exits success');
  assert(result.output?.report?.updated?.length === 1);
});
