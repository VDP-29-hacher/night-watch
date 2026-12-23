const assert = require('assert');
const { findPauses, makeMistakesSection, renderReport } = require('../src/report');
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

  it('each line is a markdown bullet', () => {
    const items = [
      { name: 'pkg1', status: 'fixed', prUrl: 'u' }
    ];
    const txt = makeMistakesSection({ items, logLines: [] });
    // Every content line should start with "- "
    const lines = txt.split('\n').filter(l => l.trim() && !l.startsWith('##'));
    for (const line of lines) {
      assert.match(line.trim(), /^- /, `Line should be a markdown bullet: ${line}`);
    }
  });
});

describe('renderReport', () => {
  it('includes Mistakes and limits section after Skipped items', () => {
    const night = { startedAt: '2026-12-22T22:00:00Z', endsAt: '2026-12-23T06:00:00Z' };
    const items = [
      { name: 'pkg1', status: 'skipped', severity: 'high', failReason: 'needs decision', current: '1.0', version: '2.0' },
      { name: 'pkg2', status: 'fixed', severity: 'medium', prUrl: 'https://github.com/o/r/pull/1', current: '1.0', version: '2.0' }
    ];
    const logLines = [
      { timestamp: '2026-12-22T22:00:00Z' },
      { timestamp: '2026-12-22T22:20:00Z' }, // 20-min gap > 15
    ];
    const txt = renderReport({ night, items, intro: 'Intro text', logFile: 'test.jsonl', logLines });
    
    // Should have Mistakes and limits section
    assert.match(txt, /## Mistakes and limits/);
    
    // Should come after Skipped section items
    const skippedIdx = txt.indexOf('## Skipped, with open questions for you');
    const mistakesIdx = txt.indexOf('## Mistakes and limits');
    const notReachedIdx = txt.indexOf('## Not reached');
    assert.ok(skippedIdx !== -1, 'Skipped section should exist');
    assert.ok(mistakesIdx !== -1, 'Mistakes section should exist');
    assert.ok(mistakesIdx > skippedIdx, 'Mistakes section should come after Skipped section');
    if (notReachedIdx !== -1) {
      assert.ok(mistakesIdx < notReachedIdx, 'Mistakes section should come before Not reached section');
    }
    
    // Should have bullet points in Mistakes section
    const mistakesSection = txt.slice(mistakesIdx);
    const bulletLines = mistakesSection.split('\n').filter(l => l.trim().startsWith('- '));
    assert.ok(bulletLines.length >= 2, 'Should have bullet points for pause and open PR');
  });
});