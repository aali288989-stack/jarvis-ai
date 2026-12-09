'use strict';

const { splitKeys } = require('../lib/env');
const { NoProviderError, ProviderError } = require('../lib/errors');
const { maskKey } = require('../lib/logger');

const ADAPTERS = {
  gemini: require('./adapters/gemini'),
  openrouter: require('./adapters/openrouter'),
  grok: require('./adapters/grok'),
  openai: require('./adapters/openai')
};

const DEFAULT_PRIORITY = ['gemini', 'openrouter', 'grok', 'openai'];
const HEALTH_TTL_MS = 10 * 60 * 1000;

function createProviderManager(opts = {}) {
  const env = opts.env || {};
  const logger = opts.logger || { info() {}, warn() {}, error() {}, records: () => [] };
  const http = opts.http || require('./http').createHttp({ timeoutMs: parseInt(env.AI_TIMEOUT_MS, 10) || 30000 });
  const retries = Math.max(0, parseInt(env.AI_RETRIES, 10) || 1);
  const retryBase = Math.max(0, parseInt(env.AI_RETRY_BASE_MS, 10) || 250);
  const sleep = opts.sleep || (ms => new Promise(r => setTimeout(r, ms)));

  const priority = String(env.AI_PROVIDER_PRIORITY || DEFAULT_PRIORITY.join(','))
    .split(/[,;\s]+/).map(s => s.trim().toLowerCase()).filter(id => ADAPTERS[id]);
  const ordered = priority.length ? Array.from(new Set(priority)) : DEFAULT_PRIORITY.slice();

  const providers = {};
  for (const id of Object.keys(ADAPTERS)) {
    const adapter = ADAPTERS[id];
    const upper = id.toUpperCase();
    let keys = splitKeys(env[upper + '_API_KEYS']);
    if (!keys.length) keys = splitKeys(env[upper + '_API_KEY']);
    const model = String(env[upper + '_MODEL'] || adapter.defaultModel || '').trim();
    const baseUrl = String(env[upper + '_BASE_URL'] || adapter.defaultBase || '').trim().replace(/\/+$/, '');
    providers[id] = {
      id,
      label: adapter.label,
      adapter,
      keys,
      model,
      baseUrl,
      configured: keys.length > 0,
      state: keys.length ? 'unknown' : 'unconfigured',
      lastError: null,
      lastCheck: null,
      verifiedAt: null,
      keyStates: keys.map(() => ({ status: 'unknown', lastError: null, checkedAt: null }))
    };
  }

  function publicProvider(p) {
    return {
      id: p.id,
      label: p.label,
      configured: p.configured,
      keyCount: p.keys.length,
      keyMasks: p.keys.map(maskKey),
      model: p.model,
      baseUrl: p.baseUrl || null,
      state: p.state,
      lastError: p.lastError,
      lastCheck: p.lastCheck,
      verifiedAt: p.verifiedAt
    };
  }

  function listProviders() {
    const order = ordered.concat(Object.keys(providers).filter(id => !ordered.includes(id)));
    return order.map(id => publicProvider(providers[id])).filter(Boolean);
  }

  function status() {
    const list = listProviders();
    const now = Date.now();
    const healthy = list.filter(p => p.verifiedAt && now - p.verifiedAt < HEALTH_TTL_MS);
    const configured = list.filter(p => p.configured);
    const failed = list.filter(p => p.configured && p.state === 'unhealthy');
    let connection = 'disconnected';
    if (healthy.length) connection = 'connected';
    else if (configured.length && failed.length === configured.length) connection = 'failed';
    const primary = healthy[0] || configured.find(p => p.state === 'healthy') || configured[0] || null;
    return {
      connection,
      verified: healthy.length > 0,
      provider: primary ? primary.id : null,
      providerLabel: primary ? primary.label : null,
      configuredCount: configured.length,
      healthyCount: healthy.length,
      totalKeys: configured.reduce((n, p) => n + p.keyCount, 0),
      providers: list,
      checkedAt: now
    };
  }

  function markKey(p, i, state, err) {
    if (!p.keyStates[i]) p.keyStates[i] = {};
    p.keyStates[i].status = state;
    p.keyStates[i].lastError = err ? String(err.message || err).slice(0, 300) : null;
    p.keyStates[i].checkedAt = Date.now();
  }

  function markProvider(p, state, err, verified) {
    p.state = state;
    p.lastError = err ? String(err.message || err).slice(0, 300) : null;
    p.lastCheck = Date.now();
    if (verified) p.verifiedAt = Date.now();
    else if (state === 'unhealthy') p.verifiedAt = null;
  }

  function keyUsable(p, i) {
    const ks = p.keyStates[i];
    if (!ks || ks.status !== 'invalid') return true;
    const cooldown = Math.max(0, parseInt(env.AI_INVALID_KEY_COOLDOWN_MS, 10));
    const wait = Number.isFinite(cooldown) ? cooldown : 300000;
    return !ks.checkedAt || Date.now() - ks.checkedAt >= wait;
  }

  async function attempt({ provider, key, keyIndex, messages, system, temperature, maxTokens, timeout }) {
    const req = provider.adapter.buildRequest({
      messages, system, model: provider.model, apiKey: key,
      baseUrl: provider.baseUrl, temperature, maxTokens
    });
    const json = await http.requestJson({
      url: req.url, method: req.method, headers: req.headers, body: req.body,
      provider: provider.id, timeout
    });
    return provider.adapter.parseResponse(json);
  }

  async function complete(payload = {}) {
    const messages = Array.isArray(payload.messages) ? payload.messages : [];
    if (!messages.length) throw new NoProviderError('No messages to send.', []);
    const attempts = [];
    const order = ordered.concat(Object.keys(providers).filter(id => !ordered.includes(id)));
    for (const id of order) {
      const p = providers[id];
      if (!p || !p.configured) continue;
      let providerDead = false;
      for (let ki = 0; ki < p.keys.length && !providerDead; ki++) {
        if (!keyUsable(p, ki)) continue;
        let lastErr = null;
        for (let tries = 0; tries <= retries; tries++) {
          try {
            const out = await attempt({
              provider: p, key: p.keys[ki], keyIndex: ki,
              messages, system: payload.system, temperature: payload.temperature,
              maxTokens: payload.maxTokens, timeout: payload.timeout
            });
            markKey(p, ki, 'healthy');
            markProvider(p, 'healthy', null, true);
            logger.info('provider.success', { provider: id, keyIndex: ki, model: p.model });
            return {
              text: out.text,
              provider: id,
              providerLabel: p.label,
              model: out.model || p.model,
              keyIndex: ki,
              usage: out.usage || null,
              attempts
            };
          } catch (err) {
            lastErr = err instanceof ProviderError
              ? err
              : new ProviderError(err && err.code ? err.code : 'unknown', String((err && err.message) || err), {
                provider: id,
                status: (err && err.status) || 0,
                retryable: !!(err && err.retryable)
              });
            attempts.push({ provider: id, keyIndex: ki, code: lastErr.code, status: lastErr.status || 0, message: lastErr.message });
            logger.warn('provider.failed', { provider: id, keyIndex: ki, code: lastErr.code, status: lastErr.status || 0 });
            const state = lastErr.code === 'auth' ? 'invalid' : lastErr.code === 'quota' ? 'quota' : 'unhealthy';
            markKey(p, ki, state, lastErr);
            if (lastErr.code === 'quota' || lastErr.code === 'auth' || lastErr.code === 'invalid_request') break;
            if (lastErr.retryable && tries < retries) { await sleep(retryBase * Math.pow(2, tries)); continue; }
            break;
          }
        }
        if (lastErr && lastErr.code === 'invalid_request') { providerDead = true; }
      }
      const anyHealthyKey = p.keyStates.some(k => k.status === 'healthy');
      if (!anyHealthyKey) {
        const last = attempts.filter(a => a.provider === id).pop();
        markProvider(p, 'unhealthy', last ? { message: last.message } : { message: 'All keys failed.' }, false);
      }
    }
    const detail = attempts.length
      ? attempts.map(a => a.provider + ': ' + a.code + (a.status ? ' (' + a.status + ')' : '')).join('; ')
      : 'No provider is configured.';
    throw new NoProviderError('All AI providers failed or are not configured. ' + detail, attempts);
  }

  async function test(providerId) {
    const ids = providerId ? [providerId] : ordered.concat(Object.keys(providers).filter(id => !ordered.includes(id)));
    const results = [];
    for (const id of ids) {
      const p = providers[id];
      if (!p) { results.push({ id, configured: false, ok: false, error: 'Unknown provider.' }); continue; }
      if (!p.configured) { results.push({ id, label: p.label, configured: false, ok: false, error: 'No API key configured on the server.' }); continue; }
      let ok = false, lastError = null, usedKey = -1;
      for (let ki = 0; ki < p.keys.length && !ok; ki++) {
        try {
          const out = await attempt({
            provider: p, key: p.keys[ki], keyIndex: ki,
            messages: [{ role: 'user', text: 'Reply with exactly: OK' }],
            system: 'You are a connection test. Reply with exactly: OK',
            temperature: 0, maxTokens: 8, timeout: Math.min(15000, parseInt(env.AI_TEST_TIMEOUT_MS, 10) || 15000)
          });
          ok = true; usedKey = ki; markKey(p, ki, 'healthy'); markProvider(p, 'healthy', null, true);
          results.push({ id, label: p.label, configured: true, ok: true, model: out.model || p.model, keyIndex: ki, text: out.text.slice(0, 40) });
        } catch (err) {
          lastError = err;
          markKey(p, ki, err.code === 'auth' ? 'invalid' : err.code === 'quota' ? 'quota' : 'unhealthy', err);
        }
      }
      if (!ok) {
        markProvider(p, 'unhealthy', lastError, false);
        results.push({ id, label: p.label, configured: true, ok: false, error: lastError ? lastError.message : 'No key succeeded.', code: lastError ? lastError.code : 'unknown' });
      }
    }
    return { ok: results.some(r => r.ok), results, status: status() };
  }

  return {
    complete,
    test,
    status,
    listProviders,
    _providers: providers,
    config: { priority: ordered, retries, retryBase }
  };
}

module.exports = { createProviderManager, ADAPTERS };
