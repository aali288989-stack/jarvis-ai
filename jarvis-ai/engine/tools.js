/* JARVIS Stage 2 — tool registry (client view, mirrors server) */
(function (root) {
  'use strict';
  var E = root.JARVIS_ENGINE = root.JARVIS_ENGINE || {};

  var LOCAL = [
    { id: 'command.execute', name: 'Command execution', type: 'core', status: 'implemented', detail: 'Allow-listed local actions only.' },
    { id: 'memory.local', name: 'Local memory', type: 'core', status: 'implemented', detail: 'User-approved facts in this browser.' },
    { id: 'memory.server', name: 'Server memory', type: 'core', status: 'unknown', detail: 'Optional explicit-approval store; requires the secure server.' },
    { id: 'voice.stt', name: 'Speech to text', type: 'voice', status: (root.SpeechRecognition || root.webkitSpeechRecognition) ? 'browser-supported' : 'unavailable', detail: 'Browser SpeechRecognition API.' },
    { id: 'voice.tts', name: 'Text to speech', type: 'voice', status: 'speechSynthesis' in root ? 'browser-supported' : 'unavailable', detail: 'Browser speechSynthesis API.' },
    { id: 'research.web', name: 'Live web research', type: 'research', status: 'pending', detail: 'No search provider configured.' },
    { id: 'files.manage', name: 'Local file list', type: 'files', status: 'implemented', detail: 'Browser-only metadata and previews.' },
    { id: 'automation', name: 'Automation', type: 'automation', status: 'pending', detail: 'No automation runtime.' },
    { id: 'integrations', name: 'App integrations', type: 'integrations', status: 'pending', detail: 'None connected.' }
  ];

  var remote = null;

  function list() {
    var base = remote ? remote.slice() : [];
    var ids = {};
    base.forEach(function (t) { ids[t.id] = true; });
    LOCAL.forEach(function (t) { if (!ids[t.id]) base.push(t); });
    return base;
  }

  function refresh() {
    if (!E.api || !E.api.available()) return Promise.resolve(list());
    return E.api.request('/api/tools').then(function (r) {
      remote = (r.tools || []).map(function (t) {
        return { id: t.id, name: t.name, type: t.type, status: t.status, detail: t.detail };
      });
      return list();
    }, function () { return list(); });
  }

  E.tools = { list: list, refresh: refresh };
})(typeof window !== 'undefined' ? window : globalThis);
