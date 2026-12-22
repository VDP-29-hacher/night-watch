// src/agents.js
// The four Night Watch agents, as Omega agent specs (plain objects, as in cookbook 39).
// The model only writes and explains: every decision that changes the repository
// (which version, keep or revert) is made by deterministic tool steps in src/workflow.js.
// None of the agents is offered a tool, so a model can never run a command itself.

const SCOUT_INSTRUCTIONS =
  'You are Scout, the first agent of Night Watch, a dependency security night crew. ' +
  'You are given tonight\'s work queue, already ordered by severity. In at most four short lines, ' +
  'say which packages come first and why. Use only the facts you are given; never invent a package or a version.';

const FIXER_INSTRUCTIONS =
  'You are Fixer. You write the description of a pull request that updates one npm package. ' +
  'In plain Markdown, under 120 words: what is updated (from and to which version), why (severity and advisories), ' +
  'and why this version was chosen. Use only the facts you are given.';

const VERIFIER_INSTRUCTIONS =
  'You are Verifier. You are given the checks run on one dependency update and the verdict already taken by the code. ' +
  'Explain the verdict to the maintainer in at most two sentences. Never change the verdict; if checks failed, give the exact reason.';

const REPORTER_INSTRUCTIONS =
  'You are Reporter. You are given the totals and the outcome of every package from last night. ' +
  'Write a short, honest opening paragraph for the morning report (at most five sentences). ' +
  'Mention failures plainly. Use only the facts you are given.';

function createAgents(model) {
  const spec = (id, name, instructions) => ({ id, name, instructions, model: model.id, tools: [] });
  return {
    scout: spec('scout', 'Scout', SCOUT_INSTRUCTIONS),
    fixer: spec('fixer', 'Fixer', FIXER_INSTRUCTIONS),
    verifier: spec('verifier', 'Verifier', VERIFIER_INSTRUCTIONS),
    reporter: spec('reporter', 'Reporter', REPORTER_INSTRUCTIONS),
  };
}

module.exports = { createAgents, SCOUT_INSTRUCTIONS, FIXER_INSTRUCTIONS, VERIFIER_INSTRUCTIONS, REPORTER_INSTRUCTIONS };
