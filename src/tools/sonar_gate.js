const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Poll SonarQube Cloud quality gate for a pull request.
// Polls every intervalMs (default 60s) for up to maxDurationMs (default 15 min).
// Terminal statuses: OK or ERROR (case-insensitive). Otherwise keeps polling.
async function sonarGate(sonarClient, prId, opts = {}) {
  const intervalMs = opts.intervalMs !== undefined ? opts.intervalMs : 60000;
  const maxDurationMs = opts.maxDurationMs !== undefined ? opts.maxDurationMs : 15 * 60 * 1000;
  const sleep = opts.sleep || defaultSleep;
  const now = opts.now || Date.now;
  const started = now();
  let attempts = 0;
  let last = null;
  while (now() - started < maxDurationMs) {
    attempts += 1;
    last = await sonarClient.getQualityGateStatus(prId);
    const status = String((last && last.status) || '').toUpperCase();
    if (status === 'OK' || status === 'ERROR') {
      return { prId, status, conditions: last.conditions || [], timedOut: false, attempts };
    }
    await sleep(intervalMs);
  }
  return { prId, status: last ? String(last.status) : null, conditions: [], timedOut: true, attempts };
}
module.exports = { sonarGate };
