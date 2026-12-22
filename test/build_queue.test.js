const { buildQueue, branchName } = require('../src/queue');
const { AUDIT, OUTDATED, DEPS } = require('./helpers/fakes');
const assert = require('assert');
const { describe, it } = require('node:test');

describe('buildQueue', () => {
  const { queue, skipped } = buildQueue(AUDIT, OUTDATED, DEPS);

  it('orders updates by severity, outdated-only last', () => {
    assert.deepStrictEqual(queue.map((it) => `${it.name}:${it.severity}`), ['mkdirp:critical', 'lodash:high', 'express:outdated-only']);
  });

  it('fixes a transitive vulnerability through the direct dependency npm names', () => {
    const mkdirp = queue.find((it) => it.name === 'mkdirp');
    assert.strictEqual(mkdirp.version, '0.5.6');
    assert.deepStrictEqual(mkdirp.via, ['minimist']);
    assert.strictEqual(mkdirp.current, '0.5.1');
  });

  it('gives every item a key and a nightwatch/ branch', () => {
    const lodash = queue.find((it) => it.name === 'lodash');
    assert.strictEqual(lodash.key, 'lodash@4.17.21');
    assert.strictEqual(lodash.branch, 'nightwatch/lodash-4.17.21');
    assert.strictEqual(branchName('@scope/pkg', '1.2.3'), 'nightwatch/scope-pkg-1.2.3');
  });

  it('turns what Night Watch cannot fix into a skipped item with a question', () => {
    assert.strictEqual(skipped.length, 1);
    assert.strictEqual(skipped[0].name, 'old-lib');
    assert.match(skipped[0].question, /No fixed version/);
  });

  it('handles an empty scan', () => {
    assert.deepStrictEqual(buildQueue({}, {}, {}), { queue: [], skipped: [] });
  });
});
