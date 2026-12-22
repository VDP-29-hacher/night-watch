// src/retry.js
// Retries a network call with exponential backoff instead of crashing the night.
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function withRetry(fn, opts = {}) {
  const attempts = opts.attempts !== undefined ? opts.attempts : 4;
  const baseMs = opts.baseMs !== undefined ? opts.baseMs : 2000;
  const sleep = opts.sleep || defaultSleep;
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastError = err;
      if (attempt < attempts) await sleep(baseMs * 2 ** (attempt - 1));
    }
  }
  throw lastError;
}

module.exports = { withRetry };
