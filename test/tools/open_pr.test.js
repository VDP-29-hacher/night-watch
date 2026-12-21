const { openPr } = require('../../src/tools/open_pr');
const { createMockGitHub } = require('../mocks/mockGitHub');
const { describe, it } = require('node:test');
const assert = require('assert');

describe('openPr', () => {
  it('returns existing PR when available', () => {
    const gh = createMockGitHub([{ id: 'existing', branch: 'br', base: 'main' }]);
    const pr = openPr(gh, 'br', 'main', 't', 'b');
    assert.strictEqual(pr.id, 'existing');
    assert.strictEqual(gh.calls.createPr.length, 0);
  });
  it('creates new PR if none exists', () => {
    const gh = createMockGitHub();
    const pr = openPr(gh, 'br', 'main', 't', 'b');
    assert.strictEqual(pr.id, 'pr-1');
    assert.strictEqual(gh.calls.createPr.length, 1);
  });
  it('is idempotent: second openPr reuses the PR instead of duplicating', () => {
    const gh = createMockGitHub();
    const first = openPr(gh, 'br', 'main', 't', 'b');
    const second = openPr(gh, 'br', 'main', 't2', 'b2');
    assert.strictEqual(second.id, first.id);
    assert.strictEqual(gh.calls.createPr.length, 1);
  });
});
