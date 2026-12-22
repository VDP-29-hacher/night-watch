// src/runner.js
// Wires the model, the tools and the agents into an Omega workflow runner (as in cookbook 39).
const { AgentWorkflowRunner, OmegaRuntime, ProviderRegistry, ToolRegistry } = require('@future-agi/omega-core');

function createRunner({ model, tools, agents, onEvent }) {
  const registry = new ToolRegistry();
  for (const definition of tools) registry.register(definition);
  const runtime = new OmegaRuntime({ tools: registry, providers: new ProviderRegistry().register(model) });
  return new AgentWorkflowRunner({ runtime, agents: Object.values(agents), ...(onEvent ? { onEvent } : {}) });
}

module.exports = { createRunner };
