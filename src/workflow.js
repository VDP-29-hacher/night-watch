// src/workflow.js
// The Night Watch workflows, built with Omega's workflow primitives.
//
// Scan:  input -> scan_dependencies (tool) -> scout (agent) -> final
// Item:  one queue item per run; src/night.js loops over the queue.
//   input -> fixer (agent writes the PR description) -> apply_update
//   apply_update --applied--> run_tests --passed--> open_pr --opened--> sonar_gate -> decide
//   (any failed check goes straight to decide)
//   decide --accepted--> verifier ; decide --rejected--> revert -> verifier
//   verifier (agent explains the verdict) -> final
const { defineWorkflow, agentStep, toolStep, inputStep, outputStep, workflowEdge } = require('@future-agi/omega-core');

const AGENT_RETRY = { maxAttempts: 3, backoffMs: 5000 };
const byKey = { arguments: { key: '{{input.key}}' } };
const when = (path, equals) => ({ kind: 'branch', condition: { path: `output.content.${path}`, equals } });

function buildScanWorkflow(agents) {
  return defineWorkflow({
    id: 'night-watch-scan',
    name: 'Night Watch: scan',
    steps: [
      inputStep(),
      toolStep('scan_dependencies', 'scan_dependencies', { arguments: {} }),
      agentStep('scout', agents.scout, { input: 'Tonight\'s queue:\n{{nodes.scan_dependencies.content.summary}}', retry: AGENT_RETRY }),
      outputStep('final', { inputFrom: 'nodes.scout.content' }),
    ],
  }).workflow;
}

function buildItemWorkflow(agents) {
  return defineWorkflow({
    id: 'night-watch-item',
    name: 'Night Watch: one package',
    steps: [
      inputStep(),
      agentStep('fixer', agents.fixer, {
        input: 'Package {{input.name}}: update from {{input.current}} to {{input.version}}. Severity: {{input.severity}}. '
          + 'Advisories: {{input.advisoryText}}. Version choice: {{input.reason}}.',
        retry: AGENT_RETRY,
      }),
      toolStep('apply_update', 'apply_update', byKey),
      toolStep('run_tests', 'run_tests', byKey),
      toolStep('open_pr', 'open_pr', { arguments: { key: '{{input.key}}', body: '{{nodes.fixer.content}}' } }),
      toolStep('sonar_gate', 'sonar_gate', byKey),
      toolStep('decide', 'decide', byKey),
      toolStep('revert', 'revert', byKey),
      agentStep('verifier', agents.verifier, { input: 'Update {{input.key}}. {{nodes.decide.content.summary}}', retry: AGENT_RETRY }),
      outputStep('final', { inputFrom: 'nodes.verifier.content' }),
    ],
    edges: [
      workflowEdge('input', 'fixer'),
      workflowEdge('fixer', 'apply_update'),
      workflowEdge('apply_update', 'run_tests', when('applied', true)),
      workflowEdge('apply_update', 'decide', when('applied', false)),
      workflowEdge('run_tests', 'open_pr', when('passed', true)),
      workflowEdge('run_tests', 'decide', when('passed', false)),
      workflowEdge('open_pr', 'sonar_gate', when('opened', true)),
      workflowEdge('open_pr', 'decide', when('opened', false)),
      workflowEdge('sonar_gate', 'decide'),
      workflowEdge('decide', 'verifier', when('accepted', true)),
      workflowEdge('decide', 'revert', when('accepted', false)),
      workflowEdge('revert', 'verifier'),
      workflowEdge('verifier', 'final'),
    ],
  }).workflow;
}

function buildReportWorkflow(agents) {
  return defineWorkflow({
    id: 'night-watch-report',
    name: 'Night Watch: morning report',
    steps: [
      inputStep(),
      agentStep('reporter', agents.reporter, { input: '{{input.facts}}', retry: AGENT_RETRY }),
      outputStep('final', { inputFrom: 'nodes.reporter.content' }),
    ],
  }).workflow;
}

module.exports = { buildScanWorkflow, buildItemWorkflow, buildReportWorkflow, AGENT_RETRY };
