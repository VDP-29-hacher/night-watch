// test/workflow.test.js
// Night Watch workflow test: omega-core scriptedModel
const { defineWorkflow, AgentWorkflowRunner } = require('@future-agi/omega-core');
const { scriptedModel } = require('@future-agi/omega-core/testing');
const { nightWatchWorkflow } = require('../src/workflow');
const { Fixer, Verifier, Reporter } = require('../src/agents');
const test = require('node:test');
const assert = require('assert');

// Turn functions for scriptedModel: one for each agent
const turns = [
  // Fixer reply
  () => ({ updateResult: { apply_update: { applied: true }, run_tests: { pass: true } } }),
  // Verifier reply
  () => ({ verdict: true, details: { run_tests: { pass: true }, sonar_gate: { pass: true } } }),
  // Reporter reply
  () => ({ report: { updated: [{ verdict: true, details: { run_tests: { pass: true }, sonar_gate: { pass: true } } }], failed: [] } })
];

test('Night Watch workflow (smoke, single suggestion, green path)', async () => {
  // 1 dep update, all passes
  const script = [
    // Fixer on lodash
    { tool_calls: [{ tool: Fixer, arguments: { suggestion: { lodash: 'patch' } }, result: { updateResult: { apply_update: { applied: true }, run_tests: { pass: true } } } }] },
    // Verifier: pass
    { tool_calls: [{ tool: Verifier, arguments: { updateResult: { apply_update: { applied: true }, run_tests: { pass: true } } }, result: { verdict: true, details: { run_tests: { pass: true }, sonar_gate: { pass: true } } } }] },
    // open_pr call (branch is taken on accept)
    { tool_calls: [{ tool: 'open_pr', arguments: { suggestion: { lodash: 'patch' } }, result: { pr: 123 } }] },
    // revert (branch is not taken, but scriptedModel wants all branches covered)
    { tool_calls: [{ tool: 'apply_update', arguments: { revert: true, suggestion: { lodash: 'patch' } }, result: {} }] },
    // Reporter
    { tool_calls: [{ tool: Reporter, arguments: { allResults: [{ verdict: true, details: { run_tests: { pass: true }, sonar_gate: { pass: true } } }] }, result: { report: { updated: [{ verdict: true, details: { run_tests: { pass: true }, sonar_gate: { pass: true } } }], failed: [] } } }] },
  ];
  const model = scriptedModel({ script });
  const runner = new AgentWorkflowRunner(nightWatchWorkflow, { model });
  const result = await runner.run({ suggestion: { lodash: 'patch' } });
  assert(result.success, 'workflow exits success');
  assert(result.output?.report?.updated?.length === 1);
});
