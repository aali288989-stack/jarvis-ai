'use strict';

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { retrieveMemory } = require('./contextManager');

const MAX_ENTRIES = 300;

function createMemoryManager(opts = {}) {
  const file = opts.file || path.join(__dirname, '..', '.data', 'memory.json');
  let cache = null;
  let chain = Promise.resolve();

  async function load() {
    if (cache) return cache;
    try {
      const raw = await fsp.readFile(file, 'utf8');
      const parsed = JSON.parse(raw);
      cache = Array.isArray(parsed.entries) ? parsed.entries.slice(0, MAX_ENTRIES) : [];
    } catch (e) {
      cache = [];
    }
    return cache;
  }

  async function persist() {
    await fsp.mkdir(path.dirname(file), { recursive: true });
    const tmp = file + '.' + process.pid + '.tmp';
    await fsp.writeFile(tmp, JSON.stringify({ version: 1, entries: cache }, null, 2), 'utf8');
    await fsp.rename(tmp, file);
  }

  function serialize(fn) {
    const next = chain.then(fn, fn);
    chain = next.catch(() => {});
    return next;
  }

  async function list() {
    const entries = await load();
    return entries.map(x => ({ id: x.id, text: x.text, ts: x.ts, approved: true }));
  }

  function add(text, meta = {}) {
    return serialize(async () => {
      await load();
      const t = String(text || '').trim().slice(0, 500);
      if (!t) throw new Error('Memory text is required.');
      if (meta.approved !== true) throw new Error('Explicit approval is required to store memory.');
      const existing = cache.find(x => x.text.toLowerCase() === t.toLowerCase());
      if (existing) return { ...existing, duplicate: true };
      const entry = { id: crypto.randomUUID(), text: t, ts: Date.now(), approved: true };
      cache.unshift(entry);
      cache = cache.slice(0, MAX_ENTRIES);
      await persist();
      return entry;
    });
  }

  function remove(id) {
    return serialize(async () => {
      await load();
      const before = cache.length;
      cache = cache.filter(x => x.id !== id);
      if (cache.length === before) return false;
      await persist();
      return true;
    });
  }

  async function retrieve(query, limit) {
    const entries = await load();
    return retrieveMemory(entries.map(x => x.text), query, limit || 6);
  }

  async function clear() {
    return serialize(async () => { cache = []; await persist(); return true; });
  }

  return { list, add, remove, retrieve, clear, file, _load: load, _exists: () => fs.existsSync(file) };
}

module.exports = { createMemoryManager, MAX_ENTRIES };
