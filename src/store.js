// src/store.js
// state/queue.json: every package of the night with its status
// (queued, in_progress, fixed, failed, skipped) and what each step found.
// Written atomically after every change, so a crash never leaves a half-written file.
const fs = require('fs');
const path = require('path');
const { writeJsonAtomic, readJson } = require('./state');

const FINISHED = ['fixed', 'failed', 'skipped'];

function createStore(stateDir) {
  const file = path.join(stateDir, 'queue.json');
  let items = [];

  const save = async () => {
    await fs.promises.mkdir(stateDir, { recursive: true });
    await writeJsonAtomic(file, { items });
  };

  return {
    file,
    async load() {
      items = fs.existsSync(file) ? ((await readJson(file)).items || []) : [];
      return items;
    },
    all: () => items.map((it) => ({ ...it })),
    get: (key) => {
      const found = items.find((it) => it.key === key);
      return found ? { ...found } : null;
    },
    // Adds items not seen yet tonight; an item already known keeps its status.
    async addNew(newItems, status) {
      const added = [];
      for (const it of newItems) {
        if (items.some((known) => known.key === it.key)) continue;
        const entry = { ...it, status, addedAt: new Date().toISOString() };
        items.push(entry);
        added.push(entry);
      }
      if (added.length > 0) await save();
      return added;
    },
    async update(key, patch) {
      const index = items.findIndex((it) => it.key === key);
      if (index === -1) throw new Error(`unknown queue item ${key}`);
      items[index] = { ...items[index], ...patch };
      await save();
      return { ...items[index] };
    },
    // An item interrupted by a crash comes first, then the queued ones in severity order.
    next() {
      const pending = items.find((it) => it.status === 'in_progress') || items.find((it) => it.status === 'queued');
      return pending ? { ...pending } : null;
    },
    isFinished: (key) => items.some((it) => it.key === key && FINISHED.includes(it.status)),
  };
}

module.exports = { createStore, FINISHED };
