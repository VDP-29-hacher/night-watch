// Test doubles for the Night Watch adapters: no git, npm, GitHub, SonarQube or model is reached.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { functionModel } = require('@future-agi/omega-core/testing');
const { createMockGitHub } = require('../mocks/mockGitHub');

function createFakeGit(branches = ['main']) {
  const known = new Set(branches);
  const ops = [];
  let current = 'main';
  return {
    ops,
    known,
    branchList: async () => [...known],
    checkout: async (b) => { ops.push(`checkout ${b}`); current = b; },
    checkoutNew: async (b) => { ops.push(`checkout -b ${b}`); known.add(b); current = b; },
    isClean: async () => false,
    addLockfiles: async () => { ops.push('add'); },
    commit: async (msg) => { ops.push(`commit ${msg}`); },
    headSha: async () => 'abc123',
    pushBranch: async (b) => { ops.push(`push ${b}`); },
    deleteRemoteBranch: async (b) => { ops.push(`push --delete ${b}`); },
    deleteLocalBranch: async (b) => { ops.push(`branch -D ${b}`); known.delete(b); },
    current: () => current,
  };
}

function createFakeNpm({ testsPass = true, installFails = false } = {}) {
  const calls = { install: [], test: 0, ci: 0 };
  return {
    calls,
    install: async (name, version) => {
      calls.install.push(`${name}@${version}`);
      if (installFails) throw new Error(`npm install ${name}@${version} failed: ERESOLVE`);
    },
    test: async () => {
      calls.test += 1;
      return { passed: testsPass, outputTail: testsPass ? 'ok' : '1 failing: renders date' };
    },
    ci: async () => { calls.ci += 1; },
  };
}

// GitHub mock with the PR fields the real API returns.
function createFakeGitHub() {
  const gh = createMockGitHub();
  const closed = [];
  return {
    calls: gh.calls,
    closed,
    findPr: async (branch, base) => gh.findPr(branch, base),
    createPr: async (branch, base, title, body) => {
      const pr = gh.createPr(branch, base, title, body);
      const number = gh.calls.createPr.length;
      return { ...pr, number, html_url: `https://github.com/o/r/pull/${number}` };
    },
    closePr: async (number, note) => { closed.push({ number, note }); },
  };
}

const fakeSonar = (status) => ({ getQualityGateStatus: async () => ({ status, conditions: status === 'ERROR' ? [{ status: 'ERROR', metricKey: 'new_coverage', actualValue: '40', errorThreshold: '80' }] : [] }) });

// A model that answers every agent with a short line naming the agent.
const fakeModel = () => functionModel({ id: 'fake-model', respond: (request) => ({ content: `${request.agent.id}: ${request.messages.filter((m) => m.role === 'user').at(-1).content.slice(0, 60)}` }) });

function tempConfig(overrides = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'night-watch-test-'));
  return {
    rootDir: root,
    model: 'ollama:fake',
    targetDir: path.join(root, 'target'),
    baseBranch: 'main',
    owner: 'o',
    repo: 'r',
    nightHours: 1,
    rescanMinutes: 30,
    stateDir: path.join(root, 'state'),
    runsDir: path.join(root, 'runs'),
    ...overrides,
  };
}

const AUDIT = {
  vulnerabilities: {
    lodash: { severity: 'high', fixAvailable: { name: 'lodash', version: '4.17.21', isSemVerMajor: false }, via: [{ url: 'https://github.com/advisories/GHSA-35jh-r3h4-6jhm' }] },
    minimist: { severity: 'critical', fixAvailable: { name: 'mkdirp', version: '0.5.6', isSemVerMajor: false }, via: [{ url: 'https://github.com/advisories/GHSA-xvch-5gv4-984h' }] },
    'old-lib': { severity: 'moderate', fixAvailable: false, via: [{ title: 'Prototype pollution' }] },
  },
};
const OUTDATED = {
  lodash: { current: '4.17.15', wanted: '4.17.21', latest: '4.17.21' },
  mkdirp: { current: '0.5.1', wanted: '0.5.6', latest: '3.0.1' },
  express: { current: '4.18.1', wanted: '4.21.2', latest: '5.1.0' },
};
const DEPS = { lodash: '^4.17.15', mkdirp: '^0.5.1', express: '^4.18.1' };

module.exports = { createFakeGit, createFakeNpm, createFakeGitHub, fakeSonar, fakeModel, tempConfig, AUDIT, OUTDATED, DEPS };
