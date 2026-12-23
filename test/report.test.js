const assert = require('assert');
const { findPauses, makeMistakesSection, patchedRenderReport } = require('../src/report');
const { describe, it } = require('node:test');

describe('findPauses', () => {
  it('detects pause over N minutes', () => {
    const base = Date.parse('2026-12-22T00:00:00Z');
    const lines = [
      { timestamp: new Date(base).toISOString() },
      { timestamp: new Date(base + 4 * 60 * 1000).toISOString() }, // 4 min
      { timestamp: new Date(base + 25 * 60 * 1000).toISOString() }, // +21 min
      { timestamp: new Date(base + 30 * 60 * 1000).toISOString() }, // +5 min
    ];
    const pauses = findPauses(lines, 15);
    assert.strictEqual(pauses.length, 1);
    assert.strictEqual(pauses[0].minutes, 21);
    assert.match(pauses[0].start, /T00:04/);
    assert.match(pauses[0].end, /T00:25/);
  });

  it('returns empty if no gap exceeds limit', () => {
    const base = Date.now();
    const lines = Array.from({ length: 10 }, (_, i) => ({ timestamp: new Date(base + i * 5 * 60 * 1000).toISOString() }));
    assert.deepStrictEqual(findPauses(lines, 15), []);
  });
});

describe('makeMistakesSection', () => {
  it('reports PR review and model wording mistakes', () => {
    const items = [
      { name: 'pkg1', status: 'fixed', prUrl: 'u', verifierNote: 'accepted.' },
      { name: 'pkg2', status: 'failed', revert: { reverted: false } }
    ];
    const pauses = [
      { timestamp: '2026-12-22T01:00:00Z' },
      { timestamp: '2026-12-22T01:22:00Z' }, // 22-min gap
    ];
    const txt = makeMistakesSection({ items, logLines: pauses });
    assert.match(txt, /paused from 01:00 to 01:22/);
    assert.match(txt, /for pkg1 is open and waiting/);
    assert.match(txt, /Verifier note for pkg1 says the PR was accepted/);
    assert.match(txt, /Failed revert for pkg2/);
  });
});

describe('patchedRenderReport', () => {
  it('inserts the Mistakes section after Skipped', () => {
    // Minimal stub to check insertion point
    function fakeRenderReport({night,items,intro,logFile,logLines}) {
      return [
        '# Night Watch', '',
        '## Totals', '',
        '| Fixed | Failed | Skipped | Not reached |',
        '## Fixed', '',
        '## Failed (reverted)', '',
        '## Skipped, with open questions for you', '',
        'End.'
      ].join('\n');
    }
    // Provide required args for renderReport compatibility
    const txt = patchedRenderReport({ night: {}, items: [], intro: '', logFile: '', logLines: [] }, fakeRenderReport);
    assert.match(txt, /## Mistakes and limits/);
  });
});
