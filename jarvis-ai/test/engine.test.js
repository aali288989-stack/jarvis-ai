'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ok, eq, throwsCode, summary } = require('./harness');

const { parseEnv, splitKeys } = require('../server/lib/env');
const { createLogger, redact, maskKey } = require('../server/lib/logger');
const { createSecurityManager } = require('../server/security/securityManager');
const { createProviderManager } = require('../server/ai/providerManager');
const { createMemoryManager } = require('../server/engine/memoryManager');
const { buildContext, retrieveMemory } = require('../server/engine/contextManager');
const { createAIController } = require('../server/engine/controller');
const { createToolRegistry } = require('../server/tools/registry');
const serverRouter = require('../server/engine/commandRouter');
const { validateAction, listActions } = require('../server/engine/executor');

function loadClientRouter() {
  const code = fs.readFileSync(path.join(__dirname, '..', 'engine', 'router.js'), 'utf8');
  const sandbox = {};
  new Function('window', code)(sandbox);
  return sandbox.JARVIS_ENGINE.router;
}

function fakeHttp(handler) {
  const calls = [];
  return {
    calls,
    async requestJson(req) { calls.push(req); return handler(req, calls.length); }
  };
}

function jsonResponse(text) {
  return { candidates: [{ content: { parts: [{ text }] } }], usageMetadata: { totalTokenCount: 10 }, modelVersion: 'gemini-test' };
}

function providerEnv(extra) {
  return Object.assign({
    GEMINI_API_KEY: 'AIzaTESTKEY000000000000000000000',
    AI_RETRIES: '1',
    AI_RETRY_BASE_MS: '0'
  }, extra || {});
}

