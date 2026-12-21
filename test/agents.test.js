// test/agents.test.js
// Unit tests for Night Watch agents using omega-core scriptedModel
const { scriptedModel } = require('@future-agi/omega-core/testing');
const { Scout, Fixer, Verifier, Reporter } = require('../src/agents');

const mkFakeTools = (results = {}) => new Proxy({}, { get: (_, k) => results[k] || (async () => ({})) });

const test = require('node:test');
const assert = require('assert');

test('Scout: passes scan_dependencies result', async () => {
  const dependencyReport = { lodash: 'patch', leftpad: 'major' };
  const tools = mkFakeTools();
  const out = await Scout.run({ tools, dependencyReport });
  assert.deepStrictEqual(out, { suggestions: dependencyReport });
});

test('Fixer: applies update + tests', async () => {
  const suggestion = { name: 'leftpad', upgrade: 'major' };
  const results = {
    apply_update: async (s) => ({ applied: true, suggestion: s }),
    run_tests: async () => ({ pass: true })
  };
  const tools = mkFakeTools(results);
  const out = await Fixer.run({ tools, suggestion });
  assert.deepStrictEqual(out, { updateResult: { apply_update: { applied: true, suggestion }, run_tests: { pass: true } } });
});

test('Verifier: passes when tests and sonar pass', async () => {
  const updateResult = { run_tests: { pass: true } };
  const tools = mkFakeTools({ sonar_gate: async () => ({ pass: true }) });
  const out = await Verifier.run({ tools, updateResult });
  assert.strictEqual(out.verdict, true);
  assert.deepStrictEqual(out.details.sonar_gate, { pass: true });
});

test('Verifier: fails if tests or sonar fail', async () => {
  const failTests = { run_tests: { pass: false } };
  const failSonar = { run_tests: { pass: true } };
  const toolsFailSonar = mkFakeTools({ sonar_gate: async () => ({ pass: false }) });

  const out1 = await Verifier.run({ tools: mkFakeTools({ sonar_gate: async () => ({ pass: true }) }), updateResult: failTests });
  assert.strictEqual(out1.verdict, false);
  const out2 = await Verifier.run({ tools: toolsFailSonar, updateResult: failSonar });
  assert.strictEqual(out2.verdict, false);
});

test('Reporter: summarizes results', async () => {
  const allResults = [
    { verdict: true, foo: 1 },
    { verdict: false, bar: 2 }
  ];
  const out = await Reporter.run({ allResults });
  assert.deepStrictEqual(out.report.updated.length, 1);
  assert.deepStrictEqual(out.report.failed.length, 1);
});
