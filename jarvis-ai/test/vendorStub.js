'use strict';

/*
 * Local vendor-contract stub for end-to-end validation.
 * It speaks the same HTTP/JSON shapes as the real vendors so the real server,
 * its real HTTP client, timeouts and parsing are exercised over real sockets.
 * It is NOT a vendor and is never presented as a live provider result.
 */

const http = require('http');

function createVendorStub() {
  const state = {
    modes: { gemini: 'ok', openrouter: 'ok', grok: 'ok', openai: 'ok' },
    attempts: {},
    last: {},
    delayMs: 0
  };

  function body(req) {
    return new Promise(resolve => {
      let raw = '';
      req.on('data', c => { raw += c; });
      req.on('end', () => {
        try { resolve(raw ? JSON.parse(raw) : {}); } catch (e) { resolve({ __invalid: raw }); }
      });
    });
  }

  function geminiReply(text, model) {
    return {
      candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }],
      usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 8, totalTokenCount: 20 },
      modelVersion: model
    };
  }

  function openAiReply(text, model) {
    return {
      id: 'chatcmpl-stub',
      model,
      choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 12, completion_tokens: 8, total_tokens: 20 }
    };
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://stub');
    const send = (code, obj) => {
      const data = JSON.stringify(obj);
      res.writeHead(code, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) });
      res.end(data);
    };

    if (url.pathname === '/__control' && req.method === 'POST') {
      const b = await body(req);
      if (b.reset) { state.modes = { gemini: 'ok', openrouter: 'ok', grok: 'ok', openai: 'ok' }; state.attempts = {}; state.last = {}; }
      if (b.provider) state.modes[b.provider] = b.mode || 'ok';
      if (b.modes) Object.assign(state.modes, b.modes);
      if (b.delayMs !== undefined) state.delayMs = b.delayMs;
      if (b.resetAttempts) state.attempts = {};
      return send(200, { ok: true, state: { modes: state.modes, delayMs: state.delayMs } });
    }
    if (url.pathname === '/__state') return send(200, state);
    if (url.pathname === '/__last') {
      const p = url.searchParams.get('provider');
      return send(200, { last: state.last[p] || null, attempts: state.attempts[p] || 0 });
    }

    const isGemini = url.pathname.includes(':generateContent');
    const provider = url.pathname.split('/').filter(Boolean)[0] || 'openai';
    const mode = state.modes[provider] || 'ok';
    const payload = await body(req);
    state.last[provider] = { path: url.pathname + (url.search || ''), headers: { authorization: req.headers.authorization ? 'present' : 'absent' }, body: payload };
    state.attempts[provider] = (state.attempts[provider] || 0) + 1;
    const n = state.attempts[provider];

    if (mode === 'delay') await new Promise(r => setTimeout(r, state.delayMs || 1500));

    if (mode === 'auth') return send(401, { error: { message: 'API key not valid. Please pass a valid API key.', status: 'UNAUTHENTICATED' } });
    if (mode === 'quota') return send(429, { error: { message: 'Quota exceeded for quota metric generate_content_free_tier_requests.', status: 'RESOURCE_EXHAUSTED' } });
    if (mode === 'server') return send(503, { error: { message: 'The model is overloaded. Please try again later.', status: 'UNAVAILABLE' } });
    if (mode === 'server-once') { if (n === 1) return send(503, { error: { message: 'temporary overload' } }); }
    if (mode === 'empty') return send(200, isGemini ? { candidates: [] } : { choices: [] });
    if (mode === 'notjson') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<html>gateway page</html>'); }
    if (mode === 'keycheck') {
      const key = isGemini ? url.searchParams.get('key') : String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      if (key === 'bad-key') return send(401, { error: { message: 'Invalid API key' } });
    }

    const model = payload.model || (isGemini ? decodeURIComponent(url.pathname.split('/models/')[1] || 'gemini-stub').replace(':generateContent', '') : 'stub-model');
    if (isGemini) {
      const userText = (payload.contents || []).filter(c => c.role === 'user').pop();
      const text = 'STUB-GEMINI[' + model + '] received ' + ((userText && userText.parts && userText.parts[0].text) || '').slice(0, 60);
      return send(200, geminiReply(text, model));
    }
    const msgs = payload.messages || [];
    const lastUser = msgs.filter(m => m.role === 'user').pop();
    const text = 'STUB-' + provider.toUpperCase() + '[' + model + '] received ' + ((lastUser && lastUser.content) || '').slice(0, 60);
    return send(200, openAiReply(text, model));
  });

  return {
    server,
    state,
    listen() { return new Promise(r => server.listen(0, '127.0.0.1', () => r(server.address().port))); },
    close() { return new Promise(r => server.close(r)); }
  };
}

module.exports = { createVendorStub };
