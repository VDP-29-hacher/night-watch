const { sortQueueBySeverity, SEVERITY_ORDER } = require('../src/queue');
const assert = require('assert');
const { describe, it } = require('node:test');

describe('queue.js', () => {
  it('should sort queue by severity order', () => {
    const input = [
      { name: 'pkg1', severity: 'moderate' },
      { name: 'pkg2', severity: 'critical' },
      { name: 'pkg3', severity: 'outdated-only' },
      { name: 'pkg4', severity: 'high' }
    ];
    const sorted = sortQueueBySeverity(input);
    assert.deepStrictEqual(sorted.map(pkg => pkg.severity), [
      'critical', 'high', 'moderate', 'outdated-only'
    ]);
  });

  it('should keep order within the same severity', () => {
    const input = [
      { name: 'a', severity: 'low' },
      { name: 'b', severity: 'low' },
    ];
    const sorted = sortQueueBySeverity(input);
    assert.deepStrictEqual(sorted.map(pkg => pkg.name), ['a', 'b']);
  });
});
