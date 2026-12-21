// src/workflow.js
// Orchestrates the Night Watch workflow using Omega's workflow primitives.
const { defineWorkflow, toolStep, decisionStep } = require('@future-agi/omega-core');
const { Scout, Fixer, Verifier, Reporter } = require('./agents');

// 1. Scout runs scan_dependencies.
// 2. For each suggestion: Fixer -> Verifier (decision) -> branch:
//    - If verdict true -> next suggestion
//    - If false -> revert update, log failure
// 3. Reporter posts summary.

const nightWatchWorkflow = defineWorkflow({
  name: 'night-watch',
  description: 'Find, upgrade, verify risky dependencies nightly.',
  description: 'Find, upgrade, verify risky dependencies nightly.',
  steps: [
    toolStep('scan', 'scan_dependencies'),     // Tool: scan deps
    toolStep('scout', Scout, { arguments: { dependencyReport: '$scan' } }),
    // Fan-out over suggestions
    {
      node: {
        id: 'foreach-update',
        kind: 'foreach',
        source: '$scout.suggestions',
        nodes: [
          toolStep('fixer', Fixer, { arguments: { suggestion: '$item' } }),
          toolStep('verifier', Verifier, { arguments: { updateResult: '$fixer.updateResult' } }),
          decisionStep('verdict', { prompt: 'Accept update?', verdict: '$verifier.verdict' }),
          // If verdict is false, revert
          toolStep('revert', 'apply_update', {
            arguments: { revert: true, suggestion: '$item' },
            // only runs if decision is false
            failOnError: false,
          }),
        ]
      }
    },
    toolStep('report', Reporter, { arguments: { allResults: '$foreach-update.results' } })
  ]
});

module.exports = { nightWatchWorkflow };
