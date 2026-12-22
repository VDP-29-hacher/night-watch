// src/config.js
// Night Watch settings, read from .env (if present) and the environment.
const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');

function loadEnvFile(file = path.join(ROOT_DIR, '.env')) {
  if (fs.existsSync(file)) process.loadEnvFile(file);
}

function readConfig(env = process.env, rootDir = ROOT_DIR) {
  const [owner = '', repo = ''] = String(env.TARGET_REPO || '').split('/');
  return {
    rootDir,
    model: env.OMEGA_MODEL || 'ollama:qwen2.5:3b',
    ollamaBaseUrl: env.OLLAMA_BASE_URL || 'http://localhost:11434/v1',
    owner,
    repo,
    targetDir: path.resolve(rootDir, env.TARGET_DIR || '../night-shift-target'),
    baseBranch: env.BASE_BRANCH || 'main',
    githubToken: env.GITHUB_TOKEN || '',
    sonarToken: env.SONAR_TOKEN || '',
    sonarProjectKey: env.SONAR_PROJECT_KEY_TARGET || '',
    sonarHost: env.SONAR_HOST || 'https://sonarcloud.io',
    nightHours: Number(env.NIGHT_HOURS || 7),
    rescanMinutes: Number(env.RESCAN_MINUTES || 30),
    stateDir: path.join(rootDir, 'state'),
    runsDir: path.join(rootDir, 'runs'),
  };
}

// Lists what is missing before a real night can start (no secret values are printed).
function missingSettings(config) {
  const missing = [];
  if (!config.owner || !config.repo) missing.push('TARGET_REPO (owner/name)');
  if (!fs.existsSync(path.join(config.targetDir, 'package.json'))) missing.push(`TARGET_DIR (no package.json in ${config.targetDir})`);
  if (!config.githubToken) missing.push('GITHUB_TOKEN');
  if (!config.sonarToken) missing.push('SONAR_TOKEN');
  if (!config.sonarProjectKey) missing.push('SONAR_PROJECT_KEY_TARGET');
  if (!(config.nightHours > 0)) missing.push('NIGHT_HOURS (a number above 0)');
  if (!(config.rescanMinutes > 0)) missing.push('RESCAN_MINUTES (a number above 0)');
  return missing;
}

module.exports = { ROOT_DIR, loadEnvFile, readConfig, missingSettings };
