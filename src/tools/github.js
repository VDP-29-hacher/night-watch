// GitHub REST client for Night Watch: allowlisted endpoints only.
// GET/POST /repos/{owner}/{repo}/pulls (list/create). No other paths, no shell.
const ALLOWED_METHODS = ['GET', 'POST'];
const ALLOWED_PATH_PREFIX = '/repos/';

function assertGithubAllowlisted(method, path) {
  if (!ALLOWED_METHODS.includes(method)) throw new Error(`github method not allowlisted: ${method}`);
  if (typeof path !== 'string' || !path.startsWith(ALLOWED_PATH_PREFIX)) {
    throw new Error(`github path not allowlisted: ${path}`);
  }
  const [pathname, query] = path.split('?');
  const segments = pathname.split('/').filter(Boolean);
  // /repos/{owner}/{repo}/pulls[...] -> repos owner repo pulls...
  if (segments.length !== 4 || segments[3] !== 'pulls') {
    throw new Error(`github endpoint not allowlisted: ${path}`);
  }
  if (query !== undefined && (method !== 'GET' || segments[3] !== 'pulls' || segments.length !== 4)) {
    throw new Error(`github query not allowlisted: ${path}`);
  }
}

async function githubFetch(method, path, token, body, fetchImpl) {
  assertGithubAllowlisted(method, path);
  const doFetch = fetchImpl || fetch;
  const headers = { Accept: 'application/vnd.github+json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const options = { method, headers };
  if (body !== undefined && body !== null) options.body = JSON.stringify(body);
  const res = await doFetch(`https://api.github.com${path}`, options);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { json = null; }
  return { status: res.status, ok: res.ok, json };
}

// Adapter shape used by open_pr: { findPr(branch, base), createPr(branch, base, title, body) }
function createGitHubClient(owner, repo, token, fetchImpl) {
  return {
    async findPr(branch, base) {
      const qs = `?head=${owner}:${branch}&base=${base}&state=open`;
      const res = await githubFetch('GET', `/repos/${owner}/${repo}/pulls${qs}`, token, null, fetchImpl);
      if (!res.ok) throw new Error(`github list pulls failed: ${res.status}`);
      const list = Array.isArray(res.json) ? res.json : [];
      return list.length > 0 ? list[0] : null;
    },
    async createPr(branch, base, title, body) {
      const payload = { title, head: branch, base, body };
      const res = await githubFetch('POST', `/repos/${owner}/${repo}/pulls`, token, payload, fetchImpl);
      if (!res.ok) throw new Error(`github create pull failed: ${res.status}`);
      return res.json;
    },
  };
}

module.exports = { githubFetch, assertGithubAllowlisted, createGitHubClient, ALLOWED_METHODS, ALLOWED_PATH_PREFIX };
