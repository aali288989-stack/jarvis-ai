'use strict';

const http = require('http');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { ok, eq, summary } = require('./harness');
const { createServer } = require('../server/server');
const { createProviderManager } = require('../server/ai/providerManager');
const { createMemoryManager } = require('../server/engine/memoryManager');
const { createLogger } = require('../server/lib/logger');

function jsonResponse(text) {
  return { candidates: [{ content: { parts: [{ text }] } }], usageMetadata: { totalTokenCount: 5 }, modelVersion: 'gemini-mock' };
}

function fakeHttp() {
  return { requestJson: async req => (req.url.includes('generativelanguage') ? jsonResponse('Mock Gemini answer.') : { choices: [{ message: { content: 'Mock OpenRouter answer.' } }] }) };
}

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
    if (body) req.write(body);
    req.end();
  });
}

function listen(built) {
  return new Promise(resolve => built.server.listen(0, '127.0.0.1', () => resolve(built.server.address().port)));
}

(async () => {
  const env = {
    GEMINI_API_KEY: 'AIzaSECRETKEYFORTESTS0000000000',
    GEMINI_MODEL: 'gemini-test',
    AI_RETRIES: '0',
    RATE_LIMIT_MAX: '100'
  };
  const memFile = path.join(os.tmpdir(), 'jarvis-srv-mem-' + process.pid + '.json');
  const providerManager = createProviderManager({ env, http: fakeHttp(), logger: createLogger({ sink: () => {} }), sleep: async () => {} });
  const built = createServer({
    env,
    logger: createLogger({ sink: () => {} }),
    providerManager,
    memoryManager: createMemoryManager({ file: memFile })
  });
  const port = await listen(built);

  console.log('== static + health ==');
  const health = await request(port, '/api/health');
  eq('health returns 200', health.status, 200);
  eq('health service name', health.body.service, 'jarvis-core');
  const index = await request(port, '/');
  eq('index is served', index.status, 200);
  ok('index is html', /<title>JARVIS/.test(index.raw));
  ok('security headers present', /nosniff/.test(index.headers['x-content-type-options'] || ''));
  ok('CSP present', /default-src 'self'/.test(index.headers['content-security-policy'] || ''));
  const css = await request(port, '/style.css');
  eq('css is served', css.status, 200);
  const engineJs = await request(port, '/engine/api.js');
  eq('engine module is served', engineJs.status, 200);
  const blockedServer = await request(port, '/server/server.js');
  eq('server source is not served', blockedServer.status, 404);
  const traversal = await request(port, '/..%2f..%2fpackage.json');
  ok('path traversal blocked', traversal.status === 404 || traversal.status === 400);
  const dotfile = await request(port, '/.env');
  eq('dotfiles blocked', dotfile.status, 404);

  console.log('\n== status honesty ==');
  const status0 = await request(port, '/api/status');
  eq('status endpoint 200', status0.status, 200);
  eq('status is disconnected before any test', status0.body.status.connection, 'disconnected');
  eq('status not verified before any test', status0.body.status.verified, false);
  const providers = await request(port, '/api/providers');
  ok('provider list hides raw key', !providers.raw.includes('AIzaSECRETKEYFORTESTS'));
  ok('provider list shows masked key', providers.raw.includes('AIza…0000'));
  eq('provider configured flag', providers.body.providers.find(p => p.id === 'gemini').configured, true);
  eq('provider starts unverified', providers.body.providers.find(p => p.id === 'gemini').state, 'unknown');

  console.log('\n== chat: validation and commands ==');
  const empty = await request(port, '/api/chat', { method: 'POST', body: { message: '   ' } });
  eq('empty message rejected with 400', empty.status, 400);
  eq('empty message error code', empty.body.error.code, 'VALIDATION');
  const badJson = await new Promise(resolve => {
    const req = http.request({ host: '127.0.0.1', port, path: '/api/chat', method: 'POST', headers: { 'content-type': 'application/json' } }, res => {
      let d = ''; res.on('data', c => { d += c; }); res.on('end', () => resolve({ status: res.statusCode, body: d }));
    });
    req.end('{not json');
  });
  eq('invalid JSON rejected with 400', badJson.status, 400);
  const tooLong = await request(port, '/api/chat', { method: 'POST', body: { message: 'x'.repeat(5000) } });
  eq('over-length message rejected with 400', tooLong.status, 400);
  eq('over-length message is not silently truncated', tooLong.body.error.code, 'VALIDATION');
  const memTooLong = await request(port, '/api/memory', { method: 'POST', body: { text: 'y'.repeat(501), approved: true } });
  eq('over-length memory rejected with 400', memTooLong.status, 400);
  const cmd = await request(port, '/api/chat', { method: 'POST', body: { message: 'add task: Ship stage 2' } });
  eq('command chat returns 200', cmd.status, 200);
  eq('command is parsed server-side', cmd.body.response.kind, 'command');
  eq('command action validated', cmd.body.response.action.name, 'task.add');
  eq('command does not fabricate an answer', cmd.body.response.text === undefined || cmd.body.response.text === null, true);

  console.log('\n== chat: real provider answer ==');
  const ans = await request(port, '/api/chat', { method: 'POST', body: { message: 'Explain gravity briefly', history: [{ role: 'user', text: 'hi' }], memory: ['Prefers concise replies'] } });
  eq('answer returns 200', ans.status, 200);
  eq('answer kind', ans.body.response.kind, 'answer');
  eq('answer text comes from provider', ans.body.response.text, 'Mock Gemini answer.');
  eq('answer names provider', ans.body.response.provider, 'gemini');
  ok('no raw key in chat response', !ans.raw.includes('AIzaSECRETKEYFORTESTS'));
  const statusAfter = await request(port, '/api/status');
  eq('status connected after real provider success', statusAfter.body.status.connection, 'connected');
  eq('status verified after real provider success', statusAfter.body.status.verified, true);

  console.log('\n== provider test endpoint ==');
  const testAll = await request(port, '/api/providers/test', { method: 'POST', body: {} });
  eq('provider test returns 200', testAll.status, 200);
  eq('provider test ok', testAll.body.tested[0].ok, true);
  eq('provider test names model', testAll.body.tested[0].model, 'gemini-mock');

  console.log('\n== tools + memory API ==');
  const tools = await request(port, '/api/tools');
  eq('tools endpoint 200', tools.status, 200);
  ok('tools list marks live research pending', tools.body.tools.find(t => t.id === 'research.web').status === 'pending');
  const memNoApprove = await request(port, '/api/memory', { method: 'POST', body: { text: 'secret preference' } });
  eq('memory without approval rejected', memNoApprove.status, 400);
  const memAdd = await request(port, '/api/memory', { method: 'POST', body: { text: 'Prefers Hindi replies', approved: true } });
  eq('memory with approval stored', memAdd.status, 200);
  ok('memory returns id', !!memAdd.body.entry.id);
  const memList = await request(port, '/api/memory');
  eq('memory list length', memList.body.memory.length, 1);
  const memDel = await request(port, '/api/memory/' + memAdd.body.entry.id, { method: 'DELETE' });
  eq('memory delete works', memDel.status, 200);
  const memDelAgain = await request(port, '/api/memory/' + memAdd.body.entry.id, { method: 'DELETE' });
  eq('memory delete unknown is 404', memDelAgain.status, 404);
  const notFound = await request(port, '/api/nope');
  eq('unknown api route 404', notFound.status, 404);

  built.server.close();

  console.log('\n== auth + rate limit ==');
  const secureEnv = Object.assign({}, env, { JARVIS_API_TOKEN: 'test-token-123', RATE_LIMIT_MAX: '2' });
  const secure = createServer({
    env: secureEnv,
    logger: createLogger({ sink: () => {} }),
    providerManager: createProviderManager({ env: secureEnv, http: fakeHttp(), logger: createLogger({ sink: () => {} }) }),
    memoryManager: createMemoryManager({ file: memFile })
  });
  const sport = await listen(secure);
  const noToken = await request(sport, '/api/status');
  eq('token required rejects missing token', noToken.status, 401);
  eq('missing token error code', noToken.body.error.code, 'UNAUTHORIZED');
  const wrongToken = await request(sport, '/api/status', { headers: { authorization: 'Bearer wrong' } });
  eq('wrong token rejected', wrongToken.status, 401);
  const rightToken = await request(sport, '/api/status', { headers: { authorization: 'Bearer test-token-123' } });
  eq('correct token accepted', rightToken.status, 200);
  const healthOpen = await request(sport, '/api/health');
  eq('health stays public with token set', healthOpen.status, 200);
  await request(sport, '/api/status', { headers: { authorization: 'Bearer test-token-123' } });
  const limited = await request(sport, '/api/status', { headers: { authorization: 'Bearer test-token-123' } });
  eq('rate limit returns 429', limited.status, 429);
  eq('rate limit error code', limited.body.error.code, 'RATE_LIMIT');
  secure.server.close();

  try { fs.unlinkSync(memFile); } catch (e) {}
  summary('SERVER RESULT');
})().catch(err => { console.error('HARNESS ERROR', err); process.exit(1); });
