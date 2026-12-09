'use strict';

const MAX = { title: 500, query: 200, text: 2000, memory: 500, section: 30 };

const ALLOWED = {
  'task.add': {
    required: ['title'],
    fields: { title: MAX.title, priority: ['high', 'medium', 'low'], due: MAX.section },
    describe: 'Add one task to the local task list.'
  },
  'task.complete': {
    required: ['query'],
    fields: { query: MAX.query },
    describe: 'Mark one matching task as completed.'
  },
  'note.add': {
    required: ['text'],
    fields: { text: MAX.text },
    describe: 'Add one note.'
  },
  'memory.add': {
    required: ['text'],
    fields: { text: MAX.memory },
    describe: 'Store one explicitly approved memory fact.'
  },
  'research.add': {
    required: ['query'],
    fields: { query: MAX.text },
    describe: 'Save one research item.'
  },
  'ui.search': {
    required: ['query'],
    fields: { query: MAX.query },
    describe: 'Open global search with a query.'
  },
  'ui.open': {
    required: ['section'],
    fields: { section: ['home', 'chat', 'voice', 'tasks', 'research', 'files', 'market', 'content', 'memory', 'providers', 'settings'] },
    describe: 'Open one app section.'
  }
};

class ActionError extends Error {
  constructor(code, message) { super(message); this.code = code; this.name = 'ActionError'; }
}

function validateAction(action) {
  if (!action || typeof action !== 'object') throw new ActionError('INVALID_ACTION', 'Action object required.');
  const spec = ALLOWED[action.name];
  if (!spec) throw new ActionError('NOT_ALLOWED', 'Action is not authorized: ' + String(action.name));
  const args = action.args || {};
  if (typeof args !== 'object' || Array.isArray(args)) throw new ActionError('INVALID_ARGS', 'Action args must be an object.');
  const out = {};
  for (const key of spec.required) {
    const v = args[key];
    if (typeof v !== 'string' || !v.trim()) throw new ActionError('MISSING_ARG', 'Missing required argument: ' + key);
    const limit = spec.fields[key];
    if (Array.isArray(limit)) {
      if (!limit.includes(v)) throw new ActionError('INVALID_ARG', 'Invalid value for ' + key + '.');
      out[key] = v;
    } else {
      out[key] = v.trim().slice(0, limit);
    }
  }
  if (args.priority !== undefined) {
    const p = String(args.priority).toLowerCase();
    out.priority = ['high', 'medium', 'low'].includes(p) ? p : 'medium';
  }
  if (args.due !== undefined) {
    const due = String(args.due).trim();
    if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) throw new ActionError('INVALID_ARG', 'due must be YYYY-MM-DD.');
    out.due = due;
  }
  return { name: action.name, args: out };
}

function listActions() {
  return Object.entries(ALLOWED).map(([name, spec]) => ({
    name,
    describe: spec.describe,
    required: spec.required.slice()
  }));
}

module.exports = { validateAction, listActions, ALLOWED, ActionError };
