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

module.exports = {
  SEVERITY_ORDER,
  sortQueueBySeverity,
};
