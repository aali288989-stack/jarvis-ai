/* JARVIS Stage 2 — central controller: command authority + provider chat + honest status */
(function (root) {
  'use strict';
  var E = root.JARVIS_ENGINE = root.JARVIS_ENGINE || {};

  function createController(opts) {
    var o = opts || {};
    var host = o.host || {};
    var log = o.log || function () {};
    var onStatus = o.onStatus || function () {};
    var getState = o.getState || function () { return null; };
    var state = { connection: 'disconnected', verified: false, provider: null, providerLabel: null, lastError: null, checkedAt: 0, providers: [] };
    var inflight = 0;

    var executor = E.executor.createExecutor(host);

    function setStatus(next) {
      var prev = state.connection;
      state = Object.assign({}, state, next);
      if (prev !== state.connection || next.force) onStatus(state);
      return state;
    }

    function refreshStatus() {
      if (!E.api || !E.api.available()) {
        return Promise.resolve(setStatus({ connection: 'disconnected', verified: false, provider: null, providerLabel: null, lastError: 'No secure server configured.', checkedAt: Date.now() }));
      }
      return E.api.request('/api/status').then(function (r) {
        var s = r.status || {};
        return setStatus({
          connection: s.connection || 'disconnected',
          verified: !!s.verified,
          provider: s.provider || null,
          providerLabel: s.providerLabel || null,
          providers: s.providers || [],
          configuredCount: s.configuredCount || 0,
          healthyCount: s.healthyCount || 0,
          lastError: null,
          checkedAt: Date.now()
        });
      }, function (err) {
        return setStatus({ connection: 'disconnected', verified: false, provider: null, providerLabel: null, lastError: (err && err.message) || 'Status check failed.', checkedAt: Date.now() });
      });
    }

    function testProviders(provider) {
      if (!E.api || !E.api.available()) return Promise.reject({ code: 'NETWORK', message: 'No secure server configured.' });
      return E.api.request('/api/providers/test', { method: 'POST', body: provider ? { provider: provider } : {}, timeout: 60000 }).then(function (r) {
        if (r.status) {
          setStatus({
            connection: r.status.connection, verified: !!r.status.verified,
            provider: r.status.provider, providerLabel: r.status.providerLabel,
            providers: r.status.providers || [], configuredCount: r.status.configuredCount || 0,
            healthyCount: r.status.healthyCount || 0, lastError: null, checkedAt: Date.now(), force: true
          });
        }
        return r;
      });
    }

    function ask(message, payload) {
      var p = payload || {};
      var chat = (getState() && getState().chat) || [];
      var history = E.context.buildHistory(chat.slice(0, -1), 20);
      var body = Object.assign({ message: message, history: history }, E.memory.buildPayload(getState, message));
      return E.api.request('/api/chat', { method: 'POST', body: body, timeout: 45000 }).then(function (r) {
        if (r.providerStatus) {
          var s = r.providerStatus;
          setStatus({
            connection: s.connection, verified: !!s.verified, provider: s.provider,
            providerLabel: s.providerLabel,
            providers: (s.providers && s.providers.length) ? s.providers : state.providers,
            configuredCount: s.configuredCount || 0, healthyCount: s.healthyCount || 0,
            lastError: null, checkedAt: Date.now(), force: true
          });
        }
        return r.response;
      });
    }

    function handle(message) {
      var text = String(message || '').trim();
      if (!text) return Promise.resolve({ kind: 'error', error: { code: 'VALIDATION', message: 'Message cannot be empty.' } });
      var parsed = E.router.parse(text);
      var lang = E.router.detectLanguage(text);

      if (parsed.kind === 'command') {
        var res = executor.run(parsed.action);
        log('command', { action: parsed.action.name, ok: res.ok });
        if (!res.ok) return Promise.resolve({ kind: 'error', language: lang, error: { code: res.code, message: res.message } });
        return Promise.resolve({ kind: 'command', language: lang, text: res.message, action: res.action, result: res.result });
      }

      if (!E.api || !E.api.available()) {
        return Promise.resolve({ kind: 'error', language: lang, error: { code: 'NETWORK', message: 'The AI engine is not connected. Open JARVIS from its secure server to use real AI answers.' } });
      }
      inflight++;
      return ask(text).then(function (resp) {
        inflight--;
        if (resp && resp.kind === 'command') {
          var run = executor.run(resp.action);
          return { kind: 'command', language: resp.language, text: run.ok ? run.message : run.message, action: resp.action, result: run.result };
        }
        if (!resp || resp.kind !== 'answer') return { kind: 'error', language: lang, error: { code: 'BAD_RESPONSE', message: 'The engine returned an unexpected response.' } };
        return { kind: 'answer', language: resp.language || lang, text: resp.text, provider: resp.provider, providerLabel: resp.providerLabel, model: resp.model };
      }, function (err) {
        inflight--;
        log('engine.error', { code: err && err.code });
        return { kind: 'error', language: lang, error: { code: (err && err.code) || 'NETWORK', message: (err && err.message) || 'The AI engine failed.' } };
      });
    }

    return {
      handle: handle,
      refreshStatus: refreshStatus,
      testProviders: testProviders,
      status: function () { return Object.assign({}, state); },
      isBusy: function () { return inflight > 0; },
      executor: executor
    };
  }

  E.controller = { createController: createController };
})(typeof window !== 'undefined' ? window : globalThis);
