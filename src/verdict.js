// src/verdict.js
// The Verifier's gate, in code: an update is accepted only when it was applied,
// the tests pass, the pull request is open and the SonarQube quality gate is OK.
// The model never takes this decision; it only explains it.
const MAX_REASON = 400;
const shorten = (text) => {
  const flat = String(text || '').replace(/\s+/g, ' ').trim();
  return flat.length > MAX_REASON ? `...${flat.slice(-MAX_REASON)}` : flat;
};

function decide(item) {
  const applied = item.apply_update || {};
  const tests = item.run_tests || {};
  const pr = item.open_pr || {};
  const gate = item.sonar_gate || {};
  const reject = (reason) => ({ accepted: false, reason, summary: `Verdict: rejected. Reason: ${reason}` });

  if (!applied.applied) return reject(`the update could not be applied: ${shorten(applied.error)}`);
  if (!tests.passed) return reject(`tests failed after the update: ${shorten(tests.outputTail)}`);
  if (!pr.opened) return reject(`the pull request could not be opened: ${shorten(pr.error)}`);
  if (gate.status !== 'OK') {
    if (gate.timedOut) return reject('SonarQube Cloud did not report a quality gate within 15 minutes');
    if (gate.error) return reject(`the quality gate could not be read: ${shorten(gate.error)}`);
    return reject(`the SonarQube quality gate is ${gate.status}${gate.failed ? `: ${gate.failed}` : ''}`);
  }
  return {
    accepted: true,
    reason: 'tests passed and the SonarQube quality gate is OK',
    summary: `Verdict: accepted. Tests passed, quality gate OK, pull request ${pr.prUrl}.`,
  };
}

module.exports = { decide };
