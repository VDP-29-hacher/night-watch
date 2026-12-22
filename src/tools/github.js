// GitHub REST client for Night Watch: allowlisted endpoints only, no shell.
//   GET   /repos/{owner}/{repo}/pulls?...      list open PRs for a branch
//   POST  /repos/{owner}/{repo}/pulls          open a PR
//   PATCH /repos/{owner}/{repo}/pulls/{number} close a PR Night Watch opened
const { withRetry } = require('../retry');

const ALLOWED_METHODS = ['GET', 'POST', 'PATCH'];
const ALLOWED_PATH_PREFIX = '/repos/';

function assertGithubAllowlisted(method, path) {
  if (!ALLOWED_METHODS.includes(method)) throw new Error(`github method not allowlisted: ${method}`);
  if (typeof path !== 'string' || !path.startsWith(ALLOWED_PATH_PREFIX)) {
    throw new Error(`github path not allowlisted: ${path}`);
  }
  const [pathname, query] = path.split('?');
  const segments = pathname.split('/').filter(Boolean);
  // /repos/{owner}/{repo}/pulls[/{number}] -> repos owner repo pulls [number]
  const isPullList = segments.length === 4 && segments[3] === 'pulls';
  const isOnePull = segments.length === 5 && segments[3] === 'pulls' && /^\d+$/.test(segments[4]);
  const ok = (isPullList && (method === 'GET' || (method === 'POST' && query === undefined)))
    || (isOnePull && method === 'PATCH' && query === undefined);
  if (!ok) throw new Error(`github endpoint not allowlisted: ${method} ${path}`);
}

async function githubFetch(method, path, token, body, fetchImpl) {
  assertGithubAllowlisted(method, path);
  const doFetch = fetchImpl || fetch;
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'night-watch' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const options = { method, headers };
  if (body !== undefined && body !== null) options.body = JSON.stringify(body);
  const res = await doFetch(`https://api.github.com${path}`, options);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { json = null; }
  return { status: res.status, ok: res.ok, json };
}

// Adapter shape used by open_pr and revert:
// { findPr(branch, base), createPr(branch, base, title, body), closePr(number, note) }
function createGitHubClient(owner, repo, token, fetchImpl, retryOpts) {
  const call = (method, path, body) => withRetry(async () => {
    const res = await githubFetch(method, path, token, body, fetchImpl);
    // 5xx and rate limits are worth another try; other errors are returned to the caller.
    if (res.status >= 500 || res.status === 429) throw new Error(`github ${method} ${path} failed: ${res.status}`);
    return res;
  }, retryOpts);
  return {
    async findPr(branch, base) {
      const qs = `?head=${owner}:${branch}&base=${base}&state=open`;
      const res = await call('GET', `/repos/${owner}/${repo}/pulls${qs}`, null);
      if (!res.ok) throw new Error(`github list pulls failed: ${res.status}`);
      const list = Array.isArray(res.json) ? res.json : [];
      return list.length > 0 ? list[0] : null;
    },
    async createPr(branch, base, title, body) {
      const payload = { title, head: branch, base, body };
      const res = await call('POST', `/repos/${owner}/${repo}/pulls`, payload);
      if (!res.ok) throw new Error(`github create pull failed: ${res.status}`);
      return res.json;
    },
    async closePr(number, note) {
      const payload = { state: 'closed', body: note };
      const res = await call('PATCH', `/repos/${owner}/${repo}/pulls/${number}`, payload);
      if (!res.ok) throw new Error(`github close pull failed: ${res.status}`);
      return res.json;
    },
  };
}

module.exports = { githubFetch, assertGithubAllowlisted, createGitHubClient, ALLOWED_METHODS, ALLOWED_PATH_PREFIX };
