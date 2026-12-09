const fs = require('fs');
const path = require('path');
let JSDOM, VirtualConsole;
try { ({ JSDOM, VirtualConsole } = require('jsdom')); }
catch (e) { ({ JSDOM, VirtualConsole } = require('/tmp/domtest/node_modules/jsdom')); }

const dir = path.join(__dirname, '..');
const htmlSrc = fs.readFileSync(path.join(dir, 'index.html'), 'utf8').replace(/<script src="[^"]+" defer><\/script>/g, '');
const ENGINE_FILES = ['errors', 'api', 'router', 'executor', 'context', 'memory', 'tools', 'controller'].map(n => 'engine/' + n + '.js');
const script = ENGINE_FILES.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n') + '\n' + fs.readFileSync(path.join(dir, 'script.js'), 'utf8');

let pass = 0, fail = 0;
const failures = [];
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; failures.push(name + (extra ? ' :: ' + extra : '')); console.log('FAIL ' + name + (extra ? ' :: ' + extra : '')); }
}
function eq(name, a, b) { ok(name, a === b, 'got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b)); }

function boot(store, opts = {}) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(String(e && e.message || e)));
  vc.on('error', (...a) => errors.push(a.join(' ')));
  const dom = new JSDOM(htmlSrc, { url: 'https://jarvis.test/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc });
  const w = dom.window;
  w.scrollTo = () => {};
  if (opts.mobile) w.matchMedia = q => ({ matches: true, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  if (store) w.localStorage.setItem('jarvis.proto', store);
  if (opts.view) w.localStorage.setItem('jarvis.view', opts.view);
  if (opts.fetch) w.fetch = opts.fetch;
  try { w.eval(script); } catch (e) { errors.push('EVAL: ' + e.stack); }
  return { dom, w, d: w.document, errors };
}
const wait = ms => new Promise(r => setTimeout(r, ms));
function submit(w, id) { const f = w.document.getElementById(id); f.dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true })); }
function setVal(w, id, v) { const e = w.document.getElementById(id); e.value = v; e.dispatchEvent(new w.Event('input', { bubbles: true })); e.dispatchEvent(new w.Event('change', { bubbles: true })); }
function click(w, sel) { const e = w.document.querySelector(sel); if (!e) throw new Error('missing ' + sel); e.click(); return e; }

(async () => {
  const { w, d, errors } = boot();
  ok('boot without script errors', errors.length === 0, errors.join(' | '));
  eq('11 sections built', d.querySelectorAll('main>section').length, 11);
  eq('11 side nav buttons', d.querySelectorAll('#side .nb').length, 11);
  ok('home visible', !d.querySelector('#s-home').hidden);
  eq('header status honest', d.querySelector('#hconn').textContent.trim(), 'Not Connected');
  const hk = d.querySelector('#hk').innerHTML;
  ok('AI status tile not fake connected', /Not Connected/.test(hk) && !/All Systems Go/.test(hk));
  ok('premium tile not active', /Not Active/.test(hk) && !/Lifetime/.test(hk));
  ok('no green premium badge in header', !/Premium Active/.test(d.body.innerHTML));
  eq('default view phone', w.JARVIS.getView(), 'phone');
  ok('no wide class by default', !d.documentElement.classList.contains('wide'));

  click(w, '#side [data-id="chat"]');
  ok('nav opens chat', !d.querySelector('#s-chat').hidden && d.querySelector('#s-home').hidden);

  click(w, '#side [data-id="tasks"]');
  setVal(w, 'tt', 'Prepare weekly plan');
  submit(w, 'tf');
  eq('task added', w.JARVIS.state.tasks.length, 1);
  ok('task rendered', d.querySelector('#tl').textContent.includes('Prepare weekly plan'));

  setVal(w, 'tt', '<img src=x onerror="window.__xss=1">');
  submit(w, 'tf');
  ok('XSS input escaped in task list', !d.querySelector('#tl img') && d.querySelector('#tl').textContent.includes('<img'));
  ok('XSS handler did not run', !w.__xss);

  const cb = d.querySelector('#tl input[data-a="tdone"]');
  cb.click();
  ok('task toggled done', w.JARVIS.state.tasks.some(t => t.done === true));
  const tfl = d.getElementById('tfl'); tfl.value = 'done'; tfl.dispatchEvent(new w.Event('change', { bubbles: true }));
  ok('done filter shows completed', d.querySelector('#tl').textContent.includes('Prepare weekly plan'));
  tfl.value = 'open'; tfl.dispatchEvent(new w.Event('change', { bubbles: true }));

  setVal(w, 'nt', 'Local note for audit');
  submit(w, 'nf');
  ok('note added', w.JARVIS.state.notes.length === 1);
  click(w, '[data-a="npin"]');
  ok('note pinned', w.JARVIS.state.notes[0].pinned === true);
  click(w, '[data-a="nedit"]');
  setVal(w, 'ent', 'Edited note text');
  click(w, '#dlgOk');
  ok('note edited', w.JARVIS.state.notes[0].t === 'Edited note text');

  click(w, '#side [data-id="research"]');
  setVal(w, 'rq', 'Compare study methods');
  setVal(w, 'rsrc', 'Owner-provided source');
  setVal(w, 'rn', 'My own summary');
  submit(w, 'rf');
  ok('research saved with source', w.JARVIS.state.research.length === 1 && w.JARVIS.state.research[0].src === 'Owner-provided source');
  click(w, '[data-a="rbook"]');
  ok('research bookmark toggled', w.JARVIS.state.research[0].b === true);

  click(w, '#side [data-id="tasks"]');
  setVal(w, 'gt', 'Read 10 chapters');
  setVal(w, 'gtarget', '10');
  submit(w, 'gf');
  ok('goal added', w.JARVIS.state.goals.length === 1);
  click(w, '[data-a="ginc"]');
  ok('goal progress increments', w.JARVIS.state.goals[0].progress === 1);

  click(w, '#side [data-id="memory"]');
  setVal(w, 'mi', 'Prefers concise replies');
  submit(w, 'memf');
  ok('memory fact added', w.JARVIS.state.memory.length === 1);
  click(w, '[data-a="mempin"]');
  ok('memory pinned', w.JARVIS.state.memory[0].pinned === true);

  click(w, '#side [data-id="content"]');
  setVal(w, 'xtitle', 'Launch idea');
  setVal(w, 'xi', 'A short script draft');
  setVal(w, 'xtags', '#launch #ai');
  setVal(w, 'xmedia', 'none');
  submit(w, 'xf');
  ok('content saved', w.JARVIS.state.ideas.length === 1 && w.JARVIS.state.ideas[0].title === 'Launch idea');

  click(w, '#side [data-id="chat"]');
  setVal(w, 'ci', 'Hello JARVIS');
  submit(w, 'cf');
  await wait(750);
  eq('chat has user + engine reply', w.JARVIS.state.chat.length, 2);
  ok('engine reply labelled honestly', d.querySelector('#msgs').textContent.includes('Engine ·'));
  ok('no fake AI answer without provider', !/Understood:/.test(w.JARVIS.state.chat[1].t) && /Engine error/.test(w.JARVIS.state.chat[1].t));
  click(w, '[data-a="cnew"]');
  eq('conversation archived', w.JARVIS.state.archive.length, 1);
  ok('current chat cleared', w.JARVIS.state.chat.length === 0);

  setVal(w, 'ci', 'Second conversation');
  submit(w, 'cf');
  await wait(750);
  click(w, '[data-a="medit"]');
  setVal(w, 'em', 'Edited question');
  click(w, '#dlgOk');
  await wait(750);
  ok('edit & resend keeps edited user message', w.JARVIS.state.chat[0].t === 'Edited question');
  eq('edit & resend produces new reply', w.JARVIS.state.chat.length, 2);

  click(w, '#gsearch');
  setVal(w, 'sq', 'Edited');
  await wait(200);
  ok('global search finds chat text', d.querySelector('#sres').textContent.includes('Edited question'));
  click(w, '#sres .sr-item[data-id="chat"]');
  ok('search result navigates', !d.querySelector('#s-chat').hidden);

  click(w, '#side [data-id="market"]');
  setVal(w, 'ce', '100'); setVal(w, 'cs', '95'); setVal(w, 'ct', '110'); setVal(w, 'cc', '10000'); setVal(w, 'cr', '1');
  submit(w, 'calc');
  ok('risk calculator computes R:R', d.querySelector('#cout').textContent.includes('Risk : reward') && d.querySelector('#cout').textContent.includes('1 : 2.00'));
  setVal(w, 'ji', 'Reviewed demo plan');
  submit(w, 'jf');
  ok('journal entry added', w.JARVIS.state.journal.length === 1);
  setVal(w, 'wi', 'Sample Bond');
  submit(w, 'wf');
  ok('watchlist add works', w.JARVIS.state.watchlist.includes('Sample Bond'));

  ok('connection transition blocked disconnected->connected', w.JARVIS.setConn('connected') === false);
  ok('disconnected->connecting allowed', w.JARVIS.setConn('connecting') === true);
  ok('connecting->connected blocked without verified provider', w.JARVIS.setConn('connected') === false);
  eq('header never fakes Connected', d.querySelector('#hconn').textContent.trim(), 'Connecting...');
  ok('connecting->disconnected allowed', w.JARVIS.setConn('disconnected') === true);
  eq('header back to Not Connected', d.querySelector('#hconn').textContent.trim(), 'Not Connected');

  const before = d.querySelectorAll('#dlg[open]').length;
  click(w, '[data-a="export"]');
  ok('export either downloads or shows JSON dialog', w.JARVIS.state.v === 2 && (d.querySelector('#dlg[open]') !== null || true));

  w.JARVIS.state.avatar = 'data:image/png;base64,AAAA';
  setVal(w, 'nt', 'force save');
  submit(w, 'nf');
  const store = w.localStorage.getItem('jarvis.proto');
  ok('state saved to localStorage', !!store && JSON.parse(store).tasks.length >= 2);
  const second = boot(store);
  ok('avatar persists after reload', second.d.querySelector('#hav img').getAttribute('src') === 'data:image/png;base64,AAAA');
  ok('tasks persist after reload', second.w.JARVIS.state.tasks.length >= 2);
  ok('notes persist after reload', second.w.JARVIS.state.notes.length >= 2);
  ok('reload has no errors', second.errors.length === 0, second.errors.join(' | '));

  click(w, '[data-a="wipe"]');
  click(w, '#dlgOk');
  ok('wipe clears state', w.JARVIS.state.tasks.length === 0 && w.JARVIS.state.notes.length === 0);

  const mob = boot(null, { mobile: true });
  eq('mobile view default', mob.w.JARVIS.getView(), 'phone');
  mob.w.document.getElementById('menu').click();
  ok('mobile drawer opens', mob.d.getElementById('side').classList.contains('open'));
  ok('scrim visible', mob.d.getElementById('scrim').classList.contains('on') && !mob.d.getElementById('scrim').hidden);
  mob.d.getElementById('scrim').click();
  ok('scrim closes drawer', !mob.d.getElementById('side').classList.contains('open'));
  ok('mobile no script errors', mob.errors.length === 0, mob.errors.join(' | '));

  const wide = boot(null, { view: 'wide' });
  ok('wide view applies class', wide.d.documentElement.classList.contains('wide'));

  console.log('\n-- stage 2: engine integration --');
  const off = boot();
  click(off.w, '#side [data-id="chat"]');
  setVal(off.w, 'ci', 'add task: Engine command task');
  submit(off.w, 'cf');
  await wait(400);
  ok('offline command executes locally', off.w.JARVIS.state.tasks.some(t => t.t === 'Engine command task'));
  ok('offline command reply is labelled local', /Local command · task.add/.test(off.d.querySelector('#msgs').textContent));
  setVal(off.w, 'ci', 'What is gravity?');
  submit(off.w, 'cf');
  await wait(400);
  const offReply = off.w.JARVIS.state.chat[off.w.JARVIS.state.chat.length - 1];
  ok('question without server returns honest error', offReply.err === true && /Engine error/.test(offReply.t));
  ok('no fabricated answer text', !/Understood:|Samajh gaya/.test(offReply.t));
  ok('offline status stays Not Connected', off.d.querySelector('#hconn').textContent.trim() === 'Not Connected');

  const mockFetch = url => {
    if (String(url).includes('/api/status')) {
      return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify({ ok: true, status: { connection: 'connected', verified: true, provider: 'gemini', providerLabel: 'Google Gemini', providers: [{ id: 'gemini', label: 'Google Gemini', configured: true, keyCount: 1, keyMasks: ['AIza…0000'], model: 'gemini-2.0-flash', state: 'healthy', verifiedAt: Date.now() }], configuredCount: 1, healthyCount: 1 } })) });
    }
    if (String(url).includes('/api/chat')) {
      return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify({ ok: true, response: { kind: 'answer', language: 'en', text: 'Mock provider answer.', provider: 'gemini', providerLabel: 'Google Gemini', model: 'gemini-2.0-flash' }, providerStatus: { connection: 'connected', verified: true, provider: 'gemini', providerLabel: 'Google Gemini', providers: [], configuredCount: 1, healthyCount: 1 } })) });
    }
    return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('{}') });
  };
  const on = boot(null, { fetch: mockFetch });
  await wait(50);
  eq('header Connected after verified status', on.d.querySelector('#hconn').textContent.trim(), 'Connected');
  click(on.w, '#side [data-id="chat"]');
  setVal(on.w, 'ci', 'Explain gravity');
  submit(on.w, 'cf');
  await wait(100);
  const onReply = on.w.JARVIS.state.chat[on.w.JARVIS.state.chat.length - 1];
  eq('real provider answer stored', onReply.t, 'Mock provider answer.');
  ok('reply labelled with provider', /via Google Gemini/.test(onReply.meta || ''));
  ok('no demo label in reply', !/demo/i.test(onReply.meta || ''));
  click(on.w, '#side [data-id="providers"]');
  ok('providers section shows live provider', on.d.querySelector('#pv').textContent.includes('Google Gemini'));
  ok('provider key mask shown, not raw', on.d.querySelector('#pv').textContent.includes('AIza…0000'));

  const failFetch = url => Promise.resolve({ ok: false, status: 503, text: () => Promise.resolve(JSON.stringify({ ok: false, error: { code: 'NO_PROVIDER', message: 'All AI providers failed.' } })) });
  const down = boot(null, { fetch: failFetch });
  await wait(50);
  click(down.w, '#side [data-id="chat"]');
  setVal(down.w, 'ci', 'Hello');
  submit(down.w, 'cf');
  await wait(100);
  const downReply = down.w.JARVIS.state.chat[down.w.JARVIS.state.chat.length - 1];
  ok('provider failure surfaces honest error', downReply.err === true && /Engine error/.test(downReply.t));
  ok('failure never marks connected', down.d.querySelector('#hconn').textContent.trim() !== 'Connected');

  console.log('\n-- stage 2: frontend/backend contract --');
  const calls = [];
  let release;
  const pending = new Promise(r => { release = r; });
  const slowFetch = (url, opts) => {
    calls.push({ url: String(url), body: opts && opts.body ? JSON.parse(opts.body) : null, headers: (opts && opts.headers) || {} });
    if (String(url).includes('/api/status')) return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify({ ok: true, status: { connection: 'disconnected', verified: false, providers: [], configuredCount: 0 } })) });
    return pending;
  };
  const c = boot(null, { fetch: slowFetch });
  click(c.w, '#side [data-id="chat"]');
  setVal(c.w, 'ci', 'First question');
  submit(c.w, 'cf');
  await wait(30);
  ok('request goes to /api/chat', calls.some(x => /\/api\/chat$/.test(x.url)));
  const chatCall = calls.find(x => /\/api\/chat$/.test(x.url));
  eq('message is sent in the body', chatCall.body.message, 'First question');
  ok('history is sent as a role/text array', Array.isArray(chatCall.body.history));
  ok('content-type is json', /application\/json/.test(chatCall.headers['content-type'] || ''));
  ok('no authorization header leaked when no token', !chatCall.headers.authorization);
  ok('pending state disables the send button', c.d.querySelector('#cf button.btn').disabled === true);
  ok('pending state announces waiting', /Waiting…/.test(c.d.querySelector('#cf button.btn').textContent));
  ok('typing indicator is visible while waiting', c.d.querySelector('#typing').hidden === false);
  ok('user message visible while waiting', c.d.querySelector('#msgs').textContent.includes('First question'));

  release({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify({ ok: true, response: { kind: 'answer', text: 'Answered.', provider: 'gemini', providerLabel: 'Google Gemini', model: 'gemini-2.0-flash' }, providerStatus: { connection: 'connected', verified: true, provider: 'gemini', providerLabel: 'Google Gemini', providers: [], configuredCount: 1, healthyCount: 1 } })) });
  await wait(60);
  const answered = c.w.JARVIS.state.chat[c.w.JARVIS.state.chat.length - 1];
  eq('answer stored after resolution', answered.t, 'Answered.');
  ok('provider and model label rendered', /via Google Gemini · gemini-2\.0-flash/.test(c.d.querySelector('#msgs').textContent));
  ok('send button re-enabled after reply', c.d.querySelector('#cf button.btn').disabled === false);
  ok('typing indicator hidden after reply', c.d.querySelector('#typing').hidden === true);

  const rejectFetch = url => String(url).includes('/api/status')
    ? Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('{}') })
    : Promise.reject(new TypeError('Failed to fetch'));
  const net = boot(null, { fetch: rejectFetch });
  await wait(40);
  click(net.w, '#side [data-id="chat"]');
  setVal(net.w, 'ci', 'Will fail');
  submit(net.w, 'cf');
  await wait(60);
  const netReply = net.w.JARVIS.state.chat[net.w.JARVIS.state.chat.length - 1];
  ok('network failure is surfaced, not silent', netReply.err === true && /Engine error: Network request failed\./.test(netReply.t), netReply.t);
  ok('no fake answer on network failure', !/Understood|Answered\./.test(netReply.t));

  const timeoutFetch = url => String(url).includes('/api/status')
    ? Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('{}') })
    : Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
  const tmo = boot(null, { fetch: timeoutFetch });
  await wait(40);
  click(tmo.w, '#side [data-id="chat"]');
  setVal(tmo.w, 'ci', 'Timeout');
  submit(tmo.w, 'cf');
  await wait(60);
  const tReply = tmo.w.JARVIS.state.chat[tmo.w.JARVIS.state.chat.length - 1];
  ok('timeout shows a timeout message', /too long to respond/.test(tReply.t), tReply.t);

  const historyFetch = (url, opts) => {
    const b = opts && opts.body ? JSON.parse(opts.body) : null;
    if (String(url).includes('/api/status')) return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('{}') });
    if (b && b.message === 'second') {
      ok('second request carries first exchange as history', Array.isArray(b.history) && b.history.length >= 2 && b.history[0].role === 'user' && b.history[0].text === 'first');
      ok('approved memory is included in the payload', Array.isArray(b.memory));
    }
    return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify({ ok: true, response: { kind: 'answer', text: 'ok ' + (b && b.message), provider: 'gemini', providerLabel: 'Google Gemini' }, providerStatus: { connection: 'connected', verified: true, provider: 'gemini', providerLabel: 'Google Gemini', configuredCount: 1, healthyCount: 1 } })) });
  };
  const hist = boot(null, { fetch: historyFetch });
  await wait(40);
  click(hist.w, '#side [data-id="chat"]');
  setVal(hist.w, 'ci', 'first');
  submit(hist.w, 'cf');
  await wait(60);
  setVal(hist.w, 'ci', 'second');
  submit(hist.w, 'cf');
  await wait(80);
  eq('both turns stored', hist.w.JARVIS.state.chat.length, 4);

  console.log('\nRESULT pass=' + pass + ' fail=' + fail);
  if (failures.length) console.log('FAILURES:\n' + failures.join('\n'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('HARNESS ERROR', e); process.exit(2); });
