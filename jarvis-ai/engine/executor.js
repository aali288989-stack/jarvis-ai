/* JARVIS Stage 2 — authorised local action executor */
(function (root) {
  'use strict';
  var E = root.JARVIS_ENGINE = root.JARVIS_ENGINE || {};

  var LIMITS = { title: 500, query: 200, text: 2000, memory: 500 };
  var SECTIONS = ['home', 'chat', 'voice', 'tasks', 'research', 'files', 'market', 'content', 'memory', 'providers', 'settings'];
  var ALLOWED = ['task.add', 'task.complete', 'note.add', 'memory.add', 'research.add', 'ui.search', 'ui.open'];

  function fail(code, message) { return { ok: false, code: code, message: message }; }

  function validate(action) {
    if (!action || typeof action !== 'object') return fail('INVALID_ACTION', 'Action object required.');
    if (ALLOWED.indexOf(action.name) < 0) return fail('NOT_ALLOWED', 'Action is not authorized: ' + String(action.name));
    var a = action.args || {};
    var out = {};
    if (action.name === 'ui.open') {
      if (SECTIONS.indexOf(a.section) < 0) return fail('INVALID_ARG', 'Unknown section.');
      out.section = a.section;
      return { ok: true, action: { name: action.name, args: out } };
    }
    if (action.name === 'ui.search') {
      if (typeof a.query !== 'string' || !a.query.trim()) return fail('MISSING_ARG', 'query is required.');
      out.query = a.query.trim().slice(0, LIMITS.query);
      return { ok: true, action: { name: action.name, args: out } };
    }
    if (action.name === 'task.add') {
      if (typeof a.title !== 'string' || !a.title.trim()) return fail('MISSING_ARG', 'title is required.');
      out.title = a.title.trim().slice(0, LIMITS.title);
      out.priority = ['high', 'medium', 'low'].indexOf(a.priority) >= 0 ? a.priority : 'medium';
      out.due = typeof a.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.due) ? a.due : '';
      return { ok: true, action: { name: action.name, args: out } };
    }
    if (action.name === 'task.complete') {
      if (typeof a.query !== 'string' || !a.query.trim()) return fail('MISSING_ARG', 'query is required.');
      out.query = a.query.trim().slice(0, LIMITS.query);
      return { ok: true, action: { name: action.name, args: out } };
    }
    if (action.name === 'note.add') {
      if (typeof a.text !== 'string' || !a.text.trim()) return fail('MISSING_ARG', 'text is required.');
      out.text = a.text.trim().slice(0, LIMITS.text);
      return { ok: true, action: { name: action.name, args: out } };
    }
    if (action.name === 'memory.add') {
      if (typeof a.text !== 'string' || !a.text.trim()) return fail('MISSING_ARG', 'text is required.');
      out.text = a.text.trim().slice(0, LIMITS.memory);
      return { ok: true, action: { name: action.name, args: out } };
    }
    if (action.name === 'research.add') {
      if (typeof a.query !== 'string' || !a.query.trim()) return fail('MISSING_ARG', 'query is required.');
      out.query = a.query.trim().slice(0, LIMITS.text);
      return { ok: true, action: { name: action.name, args: out } };
    }
    return fail('NOT_ALLOWED', 'Unhandled action.');
  }

  function createExecutor(host) {
    var h = host || {};

    function run(action) {
      var v = validate(action);
      if (!v.ok) return v;
      var a = v.action, args = a.args;
      try {
        if (a.name === 'task.add') {
          var task = h.addTask({ title: args.title, priority: args.priority, due: args.due });
          return { ok: true, action: a.name, result: task, message: 'Task added: ' + args.title };
        }
        if (a.name === 'task.complete') {
          var done = h.completeTask(args.query);
          if (!done) return { ok: false, action: a.name, code: 'NOT_FOUND', message: 'No open task matched "' + args.query + '".' };
          return { ok: true, action: a.name, result: done, message: 'Task completed: ' + (done.t || args.query) };
        }
        if (a.name === 'note.add') {
          var note = h.addNote(args.text);
          return { ok: true, action: a.name, result: note, message: 'Note saved.' };
        }
        if (a.name === 'memory.add') {
          var mem = h.addMemory(args.text);
          return { ok: true, action: a.name, result: mem, message: 'Saved to memory (approved).' };
        }
        if (a.name === 'research.add') {
          var r = h.addResearch(args.query);
          return { ok: true, action: a.name, result: r, message: 'Research item saved.' };
        }
        if (a.name === 'ui.search') {
          if (typeof h.openSearch === 'function') h.openSearch(args.query);
          return { ok: true, action: a.name, message: 'Search opened for "' + args.query + '".' };
        }
        if (a.name === 'ui.open') {
          if (typeof h.go !== 'function') return { ok: false, code: 'UNAVAILABLE', message: 'Navigation unavailable.' };
          h.go(args.section);
          return { ok: true, action: a.name, message: 'Opened ' + args.section + '.' };
        }
        return fail('NOT_ALLOWED', 'Unhandled action.');
      } catch (err) {
        return { ok: false, action: a.name, code: (err && err.code) || 'EXEC_FAILED', message: (err && err.message) || 'Action failed.' };
      }
    }

    return { run: run, validate: validate, allowed: ALLOWED.slice() };
  }

  E.executor = { createExecutor: createExecutor, validate: validate, allowed: ALLOWED.slice() };
})(typeof window !== 'undefined' ? window : globalThis);
