// SonarQube Cloud Web API client for Night Watch: one read-only endpoint.
//   GET {host}/api/qualitygates/project_status?projectKey=...&pullRequest=...
// Until the pull request has been analysed, SonarQube answers 404: that is reported as PENDING.
const { withRetry } = require('../retry');

function createSonarClient({ host, token, projectKey }, fetchImpl, retryOpts) {
  const doFetch = fetchImpl || fetch;
  return {
    async getQualityGateStatus(prNumber) {
      const qs = `projectKey=${encodeURIComponent(projectKey)}&pullRequest=${encodeURIComponent(prNumber)}`;
      const url = `${host}/api/qualitygates/project_status?${qs}`;
      return withRetry(async () => {
        const res = await doFetch(url, { headers: { Authorization: `Bearer ${token}` } });
        if (res.status === 404) return { status: 'PENDING', conditions: [] };
        if (res.status >= 500 || res.status === 429) throw new Error(`sonar project_status failed: ${res.status}`);
        if (!res.ok) throw new Error(`sonar project_status failed: ${res.status}`);
        const json = await res.json();
        const projectStatus = (json && json.projectStatus) || {};
        return { status: projectStatus.status || 'NONE', conditions: projectStatus.conditions || [] };
      }, retryOpts);
    },
  };
}

// The conditions that failed, in one line for the log and the morning report.
function failedConditions(conditions) {
  return (conditions || [])
    .filter((c) => c.status === 'ERROR')
    .map((c) => `${c.metricKey} ${c.actualValue} (limit ${c.errorThreshold})`)
    .join('; ');
}

module.exports = { createSonarClient, failedConditions };
