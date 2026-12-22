// src/model.js
// Builds the Omega model provider named by OMEGA_MODEL (vendor:model).
// Only a local Ollama model is wired: it has no quota, so it can run all night.
const { chatCompletionsModel } = require('@future-agi/omega-core');

const MODEL_PROVIDER_ID = 'night-watch-model';

function parseModelName(value) {
  const text = String(value || '');
  const sep = text.indexOf(':');
  if (sep <= 0) throw new Error(`OMEGA_MODEL must look like vendor:model, got "${text}"`);
  return { vendor: text.slice(0, sep), name: text.slice(sep + 1) };
}

function createModel(config) {
  const { vendor, name } = parseModelName(config.model);
  if (vendor !== 'ollama') {
    throw new Error(`OMEGA_MODEL vendor "${vendor}" is not wired yet; use ollama:<model>`);
  }
  return chatCompletionsModel({
    id: MODEL_PROVIDER_ID,
    baseUrl: config.ollamaBaseUrl,
    model: name,
    apiKey: 'ollama',
  });
}

module.exports = { MODEL_PROVIDER_ID, parseModelName, createModel };
