const { githubFetch, assertGithubAllowlisted, createGitHubClient } = require('../../src/tools/github');
const { describe, it } = require('node:test');
const assert = require('assert');

describe('github allowlist', () => {
  it('allows GET/POST /repos/{owner}/{repo}/pulls', () => {
    assert.doesNotThrow(() => assertGithubAllowlisted('GET', '/repos/o/r/pulls?head=o:br&base=main&state=open'));
    assert.doesNotThrow(() => assertGithubAllowlisted('POST', '/repos/o/r/pulls'));
  });
  it('rejects other methods, paths and issue endpoints', () => {
    assert.throws(() => assertGithubAllowlisted('DELETE', '/repos/o/r/pulls/1'));
    assert.throws(() => assertGithubAllowlisted('GET', '/repos/o/r/issues'));
    assert.throws(() => assertGithubAllowlisted('GET', '/repos/o/r/pulls/1'));
    assert.throws(() => assertGithubAllowlisted('GET', '/user'));
  });
  it('githubFetch refuses non-allowlisted call before fetching', async () => {
    let fetched = false;
    const spy = async () => { fetched = true; return { status: 200, ok: true, text: async () => '[]' }; };
    await assert.rejects(() => githubFetch('DELETE', '/repos/o/r/pulls/1', 'tok', null, spy));
    assert.strictEqual(fetched, false);
  });
});

describe('createGitHubClient', () => {
  it('findPr returns first open PR for branch or null', async () => {
    const fetchImpl = async (url, opts) => {
      assert.ok(url.includes('head=o:br'));
      return { status: 200, ok: true, text: async () => JSON.stringify([{ number: 7, html_url: 'http://x/7' }]) };
    };
    const client = createGitHubClient('o', 'r', 'tok', fetchImpl);
    const pr = await client.findPr('br', 'main');
    assert.strictEqual(pr.number, 7);
    const empty = async () => ({ status: 200, ok: true, text: async () => '[]' });
    const client2 = createGitHubClient('o', 'r', 'tok', empty);
    assert.strictEqual(await client2.findPr('br', 'main'), null);
  });
  it('createPr POSTs title head base body', async () => {
    let captured = null;
    const fetchImpl = async (url, opts) => {
      captured = { url, opts };
      return { status: 201, ok: true, text: async () => JSON.stringify({ number: 8 }) };
    };
    const client = createGitHubClient('o', 'r', 'tok', fetchImpl);
    const pr = await client.createPr('br', 'main', 't', 'b');
    assert.strictEqual(pr.number, 8);
    assert.strictEqual(captured.opts.method, 'POST');
    assert.ok(captured.url.includes('/repos/o/r/pulls'));
  });
});