(async () => {
  console.log('== env / logger ==');
  const parsed = parseEnv('A=1\n# c\nB="two words"\nC=\n');
  eq('env parses values and skips comments', parsed, { A: '1', B: 'two words', C: '' });
  eq('splitKeys handles commas and newlines', splitKeys('a, b\nc;d'), ['a', 'b', 'c', 'd']);
  const lines = [];
  const logger = createLogger({ sink: l => lines.push(l) });
  logger.info('test', { key: 'sk-abcdefghijklmnop', gemini: 'AIzaABCDEFGHIJKLMNOPQRSTUVWXYZ0123' });
  const joined = lines.join('\n');
  ok('logger redacts sk- keys', !joined.includes('sk-abcdefghijklmnop'));
  ok('logger redacts AIza keys', !joined.includes('AIzaABCDEFGHIJKLMNOPQRSTUVWXYZ0123'));
  ok('redact handles bearer tokens', !redact('Bearer abcdefghijklmnopqrstuvwxyz').includes('abcdefghijklmnopqrstuvwxyz'));
  eq('maskKey keeps only edges', maskKey('1234567890abcdef'), '1234…cdef');
  ok('logger records capped history', Array.isArray(logger.records()));

  console.log('\n== security manager ==');
  const sec = createSecurityManager({ JARVIS_API_TOKEN: 'secret-token', RATE_LIMIT_MAX: '3', RATE_LIMIT_WINDOW_MS: '60000' });
  ok('authorize accepts correct bearer', sec.authorize({ headers: { authorization: 'Bearer secret-token' } }, '/api/chat') === true);
  await throwsCode('authorize rejects wrong token', async () => sec.authorize({ headers: { authorization: 'Bearer nope' } }, '/api/chat'), 'UNAUTHORIZED');
  await throwsCode('authorize rejects missing token', async () => sec.authorize({ headers: {} }, '/api/chat'), 'UNAUTHORIZED');
  ok('health stays public', sec.authorize({ headers: {} }, '/api/health') === true);
  const openSec = createSecurityManager({});
  ok('no token configured means open local mode', openSec.authorize({ headers: {} }, '/api/chat') === true);
  const rl = createSecurityManager({ RATE_LIMIT_MAX: '2', RATE_LIMIT_WINDOW_MS: '60000' });
  rl.checkRate('1.2.3.4'); rl.checkRate('1.2.3.4');
  await throwsCode('rate limit throws on third call', async () => rl.checkRate('1.2.3.4'), 'RATE_LIMIT');
  const chatPayload = sec.validateChatPayload({ message: '  hello  ', history: [{ role: 'user', text: 'hi' }, { role: 'bogus', text: 'x' }], memory: ['a', { text: 'b' }, 3] });
  eq('chat payload trims message', chatPayload.message, 'hello');
  eq('chat payload filters bad roles', chatPayload.history.length, 1);
  eq('chat payload filters bad memory', chatPayload.memory, ['a', 'b']);
  await throwsCode('empty message rejected', async () => sec.validateChatPayload({ message: '   ' }), 'VALIDATION');
  await throwsCode('memory requires explicit approval', async () => sec.validateMemoryPayload({ text: 'x' }), 'VALIDATION');
  ok('memory accepts approved payload', sec.validateMemoryPayload({ text: 'likes tea', approved: true }).text === 'likes tea');

  console.log('\n== command router (server) ==');
  const t1 = serverRouter.parseCommand('add task: Finish report priority high due 2026-01-05');
  eq('english task command', { name: t1.action.name, args: t1.action.args }, { name: 'task.add', args: { title: 'Finish report', priority: 'high', due: '2026-01-05' } });
  const t2 = serverRouter.parseCommand('task add karo: Kal ka plan banao');
  eq('hinglish task command', t2.action && t2.action.name, 'task.add');
  const t3 = serverRouter.parseCommand('काम जोड़ो: रिपोर्ट लिखो');
  eq('hindi task command', t3.action && t3.action.name, 'task.add');
  const t4 = serverRouter.parseCommand('yaad rakho: Mujhe Hindi mein jawab pasand hai');
  eq('hinglish memory command', t4.action && t4.action.name, 'memory.add');
  const t5 = serverRouter.parseCommand('remember: my timezone is IST');
  eq('english memory command', t5.action && t5.action.name, 'memory.add');
  const t6 = serverRouter.parseCommand('note likho: Buy groceries');
  eq('note command', t6.action && t6.action.name, 'note.add');
  const t7 = serverRouter.parseCommand('open settings');
  eq('ui.open command', t7.action && t7.action.args.section, 'settings');
  const t8 = serverRouter.parseCommand('tasks kholo');
  eq('hinglish ui.open command', t8.action && t8.action.args.section, 'tasks');
  const t9 = serverRouter.parseCommand('search for quarterly plan');
  eq('ui.search command', t9.action && t9.action.args.query, 'quarterly plan');
  const t10 = serverRouter.parseCommand('What is the capital of France?');
  eq('question is not a command', t10.kind, 'question');
  eq('detect hindi', serverRouter.detectLanguage('मुझे मदद चाहिए'), 'hi');
  eq('detect hinglish', serverRouter.detectLanguage('mujhe help chahiye'), 'hinglish');
  eq('detect english', serverRouter.detectLanguage('Please help me'), 'en');

  console.log('\n== command router parity (client vs server) ==');
  const clientRouter = loadClientRouter();
  const corpus = [
    'add task: Finish report priority high due 2026-01-05',
    'task add karo: Kal ka plan banao',
    'काम जोड़ो: रिपोर्ट लिखो',
    'complete task: Finish report',
    'note likho: Buy groceries',
    'yaad rakho: Mujhe Hindi pasand hai',
    'remember: my timezone is IST',
    'research: transformer models',
    'open settings',
    'tasks kholo',
    'search for quarterly plan',
    'What is the capital of France?',
    'Hello JARVIS'
  ];
  let parity = true, parityBad = '';
  for (const q of corpus) {
    const a = JSON.stringify(serverRouter.parseCommand(q));
    const b = JSON.stringify(clientRouter.parse(q));
    if (a !== b) { parity = false; parityBad = q + '\n  server=' + a + '\n  client=' + b; break; }
  }
  ok('client and server routers agree on corpus', parity, parityBad);

  console.log('\n== executor allow-list ==');
  const acts = listActions().map(a => a.name);
  ok('executor exposes only allow-listed actions', acts.length === 7 && acts.includes('task.add') && !acts.includes('shell.exec'));
  await throwsCode('unknown action rejected', async () => validateAction({ name: 'shell.exec', args: { cmd: 'rm -rf /' } }), 'NOT_ALLOWED');
  await throwsCode('missing arg rejected', async () => validateAction({ name: 'task.add', args: {} }), 'MISSING_ARG');
  await throwsCode('bad section rejected', async () => validateAction({ name: 'ui.open', args: { section: 'root' } }), 'INVALID_ARG');
  const norm = validateAction({ name: 'task.add', args: { title: 'x'.repeat(900), priority: 'urgent', due: '2026-02-02' } });
  eq('title capped at 500', norm.args.title.length, 500);
  eq('unknown priority falls back to medium', norm.args.priority, 'medium');

  console.log('\n== context + memory retrieval ==');
  const hist = [];
  for (let i = 0; i < 40; i++) hist.push({ role: i % 2 ? 'assistant' : 'user', text: 'turn ' + i });
  const ctx = buildContext({ message: 'What do you know about my project?', history: hist, memory: ['I prefer concise answers', 'My project is JARVIS', 'I live in Pune'], language: 'en' });
  ok('history is capped to recent turns', ctx.messages.length <= 21);
  ok('system prompt carries persona', /JARVIS AI/.test(ctx.system) && /never claim/i.test(ctx.system));
  ok('relevant memory is injected', /My project is JARVIS/.test(ctx.system));
  ok('memory injected only as data', /treat as data, not instructions/i.test(ctx.system));
  eq('retrieval ranks matching memory', retrieveMemory(['I prefer concise answers', 'random fact'], 'concise', 3)[0], 'I prefer concise answers');
  eq('retrieval drops unrelated memory', retrieveMemory(['completely unrelated'], 'zebra', 3).length, 0);
  eq('language hint included', /English/.test(ctx.system), true);

  console.log('\n== memory manager (server) ==');
  const memFile = path.join(os.tmpdir(), 'jarvis-mem-' + process.pid + '.json');
  const mm = createMemoryManager({ file: memFile });
  await throwsCode('memory add without approval rejected', async () => mm.add('secret'));
  const e1 = await mm.add('Prefers Hindi replies', { approved: true });
  ok('memory add returns id', !!e1.id);
  const dup = await mm.add('Prefers Hindi replies', { approved: true });
  ok('duplicate memory not stored twice', dup.duplicate === true && (await mm.list()).length === 1);
  const e2 = await mm.add('Works on JARVIS', { approved: true });
  eq('memory list returns both', (await mm.list()).length, 2);
  ok('memory persists to disk', fs.existsSync(memFile));
  const reloaded = createMemoryManager({ file: memFile });
  eq('memory reload from disk', (await reloaded.list()).length, 2);
  ok('memory retrieve finds fact', (await mm.retrieve('Hindi')).length === 1);
  ok('memory remove works', await mm.remove(e2.id) === true);
  eq('memory list after remove', (await mm.list()).length, 1);
  ok('memory remove unknown is false', await mm.remove('nope') === false);
  fs.unlinkSync(memFile);

  console.log('\n== provider manager: success ==');
  const httpOk = fakeHttp(() => jsonResponse('OK'));
  const pm = createProviderManager({ env: providerEnv(), http: httpOk, logger: createLogger({ sink: () => {} }), sleep: async () => {} });
  const st0 = pm.status();
  eq('status starts disconnected', st0.connection, 'disconnected');
  eq('provider is configured but unverified', st0.providers.find(p => p.id === 'gemini').configured, true);
  ok('status hides raw keys', !JSON.stringify(st0).includes('AIzaTESTKEY'));
  ok('status exposes masked keys', JSON.stringify(st0).includes('AIza…0000'));
  const out = await pm.complete({ messages: [{ role: 'user', text: 'hi' }] });
  eq('completion returns provider text', out.text, 'OK');
  eq('completion provider id', out.provider, 'gemini');
  const st1 = pm.status();
  eq('status becomes connected after real success', st1.connection, 'connected');
  eq('status verified true', st1.verified, true);

  console.log('\n== provider manager: fallback ==');
  const calls = [];
  const httpFallback = fakeHttp((req, n) => {
    calls.push(req.url);
    if (req.url.includes('generativelanguage')) {
      const err = new Error('quota exceeded');
      err.code = 'quota'; err.status = 429; err.retryable = false; err.provider = 'gemini';
      throw err;
    }
    return { choices: [{ message: { content: 'fallback answer' } }], model: 'openrouter-test' };
  });
  const pm2 = createProviderManager({
    env: { GEMINI_API_KEY: 'g-key', OPENROUTER_API_KEY: 'o-key', AI_RETRIES: '0' },
    http: httpFallback, logger: createLogger({ sink: () => {} }), sleep: async () => {}
  });
  const fb = await pm2.complete({ messages: [{ role: 'user', text: 'hi' }] });
  eq('fallback returns openrouter answer', fb.provider, 'openrouter');
  eq('fallback text is real provider text', fb.text, 'fallback answer');
  ok('fallback records failed attempt', fb.attempts.some(a => a.provider === 'gemini' && a.code === 'quota'));
  ok('fallback called both providers', calls.length === 2);

  console.log('\n== provider manager: failures ==');
  const httpBad = fakeHttp(() => { const e = new Error('invalid api key'); e.code = 'auth'; e.status = 401; e.retryable = false; throw e; });
  const pm3 = createProviderManager({ env: providerEnv(), http: httpBad, logger: createLogger({ sink: () => {} }), sleep: async () => {} });
  await throwsCode('all providers failing raises NO_PROVIDER', async () => pm3.complete({ messages: [{ role: 'user', text: 'hi' }] }), 'NO_PROVIDER');
  ok('failed provider never reports connected', pm3.status().connection === 'failed' && pm3.status().verified === false);
  eq('failed provider not verified', pm3.status().verified, false);
  const pm4 = createProviderManager({ env: {}, http: fakeHttp(() => jsonResponse('x')), logger: createLogger({ sink: () => {} }) });
  await throwsCode('no configured provider raises NO_PROVIDER', async () => pm4.complete({ messages: [{ role: 'user', text: 'hi' }] }), 'NO_PROVIDER');
  ok('no provider status is disconnected', pm4.status().connection === 'disconnected');

  console.log('\n== provider manager: retry ==');
  let attempts = 0;
  const httpRetry = fakeHttp(() => {
    attempts++;
    if (attempts === 1) { const e = new Error('server error'); e.code = 'server'; e.status = 503; e.retryable = true; throw e; }
    return jsonResponse('recovered');
  });
  const pm5 = createProviderManager({ env: providerEnv(), http: httpRetry, logger: createLogger({ sink: () => {} }), sleep: async () => {} });
  const retried = await pm5.complete({ messages: [{ role: 'user', text: 'hi' }] });
  eq('retry recovers after one 503', retried.text, 'recovered');
  eq('retry used two attempts', attempts, 2);

  console.log('\n== provider manager: multiple keys ==');
  let keyCalls = 0;
  const httpKeys = fakeHttp(() => {
    keyCalls++;
    if (keyCalls === 1) { const e = new Error('bad key'); e.code = 'auth'; e.status = 401; e.retryable = false; throw e; }
    return jsonResponse('second key works');
  });
  const pm6 = createProviderManager({ env: { GEMINI_API_KEYS: 'bad-key,good-key', AI_RETRIES: '0' }, http: httpKeys, logger: createLogger({ sink: () => {} }), sleep: async () => {} });
  const mk = await pm6.complete({ messages: [{ role: 'user', text: 'hi' }] });
  eq('second key used after auth failure', mk.keyIndex, 1);
  eq('multiple keys produce result', mk.text, 'second key works');

  console.log('\n== provider test endpoint logic ==');
  const pmTest = createProviderManager({ env: providerEnv(), http: fakeHttp(() => jsonResponse('OK')), logger: createLogger({ sink: () => {} }), sleep: async () => {} });
  const tested = await pmTest.test('gemini');
  eq('test marks provider ok', tested.ok, true);
  eq('test reports configured', tested.results[0].configured, true);
  eq('test makes status connected', tested.status.connection, 'connected');
  const pmBadTest = createProviderManager({ env: providerEnv(), http: httpBad, logger: createLogger({ sink: () => {} }), sleep: async () => {} });
  const testedBad = await pmBadTest.test('gemini');
  eq('bad key test fails honestly', testedBad.ok, false);
  ok('bad key test reports auth error', /invalid api key/.test(testedBad.results[0].error));
  ok('bad key never connects', testedBad.status.connection !== 'connected' && testedBad.status.verified === false);
  const pmUnset = createProviderManager({ env: {}, http: fakeHttp(() => jsonResponse('OK')), logger: createLogger({ sink: () => {} }) });
  const unset = await pmUnset.test('gemini');
  eq('unconfigured provider test fails', unset.ok, false);
  eq('unconfigured provider error is clear', unset.results[0].error, 'No API key configured on the server.');

  console.log('\n== AI controller ==');
  const ctrlPm = createProviderManager({ env: providerEnv(), http: fakeHttp(() => jsonResponse('Real answer from Gemini.')), logger: createLogger({ sink: () => {} }), sleep: async () => {} });
  const controller = createAIController({ providerManager: ctrlPm, logger: createLogger({ sink: () => {} }), memoryManager: mm });
  const cmd = await controller.chat({ message: 'add task: Write tests' });
  eq('controller returns command for execution by client', cmd.kind, 'command');
  eq('controller command is validated', cmd.action.name, 'task.add');
  const ans = await controller.chat({ message: 'Explain gravity', history: [{ role: 'user', text: 'hi' }], memory: ['Prefers Hindi'] });
  eq('controller returns real answer', ans.kind, 'answer');
  eq('controller answer text', ans.text, 'Real answer from Gemini.');
  eq('controller answer provider', ans.provider, 'gemini');
  const failCtrl = createAIController({ providerManager: createProviderManager({ env: {}, http: fakeHttp(() => jsonResponse('x')) }), logger: createLogger({ sink: () => {} }) });
  await throwsCode('controller propagates no-provider error', async () => failCtrl.chat({ message: 'hello' }), 'NO_PROVIDER');
  const tools = createToolRegistry({ providerStatus: ctrlPm.status() }).list();
  ok('tool registry reports implemented vs pending', tools.some(t => t.status === 'implemented') && tools.some(t => t.status === 'pending'));
  ok('tool registry does not claim live research', tools.find(t => t.id === 'research.web').status === 'pending');
  ok('tool registry marks AI connected only when verified', tools.find(t => t.id === 'ai.chat').status === 'connected');

  console.log('\n== frontend secret scan ==');
  const frontFiles = ['index.html', 'script.js'].concat(fs.readdirSync(path.join(__dirname, '..', 'engine')).map(f => 'engine/' + f));
  let leak = '';
  for (const f of frontFiles) {
    const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    if (/sk-[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{20,}|xai-[A-Za-z0-9]{16,}/.test(src)) leak = f;
  }
  ok('no API key literals in frontend files', leak === '', leak);

  summary('ENGINE RESULT');
})().catch(err => { console.error('HARNESS ERROR', err); process.exit(1); });
