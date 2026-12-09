/* JARVIS Stage 2 — client context window builder */
(function (root) {
  'use strict';
  var E = root.JARVIS_ENGINE = root.JARVIS_ENGINE || {};

  function buildHistory(chat, limit) {
    var max = limit || 20;
    if (!Array.isArray(chat)) return [];
    return chat.slice(-max).map(function (m) {
      if (!m || typeof m.t !== 'string') return null;
      return { role: m.r === 'u' ? 'user' : 'assistant', text: m.t.slice(0, 4000) };
    }).filter(Boolean);
  }

  E.context = { buildHistory: buildHistory };
})(typeof window !== 'undefined' ? window : globalThis);
