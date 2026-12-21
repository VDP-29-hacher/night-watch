const { applyUpdate } = require('../../src/tools/apply_update');
const { describe, it } = require('node:test');
const assert = require('assert');

describe('applyUpdate', () => {
  it('reuses or creates branch and commits', () => {
    const actions = [];
    const git = {
      branchList: () => ['main', 'nightwatch/pkg-2.0.0'],
      checkoutNew: (b) => actions.push(`new-branch:${b}`),
      checkout: (b) => actions.push(`checkout:${b}`),
      add: (what) => actions.push(`add:${what}`),
      commit: (msg) => actions.push(`commit:${msg}`),
    };
    const npmCmd = (cmd, args, opts) => actions.push('npm:' + args.join(' '));
    applyUpdate('.', 'pkg', '2.0.0', 'nightwatch/pkg-2.0.0', git, npmCmd);
    assert(actions.includes('checkout:nightwatch/pkg-2.0.0'));
    assert(actions.includes('npm:install pkg@2.0.0'));
    assert(actions.includes('commit:Update pkg to 2.0.0'));
  });
});
