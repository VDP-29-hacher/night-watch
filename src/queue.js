const { chooseTargetVersion } = require('./tools/version_choice');

// Severities: in order
const SEVERITY_ORDER = ['critical', 'high', 'moderate', 'low', 'outdated-only'];

// Sorts package queue items by severity, with stable order within each severity
function sortQueueBySeverity(queue) {
  return queue.slice().sort((a, b) => {
    const sa = SEVERITY_ORDER.indexOf(a.severity);
    const sb = SEVERITY_ORDER.indexOf(b.severity);
    if (sa !== sb) return sa - sb;
    return 0;
  });
}

const itemKey = (name, version) => `${name}@${version}`;
const branchName = (name, version) => `nightwatch/${name.replace(/^@/, '').replace(/\//g, '-')}-${version}`;
const stripRange = (spec) => String(spec || '').replace(/^[^\d]*/, '');
const higherSeverity = (a, b) => (SEVERITY_ORDER.indexOf(a) <= SEVERITY_ORDER.indexOf(b) ? a : b);

// Builds the night's work queue from `npm audit --json` and `npm outdated --json`.
// Only direct dependencies can be updated with `npm install <pkg>@<version>`:
// a vulnerable transitive package is fixed by updating the direct dependency npm names in
// fixAvailable. Anything Night Watch cannot fix alone becomes a skipped item with a question.
function buildQueue(audit, outdated, directDeps) {
  const deps = directDeps || {};
  const updates = new Map();
  const skipped = [];
  const currentOf = (name) => (outdated && outdated[name] && outdated[name].current) || stripRange(deps[name]);

  for (const [name, vuln] of Object.entries((audit && audit.vulnerabilities) || {})) {
    const fix = vuln.fixAvailable;
    const advisories = (vuln.via || []).filter((v) => v && typeof v === 'object').map((v) => v.url || v.title).filter(Boolean);
    if (fix && typeof fix === 'object' && deps[fix.name]) {
      const prev = updates.get(fix.name);
      const advisoryList = prev ? [...new Set([...prev.advisories, ...advisories])] : advisories;
      const severity = prev ? higherSeverity(prev.severity, vuln.severity) : vuln.severity;
      const current = currentOf(fix.name);
      const choice = chooseTargetVersion(current, [fix.version]);
      updates.set(fix.name, {
        name: fix.name, current, version: fix.version, severity, advisories: advisoryList,
        reason: fix.isSemVerMajor ? `major bump required: npm audit reports no fix inside ${current}'s major` : choice.reason,
        via: prev ? [...new Set([...prev.via, name])] : [name],
      });
    } else if (!updates.has(name)) {
      const question = fix === false
        ? `No fixed version of ${name} exists yet (${vuln.severity}). Replace it, or accept the risk?`
        : `${name} (${vuln.severity}) is not a direct dependency and npm names no direct update that fixes it. Run "npm audit fix" by hand and review it?`;
      skipped.push({ name, current: currentOf(name), version: null, severity: vuln.severity, advisories, question });
    }
  }

  for (const [name, info] of Object.entries(outdated || {})) {
    if (!deps[name] || updates.has(name) || !info.wanted || info.wanted === info.current) continue;
    updates.set(name, {
      name, current: info.current, version: info.wanted, severity: 'outdated-only', advisories: [],
      reason: `outdated: ${info.wanted} is the newest version allowed by the range in package.json`, via: [],
    });
  }

  const withIds = (item) => ({ ...item, key: itemKey(item.name, item.version || 'none'), branch: item.version ? branchName(item.name, item.version) : null });
  return {
    queue: sortQueueBySeverity([...updates.values()]).map(withIds),
    skipped: skipped.filter((s) => !updates.has(s.name)).map(withIds),
  };
}

module.exports = {
  SEVERITY_ORDER,
  sortQueueBySeverity,
  buildQueue,
  itemKey,
  branchName,
};
