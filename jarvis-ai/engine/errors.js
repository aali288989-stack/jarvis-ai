/* JARVIS Stage 2 — client error normalisation */
(function (root) {
  'use strict';
  function normalize(err) {
    if (!err) return { code: 'UNKNOWN', message: 'Unknown engine error.' };
    if (typeof err === 'string') return { code: 'ERROR', message: err };
    return {
      code: err.code || 'ERROR',
      message: err.message || 'Request failed.',
      status: err.status || 0,
      details: err.details || null
    };
  }
  function userMessage(err) {
    const e = normalize(err);
    if (e.code === 'NO_PROVIDER') return 'No AI provider is available. Configure a provider key on the server and run a connection test.';
    if (e.code === 'RATE_LIMIT') return 'Too many requests. Wait a moment and try again.';
    if (e.code === 'NETWORK') return 'Cannot reach the JARVIS secure server. Start it with `node server/server.js` and open the app from it.';
    if (e.code === 'UNAUTHORIZED') return 'The server rejected the API token. Check the server configuration.';
    return e.message || 'Request failed.';
  }
  root.JARVIS_ENGINE = root.JARVIS_ENGINE || {};
  root.JARVIS_ENGINE.errors = { normalize, userMessage };
})(typeof window !== 'undefined' ? window : globalThis);
