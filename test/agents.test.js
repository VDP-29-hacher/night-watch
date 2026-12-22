const { createAgents } = require('../src/agents');
const test = require('node:test');
const assert = require('assert');

test('the four agents use the configured model and are offered no tools', () => {
  const agents = createAgents({ id: 'm' });
  assert.deepStrictEqual(Object.keys(agents), ['scout', 'fixer', 'verifier', 'reporter']);
  for (const spec of Object.values(agents)) {
    assert.strictEqual(spec.model, 'm');
    assert.deepStrictEqual(spec.tools, []);
    assert.ok(spec.instructions.length > 50);
  }
});

test('the Verifier is told never to change the verdict', () => {
  assert.match(createAgents({ id: 'm' }).verifier.instructions, /Never change the verdict/);
});
