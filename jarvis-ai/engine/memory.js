/* JARVIS Stage 2 — memory client bridge */
(function (root) {
  'use strict';
  var E = root.JARVIS_ENGINE = root.JARVIS_ENGINE || {};

  function localMemory(getState) {
    var s = getState && getState();
    if (!s || !Array.isArray(s.memory)) return [];
    return s.memory.filter(function (m) { return m && typeof m.t === 'string' && m.t.trim(); }).map(function (m) { return m.t.trim(); });
  }

  function buildPayload(getState, message) {
    var facts = localMemory(getState).slice(0, 50);
    return { message: message, memory: facts };
  }

  function remoteList() {
    if (!E.api || !E.api.available()) return Promise.resolve([]);
    return E.api.request('/api/memory').then(function (r) { return r.memory || []; }, function () { return []; });
  }

  function remoteAdd(text) {
    if (!E.api || !E.api.available()) return Promise.reject({ code: 'NETWORK', message: 'Server memory is unavailable.' });
    return E.api.request('/api/memory', { method: 'POST', body: { text: text, approved: true } }).then(function (r) { return r.entry; });
  }

  function remoteRemove(id) {
    if (!E.api || !E.api.available()) return Promise.reject({ code: 'NETWORK', message: 'Server memory is unavailable.' });
    return E.api.request('/api/memory/' + encodeURIComponent(id), { method: 'DELETE' });
  }

  E.memory = { localMemory: localMemory, buildPayload: buildPayload, remoteList: remoteList, remoteAdd: remoteAdd, remoteRemove: remoteRemove };
})(typeof window !== 'undefined' ? window : globalThis);
