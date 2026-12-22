const { openPr } = require('../../src/tools/open_pr');
const { createMockGitHub } = require('../mocks/mockGitHub');
const { describe, it } = require('node:test');
const assert = require('assert');

describe('openPr', () => {
  it('returns existing PR when available', async () => {
    const gh = createMockGitHub([{ id: 'existing', branch: 'br', base: 'main' }]);
    const pr = await openPr(gh, 'br', 'main', 't', 'b');
    assert.strictEqual(pr.id, 'existing');
    assert.strictEqual(pr.reused, true);
    assert.strictEqual(gh.calls.createPr.length, 0);
  });
  it('creates new PR if none exists', async () => {
    const gh = createMockGitHub();
    const pr = await openPr(gh, 'br', 'main', 't', 'b');
    assert.strictEqual(pr.id, 'pr-1');
    assert.strictEqual(pr.reused, false);
    assert.strictEqual(gh.calls.createPr.length, 1);
  });
  it('is idempotent: second openPr reuses the PR instead of duplicating', async () => {
    const gh = createMockGitHub();
    const first = await openPr(gh, 'br', 'main', 't', 'b');
    const second = await openPr(gh, 'br', 'main', 't2', 'b2');
    assert.strictEqual(second.id, first.id);
    assert.strictEqual(gh.calls.createPr.length, 1);
  });
});
