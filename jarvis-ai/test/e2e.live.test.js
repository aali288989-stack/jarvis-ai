'use strict';

/*
 * End-to-end validation over REAL sockets:
 *   - a real `node server/server.js` child process
 *   - real HTTP requests through the public /api surface
 *   - a local vendor-contract stub standing in for the vendor endpoints
 *
 * This proves the transport, timeouts, retry, fallback, key rotation, status
 * machine and error surfacing work end to end. It does NOT prove live vendor
 * behaviour: no vendor credentials exist in this environment.
 */

const http = require('http');
const path = require('path');
const { spawn } = require('child_process');
const { ok, eq, summary } = require('./harness');
const { createVendorStub } = require('./vendorStub');

const ROOT = path.join(__dirname, '..');

function request(port, pathname, opts = {}) {
  return new Promise((resolve, reject) => {
    const body = opts.body === undefined ? null : JSON.stringify(opts.body);
    const req = http.request({
      host: '127.0.0.1', port, path: pathname, method: opts.method || 'GET',
      headers: Object.assign(body ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } : {}, opts.headers || {})
    }, res => {
      let data = '';
      res.on('data', c => { data += c; });
      res.on('end', () => {
        let json = null;
        try { json = data ? JSON.parse(data) : null; } catch (e) {}
        resolve({ status: res.statusCode, headers: res.headers, body: json, raw: data });
      });
    });
    req.on('error', reject);
    req.setTimeout(opts.timeout || 20000, () => { req.destroy(new Error('client timeout')); });
    if (body) req.write(body);
    req.end();
  });
}

async function waitForHealth(port, tries = 80) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await request(port, '/api/health', { timeout: 1000 });
      if (r.status === 200) return true;
    } catch (e) {}
    await new Promise(r => setTimeout(r, 100));
  }
  return false;
}

