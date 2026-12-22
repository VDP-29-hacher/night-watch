// Version choice: smallest fixing version, avoiding a major bump unless no minor/patch fixes it.
function parseVersion(v) {
  const parts = String(v).split('.').map((p) => Number.parseInt(p, 10));
  return { major: parts[0] || 0, minor: parts[1] || 0, patch: parts[2] || 0 };
}

function compareSemver(a, b) {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  return pa.patch - pb.patch;
}

// fixingVersions: versions that fix the advisory, unsorted.
function chooseTargetVersion(currentVersion, fixingVersions) {
  const current = parseVersion(currentVersion);
  const sorted = fixingVersions.slice().sort(compareSemver);
  const sameMajor = sorted.filter((v) => parseVersion(v).major === current.major);
  if (sameMajor.length > 0) {
    return {
      version: sameMajor[0],
      reason: `minor/patch within same major (${current.major}.x) fixes the advisory`,
    };
  }
  return {
    version: sorted[0],
    reason: `major bump required: no minor/patch fixing version exists for ${currentVersion}`,
  };
}

module.exports = { chooseTargetVersion, parseVersion, compareSemver };
