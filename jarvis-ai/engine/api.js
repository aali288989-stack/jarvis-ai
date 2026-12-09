/* JARVIS Stage 2 — secure backend client (no keys in the browser) */
(function (root) {
  'use strict';
  var E = root.JARVIS_ENGINE = root.JARVIS_ENGINE || {};

  function base() {
    if (root.JARVIS_API_BASE) return String(root.JARVIS_API_BASE).replace(/\/$/, '');
    try {
      if (location.protocol === 'http:' || location.protocol === 'https:') return location.origin;
    } catch (e) {}
    return '';
  }

  function available() { return !!base(); }

  function request(path, opts) {
    opts = opts || {};
    var b = base();
    if (!b) return Promise.reject({ code: 'NETWORK', message: 'Open JARVIS from its secure server, not the file system.' });
    if (typeof root.fetch !== 'function') return Promise.reject({ code: 'NETWORK', message: 'This browser cannot reach the JARVIS server (fetch unavailable).' });
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, opts.timeout || 30000) : null;
    var headers = { 'content-type': 'application/json' };
    if (root.JARVIS_API_TOKEN) headers.authorization = 'Bearer ' + root.JARVIS_API_TOKEN;
    return root.fetch(b + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: ctrl ? ctrl.signal : undefined,
      credentials: 'same-origin'
    }).then(function (res) {
      if (timer) clearTimeout(timer);
      return res.text().then(function (text) {
        var json = null;
        try { json = text ? JSON.parse(text) : null; } catch (e) {}
        if (!res.ok) {
          var err = (json && json.error) || {};
          return Promise.reject({ code: err.code || 'HTTP_' + res.status, message: err.message || 'Server request failed.', status: res.status, details: err.details });
        }
        if (!json) return Promise.reject({ code: 'BAD_RESPONSE', message: 'Server returned an invalid response.' });
        return json;
      });
    }, function (err) {
      if (timer) clearTimeout(timer);
      var aborted = err && (err.name === 'AbortError' || /abort/i.test(String(err.message)));
      return Promise.reject({ code: aborted ? 'TIMEOUT' : 'NETWORK', message: aborted ? 'The server took too long to respond.' : 'Network request failed.' });
    });
  }

  E.api = { request: request, available: available, base: base };
})(typeof window !== 'undefined' ? window : globalThis);