function startServer(env) {
  const child = spawn(process.execPath, [path.join(ROOT, 'server', 'server.js')], {
    cwd: ROOT,
    env: Object.assign({}, process.env, env),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let log = '';
  child.stdout.on('data', d => { log += String(d); });
  child.stderr.on('data', d => { log += String(d); });
  return { child, log: () => log };
}

(async () => {
  const stub = createVendorStub();
  const stubPort = await stub.listen();
  const base = 'http://127.0.0.1:' + stubPort;

  const PORT = 4600 + (process.pid % 200);
  const env = {
    PORT: String(PORT),
    HOST: '127.0.0.1',
    GEMINI_API_KEY: 'live-gemini-key',
    GEMINI_MODEL: 'gemini-2.0-flash',
    GEMINI_BASE_URL: base + '/gemini',
    OPENROUTER_API_KEY: 'live-openrouter-key',
    OPENROUTER_MODEL: 'openai/gpt-4o-mini',
    OPENROUTER_BASE_URL: base + '/openrouter',
    GROK_API_KEY: 'live-grok-key',
    GROK_BASE_URL: base + '/grok',
    OPENAI_API_KEY: 'live-openai-key',
    OPENAI_BASE_URL: base + '/openai',
    AI_PROVIDER_PRIORITY: 'gemini,openrouter,grok,openai',
    AI_RETRIES: '1',
    AI_RETRY_BASE_MS: '10',
    AI_TIMEOUT_MS: '4000',
    AI_INVALID_KEY_COOLDOWN_MS: '0',
    RATE_LIMIT_MAX: '500'
  };
  const srv = startServer(env);
  const up = await waitForHealth(PORT);
  ok('real server process answers /api/health', up, srv.log());

  const ctl = async body => request(stubPort, '/__control', { method: 'POST', body });
  const lastRaw = async p => (await request(stubPort, '/__last?provider=' + p)).body;
  const last = async p => (await lastRaw(p)).last;
  const attemptsOf = async p => (await lastRaw(p)).attempts;

  try {
    console.log('\n== live HTTP: honest initial status ==');
    const s0 = await request(PORT, '/api/status');
    eq('status 200 over real HTTP', s0.status, 200);
    eq('not connected before any provider call', s0.body.status.connection, 'disconnected');
    eq('not verified before any provider call', s0.body.status.verified, false);
    eq('all four providers present', s0.body.status.providers.length, 4);
    ok('no raw key in status', !s0.raw.includes('live-gemini-key'));

    console.log('\n== live HTTP: real provider round trip ==');
    await ctl({ reset: true, modes: { gemini: 'ok' } });
    const chat1 = await request(PORT, '/api/chat', {
      method: 'POST',
      body: { message: 'Explain gravity in one line', history: [{ role: 'user', text: 'earlier question' }, { role: 'assistant', text: 'earlier answer' }] }
    });
    eq('chat 200', chat1.status, 200);
    eq('answer kind', chat1.body.response.kind, 'answer');
    ok('answer text came back through the socket', /^STUB-GEMINI\[gemini-2\.0-flash\] received Explain gravity/.test(chat1.body.response.text), chat1.body.response.text);
    eq('provider named', chat1.body.response.provider, 'gemini');
    eq('model named', chat1.body.response.model, 'gemini-2.0-flash');
    ok('usage passed through', chat1.body.response.usage && chat1.body.response.usage.totalTokenCount === 20);
    const st1 = await request(PORT, '/api/status');
    eq('status flips to connected after real success', st1.body.status.connection, 'connected');
    eq('status verified true', st1.body.status.verified, true);
    eq('verified provider is gemini', st1.body.status.provider, 'gemini');

    console.log('\n== live HTTP: request actually carried context ==');
    const seen = await last('gemini');
    ok('gemini request reached the vendor endpoint', !!seen && /generateContent/.test(seen.path));
    ok('api key travelled as a query parameter', /key=live-gemini-key/.test(seen.path));
    const contents = (seen.body.contents || []);
    eq('history + new message all sent', contents.length, 3);
    eq('assistant turn mapped to model role', contents[1].role, 'model');
    ok('system persona included', !!(seen.body.systemInstruction && /JARVIS AI/.test(seen.body.systemInstruction.parts[0].text)));

    console.log('\n== live HTTP: invalid key ==');
    await ctl({ reset: true, modes: { gemini: 'auth', openrouter: 'auth', grok: 'auth', openai: 'auth' } });
    const bad = await request(PORT, '/api/chat', { method: 'POST', body: { message: 'hello' } });
    eq('all-invalid-key chat fails with 503', bad.status, 503);
    eq('error code is NO_PROVIDER', bad.body.error.code, 'NO_PROVIDER');
    ok('no fabricated text in error response', bad.body.response === undefined);
    const stBad = await request(PORT, '/api/status');
    ok('status never connected after auth failures', stBad.body.status.connection !== 'connected' && stBad.body.status.verified === false);

    console.log('\n== live HTTP: quota fallback ==');
    await ctl({ reset: true, modes: { gemini: 'quota', openrouter: 'ok' } });
    const fb = await request(PORT, '/api/chat', { method: 'POST', body: { message: 'fallback please' } });
    eq('fallback chat 200', fb.status, 200);
    eq('fallback answered by openrouter', fb.body.response.provider, 'openrouter');
    ok('fallback text is openrouter text', /^STUB-OPENROUTER/.test(fb.body.response.text));
    ok('gemini quota attempt recorded', fb.body.response.attempts.some(a => a.provider === 'gemini' && a.code === 'quota'));
    eq('quota is not retried (one attempt)', await attemptsOf('gemini'), 1);
    const stFb = await request(PORT, '/api/status');
    eq('verified provider becomes openrouter', stFb.body.status.provider, 'openrouter');

    console.log('\n== live HTTP: retry then success ==');
    await ctl({ reset: true, modes: { gemini: 'server-once' } });
    const retried = await request(PORT, '/api/chat', { method: 'POST', body: { message: 'retry please' } });
    eq('retry chat 200', retried.status, 200);
    eq('retry answered by gemini', retried.body.response.provider, 'gemini');
    eq('two gemini attempts were made', await attemptsOf('gemini'), 2);

    console.log('\n== live HTTP: timeout ==');
    await ctl({ reset: true, modes: { gemini: 'delay', openrouter: 'auth', grok: 'auth', openai: 'auth' }, delayMs: 9000 });
    const t0 = Date.now();
    const timed = await request(PORT, '/api/chat', { method: 'POST', body: { message: 'slow one' } });
    const elapsed = Date.now() - t0;
    eq('timeout ends as NO_PROVIDER', timed.body.error.code, 'NO_PROVIDER');
    ok('timeout was actually observed', timed.body.error.message.includes('timeout'), timed.body.error.message);
    ok('aborted before the stub finished', elapsed < 15000, 'elapsed ' + elapsed);

    console.log('\n== live HTTP: empty and non-JSON responses ==');
    await ctl({ reset: true, modes: { gemini: 'empty', openrouter: 'auth', grok: 'auth', openai: 'auth' } });
    const empty = await request(PORT, '/api/chat', { method: 'POST', body: { message: 'empty' } });
    eq('empty provider response is an error', empty.body.error.code, 'NO_PROVIDER');
    ok('empty response reported as empty_response', /empty_response/.test(empty.body.error.message), empty.body.error.message);
    await ctl({ reset: true, modes: { gemini: 'notjson', openrouter: 'auth', grok: 'auth', openai: 'auth' } });
    const notJson = await request(PORT, '/api/chat', { method: 'POST', body: { message: 'html' } });
    ok('non-JSON provider body rejected', /invalid_response/.test(notJson.body.error.message), notJson.body.error.message);

    console.log('\n== live HTTP: multi-key rotation ==');
    const keyPort = PORT + 1;
    const srv2 = startServer(Object.assign({}, env, {
      PORT: String(keyPort),
      GEMINI_API_KEYS: 'bad-key,good-key',
      GEMINI_BASE_URL: base + '/gemini',
      AI_PROVIDER_PRIORITY: 'gemini'
    }));
    ok('second server process starts', await waitForHealth(keyPort));
    await ctl({ reset: true, modes: { gemini: 'keycheck' } });
    const rot = await request(keyPort, '/api/chat', { method: 'POST', body: { message: 'rotate' } });
    eq('rotation chat 200', rot.status, 200);
    eq('second key answered', rot.body.response.keyIndex, 1);
    ok('rotation text present', /^STUB-GEMINI/.test(rot.body.response.text));
    srv2.child.kill('SIGTERM');

    console.log('\n== live HTTP: provider test endpoint ==');
    await ctl({ reset: true, modes: { gemini: 'ok', openrouter: 'auth' } });
    const testAll = await request(PORT, '/api/providers/test', { method: 'POST', body: {} });
    eq('provider test 200', testAll.status, 200);
    const gem = testAll.body.tested.find(t => t.id === 'gemini');
    const or = testAll.body.tested.find(t => t.id === 'openrouter');
    eq('gemini test ok', gem.ok, true);
    eq('openrouter test fails honestly', or.ok, false);
    ok('openrouter failure has an error message', !!or.error);
    ok('no raw keys in test output', !testAll.raw.includes('live-gemini-key'));

    console.log('\n== live HTTP: unreachable provider endpoint ==');
    const deadPort = PORT + 2;
    const srv3 = startServer(Object.assign({}, env, {
      PORT: String(deadPort),
      AI_PROVIDER_PRIORITY: 'grok',
      GEMINI_API_KEY: '',
      OPENROUTER_API_KEY: '',
      OPENAI_API_KEY: '',
      GROK_BASE_URL: 'http://127.0.0.1:1'
    }));
    ok('third server process starts', await waitForHealth(deadPort));
    const dead = await request(deadPort, '/api/chat', { method: 'POST', body: { message: 'dead endpoint' } });
    eq('unreachable endpoint yields NO_PROVIDER', dead.body.error.code, 'NO_PROVIDER');
    ok('network failure reported as network', /network/.test(dead.body.error.message), dead.body.error.message);
    srv3.child.kill('SIGTERM');

    console.log('\n== live HTTP: static app is served ==');
    const page = await request(PORT, '/');
    eq('index served by the real server', page.status, 200);
    ok('index references engine scripts', /engine\/controller\.js/.test(page.raw));
    for (const f of ['/engine/api.js', '/engine/controller.js', '/script.js', '/style.css', '/assets/face.jpg']) {
      const r = await request(PORT, f);
      eq('served ' + f, r.status, 200);
    }
    const leak1 = await request(PORT, '/server/.env');
    const leak2 = await request(PORT, '/.env');
    ok('env files not served', leak1.status === 404 && leak2.status === 404);
    ok('no key string appears in the served page', !page.raw.includes('live-gemini-key'));
  } finally {
    srv.child.kill('SIGTERM');
    await stub.close();
  }

  summary('E2E RESULT');
})().catch(err => { console.error('HARNESS ERROR', err); process.exit(1); });
