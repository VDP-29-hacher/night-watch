// src/workflow.js
// Orchestrates the Night Watch workflow using Omega's workflow primitives.
// src/workflow.js
// Orchestrates the Night Watch workflow for a single suggestion using Omega's workflow primitives.
const { defineWorkflow, toolStep, decisionStep, agentStep, workflowEdge } = require('@future-agi/omega-core');
const { Fixer, Verifier, Reporter } = require('./agents');

// This workflow expects a single queue item as input: suggestion
const nightWatchWorkflow = defineWorkflow({
  id: 'night-watch',
  name: 'Night Watch',
  description: 'Verify and report a single risky dependency update.',
  inputs: {
    suggestion: { type: 'object', description: 'A single dependency update suggestion' },
  },
  steps: [
    agentStep('fixer', Fixer, { arguments: { suggestion: '$suggestion' } }),
    agentStep('verifier', Verifier, { arguments: { updateResult: '$fixer.updateResult' } }),
    decisionStep('verdict', { prompt: 'Accept update?', verdict: '$verifier.verdict' }),
    // On accepted: open PR, run reporter
    toolStep('open_pr', 'open_pr', { arguments: { suggestion: '$suggestion' } }),
    // On rejected: revert update
    toolStep('revert', 'apply_update', { arguments: { revert: true, suggestion: '$suggestion' }, failOnError: false }),
    agentStep('report', Reporter, { arguments: { allResults: [{ verdict: '$verifier.verdict', details: '$verifier.details' }] } })
  ],
  edges: [
    workflowEdge('verdict', 'open_pr', { kind: 'branch', condition: { path: 'output.verdict', equals: true } }),
    workflowEdge('verdict', 'revert', { kind: 'branch', condition: { path: 'output.verdict', equals: false } }),
    workflowEdge('open_pr', 'report'),
    workflowEdge('revert', 'report')
  ]
});

module.exports = { nightWatchWorkflow };
