const { openPr } = require('../../src/tools/open_pr');
const { describe, it } = require('node:test');
const assert = require('assert');

describe('openPr', () => {
  it('returns existing PR when available', () => {
    const gh = {
      findPr: (branch, base) => ({ id: 'existing', branch, base }),
      createPr: (branch, base, title, body) => ({ id: 'new', branch }),
    };
    assert.strictEqual(openPr(gh, 'br', 'main', 't', 'b').id, 'existing');
  });
  it('creates new PR if none exists', () => {
    const gh = {
      findPr: () => null,
      createPr: (branch) => ({ id: 'new', branch }),
    };
    assert.strictEqual(openPr(gh, 'br', 'main', 't', 'b').id, 'new');
  });
});
