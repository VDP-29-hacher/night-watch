const { scanDependencies } = require('../../src/tools/scan_dependencies');
const { describe, it } = require('node:test');
const assert = require('assert');

describe('scanDependencies', () => {
  it('returns audit and outdated results (mocked)', async () => {
    const result = await scanDependencies('/tmp', async (cmdArray, cwd) => {
      if (cmdArray.join(' ').includes('audit')) return { vulnerabilities: [{pkg: 'foo', severity: 'critical' }] };
      if (cmdArray.join(' ').includes('outdated')) return { foo: { current: '1.0.0', wanted: '1.2.0', latest: '2.0.0' } };
    });
    assert.deepStrictEqual(result, {
      audit: { vulnerabilities: [{pkg: 'foo', severity:'critical'}] },
      outdated: { foo: { current: '1.0.0', wanted: '1.2.0', latest: '2.0.0' } }
    });
  });
});
