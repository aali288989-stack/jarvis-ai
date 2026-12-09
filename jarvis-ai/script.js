"use strict";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const today = () => new Date().toLocaleDateString('en-CA');
const fmt = t => { const d = new Date(t); return isNaN(d.getTime()) ? 'Unknown time' : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }); };
const fmtDay = d => { const x = new Date(d + 'T00:00:00'); return isNaN(x.getTime()) ? d : x.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }); };
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const KEY = 'jarvis.proto';
const VER = 2;
const LIMITS = { tasks: 500, chat: 200, archive: 30, archiveMsgs: 100, log: 50, notes: 200, research: 200, ideas: 200, memory: 200, goals: 100, journal: 200 };

const fresh = () => ({
  v: VER,
  tasks: [], notes: [], chat: [], archive: [], research: [], ideas: [],
  goals: [], memory: [], journal: [], watchlist: ['Sample Index', 'Sample Stock'],
  mnotes: '', log: [], avatar: null,
  set: { theme: 'dark', lang: 'hinglish', tone: 'concise', toast: true, speak: false, motion: true, serious: true, sharingan: true }
});

const S = fresh();
let files = [];
let st = 'idle';
let calOffset = 0;
let calDay = null;
let chatQ = '';
let mktQ = '';
let chatSeq = 0;
let lastFocus = null;
let srchTimer = null;

const CONN_LABEL = { disconnected: 'Not Connected', connecting: 'Connecting...', connected: 'Connected', failed: 'Connection Failed' };
const CONN = { state: 'disconnected', provider: null, error: null, at: null };
const PREMIUM = { active: false, plan: null };

const IC = {
  crown: 'M3 8l4 4 5-7 5 7 4-4-2 11H5z', play2: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM10 8l6 4-6 4z',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9.5h.01', globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3.5 3.5 3.5 14.5 0 18M12 3c-3.5 3.5-3.5 14.5 0 18',
  folder: 'M3 6h6l2 2h10v11H3z', grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  wave: 'M5 10v4M9 6v12M13 9v6M17 7v10M21 11v2', stop: 'M7 7h10v10H7z', bars: 'M6 20v-6M12 20V8M18 20V4',
  check: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12l3 3 5-6', home: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z',
  chat: 'M4 4h16v12H8l-4 4z', voice: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  tasks: 'M5 12l4 4 10-10', research: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5',
  files: 'M6 3h8l5 5v13H6zM14 3v5h5', market: 'M3 17l6-6 4 4 8-9', content: 'M4 5h16v14H4zM10 9l5 3-5 3z',
  memory: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2', providers: 'M4 6h16v5H4zM4 13h16v5H4z',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3',
  bell: 'M6 17v-6a6 6 0 0 1 12 0v6l2 2H4zM10 21h4', menu: 'M4 6h16M4 12h16M4 18h16',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z', star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  plus: 'M12 5v14M5 12h14', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5',
  copy: 'M9 9h10v10H9zM5 15V5h10', edit: 'M4 20h4L20 8l-4-4L4 16z', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  pin: 'M12 17v5M7 4h10l-2 6 3 3H6l3-3z', attach: 'M21 11l-8 8a5 5 0 0 1-7-7l8-8a3 3 0 0 1 4 4l-8 8a1 1 0 0 1-2-2l7-7',
  download: 'M12 3v12M7 10l5 5 5-5M4 20h16', upload: 'M12 21V9M7 14l5-5 5 5M4 4h16',
  calendar: 'M4 6h16v14H4zM8 3v6M16 3v6M4 11h16', chevL: 'M15 5l-7 7 7 7', chevR: 'M9 5l7 7-7 7',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7h.01', target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z',
  shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z', db: 'M12 3c4 0 7 1 7 3s-3 3-7 3-7-1-7-3 3-3 7-3zM5 6v12c0 2 3 3 7 3s7-1 7-3V6',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4', x: 'M6 6l12 12M18 6L6 18', filter: 'M4 5h16l-6 8v6l-4 2v-8z',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', book: 'M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM17 7h2v13H8',
  play: 'M8 5l11 7-11 7z', arrowUp: 'M12 19V5M6 11l6-6 6 6', arrowDown: 'M12 5v14M6 13l6 6 6-6',
  check2: 'M4 12l5 5L20 6', wifiOff: 'M3 3l18 18M8.5 8.5a8 8 0 0 1 11 0M5 12a12 12 0 0 1 3-2M12 20h.01'
};
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[n]}"/></svg>`;

const NAV = [['home', 'Dashboard'], ['chat', 'Chat'], ['voice', 'Voice'], ['tasks', 'Productivity'], ['research', 'Research'], ['files', 'Files'], ['market', 'Market'], ['content', 'Content Studio'], ['memory', 'Memory & History'], ['providers', 'AI Providers'], ['settings', 'Settings']];

const IMG = {
  vbg: 'assets/vbg.jpg', hero: 'assets/hero.jpg', face: 'assets/face.jpg', port: 'assets/port.jpg',
  side: 'assets/side.jpg', cloud: 'assets/cloud.png',
  i: {
    check: 'assets/ic-check.png', bolt: 'assets/ic-bolt.png', star: 'assets/ic-star.png', crown: 'assets/ic-crown.png',
    chat: 'assets/ic-chat.png', play: 'assets/ic-play.png', image: 'assets/ic-image.png', globe: 'assets/ic-globe.png',
    folder: 'assets/ic-folder.png', grid: 'assets/ic-grid.png'
  }
};

const SQ = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>`;
const PL = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>`;
const SIC = `<svg viewBox="0 0 40 40" fill="none" stroke="#ef3340" stroke-width="2.5" aria-hidden="true"><circle cx="20" cy="20" r="11"/><circle cx="20" cy="20" r="3" fill="#ef3340"/><path d="M20 3v8M20 29v8M3 20h8M29 20h8"/></svg>`;
const SHI = on => `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="${on ? '#b3121f' : '#3a1215'}" stroke="${on ? '#ef3340' : '#6a3a3d'}" stroke-width="2"/><circle cx="20" cy="20" r="6" fill="#050102"/><g fill="#050102"><circle cx="20" cy="9.5" r="3"/><circle cx="29" cy="25" r="3"/><circle cx="11" cy="25" r="3"/></g></svg>`;
const ii = n => `<img class="ico" alt="" src="${IMG.i[n]}">`;
const av = s => `<span class="av" style="--s:${s}px"><img alt="JARVIS avatar" src="${esc(S.avatar || IMG.face)}"></span>`;
const hi = () => S.set.lang !== 'english';
const isMobile = () => (window.matchMedia ? window.matchMedia('(max-width: 899px)').matches : window.innerWidth < 900);
const connClass = s => ({ disconnected: 'sc-off', connecting: 'sc-busy', connected: 'sc-ok', failed: 'sc-bad' }[s] || 'sc-off');
const connTextClass = s => ({ disconnected: 'c-mut', connecting: 'c-warn', connected: 'c-ok', failed: 'c-bad' }[s] || 'c-mut');

const MK = [
  ['Sample Index', [100, 104, 102, 108, 106, 112, 110, 115]],
  ['Sample Stock', [50, 49, 52, 51, 47, 48, 46, 49]],
  ['Sample Currency', [1.1, 1.12, 1.11, 1.09, 1.1, 1.13, 1.12, 1.14]],
  ['Sample Commodity', [70, 72, 71, 68, 69, 66, 67, 65]]
];
let mk = 0;


function trimState() {
  S.chat = S.chat.slice(-LIMITS.chat);
  S.archive = S.archive.slice(0, LIMITS.archive).map(a => ({ ...a, m: Array.isArray(a.m) ? a.m.slice(-LIMITS.archiveMsgs) : [] }));
  S.log = S.log.slice(0, LIMITS.log);
  S.tasks = S.tasks.slice(-LIMITS.tasks);
  S.notes = S.notes.slice(0, LIMITS.notes);
  S.research = S.research.slice(0, LIMITS.research);
  S.ideas = S.ideas.slice(0, LIMITS.ideas);
  S.memory = S.memory.slice(0, LIMITS.memory);
  S.goals = S.goals.slice(0, LIMITS.goals);
  S.journal = S.journal.slice(0, LIMITS.journal);
}

function ensureIds() {
  for (const k of ['chat', 'archive', 'tasks', 'notes', 'research', 'ideas', 'goals', 'memory', 'journal']) {
    if (!Array.isArray(S[k])) S[k] = [];
  }
  S.chat.forEach(m => { if (!m.id) m.id = uid(); });
  S.archive.forEach(a => { if (!a.id) a.id = uid(); if (!a.title) a.title = a.m && a.m[0] ? String(a.m[0].t).slice(0, 60) : 'Conversation'; (a.m || []).forEach(m => { if (!m.id) m.id = uid(); }); });
  S.tasks.forEach(t => { if (!t.id) t.id = uid(); });
  S.notes.forEach(n => { if (!n.id) n.id = uid(); if (typeof n.pinned !== 'boolean') n.pinned = false; });
  S.research.forEach(r => { if (!r.id) r.id = uid(); if (typeof r.b !== 'boolean') r.b = false; if (typeof r.src !== 'string') r.src = ''; });
  S.ideas.forEach(x => { if (!x.id) x.id = uid(); });
  S.memory.forEach(x => { if (!x.id) x.id = uid(); if (typeof x.pinned !== 'boolean') x.pinned = false; });
  S.goals.forEach(g => { if (!g.id) g.id = uid(); });
  S.journal.forEach(j => { if (!j.id) j.id = uid(); });
}

function migrate(d) {
  if (!d || typeof d !== 'object') return null;
  if (d.v === 1) {
    d.v = 2;
    d.goals = d.goals || [];
    d.memory = d.memory || [];
    d.journal = d.journal || [];
    d.watchlist = d.watchlist || ['Sample Index', 'Sample Stock'];
    d.set = d.set || {};
  }
  if (d.v !== VER) return null;
  return d;
}

function applyData(d) {
  for (const k of Object.keys(fresh())) {
    if (k === 'set') { Object.assign(S.set, d.set || {}); continue; }
    if (k === 'avatar') { if (typeof d.avatar === 'string' || d.avatar === null) S.avatar = d.avatar; continue; }
    if (k === 'mnotes') { if (typeof d.mnotes === 'string') S.mnotes = d.mnotes.slice(0, 3000); continue; }
    if (k === 'v') continue;
    if (Array.isArray(S[k]) && Array.isArray(d[k])) S[k] = d[k];
    else if (typeof S[k] === typeof d[k] && typeof d[k] === 'string') S[k] = d[k];
  }
  ensureIds();
  trimState();
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const d = migrate(JSON.parse(raw));
    if (!d) { toast('Saved data was from an unsupported version and was not loaded.', 1); return; }
    applyData(d);
  } catch (e) {
    toast('Saved data could not be read. Starting with a clean local store.', 1);
  }
}

function save() {
  trimState();
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
    S.__saveError = null;
  } catch (e) {
    S.__saveError = 'Local storage is full or blocked. Recent changes may not survive a reload.';
    toast(S.__saveError, 1);
  }
}

function log(t) {
  S.log.unshift({ t, ts: Date.now() });
  S.log = S.log.slice(0, LIMITS.log);
}

let tt;
function toast(m, f) {
  if (!f && !S.set.toast) return;
  const t = $('#toast');
  if (!t) return;
  t.textContent = m;
  t.style.display = 'block';
  clearTimeout(tt);
  tt = setTimeout(() => { t.style.display = 'none'; }, 2800);
}

const empty = t => `<div class="empty">${t}</div>`;
const list = (a, f) => a.length ? `<ul class="l">${a.map(f).join('')}</ul>` : '';
const pr = { high: 0, medium: 1, low: 2 };
const od = t => !t.done && t.d && t.d < today();
const ds = () => [...S.tasks].sort((a, b) => pr[a.p] - pr[b.p] || (a.d || '9').localeCompare(b.d || '9'));
const byId = (arr, id) => arr.find(x => x.id === id);
const set = (id, h) => { const e = $(id); if (e) e.innerHTML = h; };

function debounce(fn, ms) { clearTimeout(srchTimer); srchTimer = setTimeout(fn, ms); }


const SEC = {
  home: () => `<div class="hero hb"><img alt="" src="${IMG.hero}"><div class="hv"><h2 class="qt">“Silence is<br>my power.”</h2><p class="qs">— Itachi Uchiha</p></div></div>
<div class="stats" id="hk"></div>
<div class="card qcard"><div class="row" style="justify-content:space-between"><h3>Quick Actions</h3><button class="btn ghost sm" data-a="menu">View All →</button></div><div class="qa" id="qa" style="margin:10px 0 0"></div></div>
<div class="tri"><div class="card"><div class="row"><span class="c-r">${ic('bars')}</span><h3 style="flex:1">Productivity</h3><button class="btn ghost sm" data-a="go" data-id="tasks">View All →</button></div><div class="rg" id="hP" style="margin:10px 0"></div><button class="btn ghost addb" data-a="go" data-id="tasks">${ic('plus')} Add Task</button><h3 style="margin-top:12px">Today's tasks</h3><div id="hT"></div></div>
<div class="card"><div class="row"><span class="c-r">${ic('wave')}</span><h3>Voice Assistant</h3></div><div class="vp"><span class="ring dbl"><button class="mic" data-a="mic2" aria-label="Open the voice screen and start listening">${ic('voice')}</button></span><b>Tap to speak</b><small id="hsub">Opens the voice screen and starts the mic.</small><div class="row" style="justify-content:center;gap:14px"><button class="rb" data-a="go" data-id="settings"><span>${ic('settings')}</span>Settings</button><button class="rb" data-a="soon" data-id="mode"><span>${ic('wave')}</span>Mode</button><button class="rb" data-a="mstop"><span>${ic('stop')}</span>Stop</button></div></div></div>
<div class="card pcard"><img alt="" src="${IMG.port}"><div class="hv"><div><h3>JARVIS <em class="ai">AI</em></h3><small><span class="dot"></span>Stage 2 · core engine</small></div><div class="quote"><i>“Silence is my power.”</i><br><small>— Itachi Uchiha</small></div></div></div></div>
<div class="card"><h3>Quick command</h3><form id="qc" class="row"><input id="qci" maxlength="2000" placeholder="Type a command or question" aria-label="Quick command"><button class="btn">Send to chat</button></form></div>
<p class="mut" style="margin:0 0 10px"><span id="greet"></span> · <span id="gtime"></span></p>
<div class="grid" style="margin-bottom:12px"><div class="card"><h3>Upcoming tasks</h3><div id="hU"></div></div><div class="card"><h3>Recent activity</h3><div id="hL"></div></div><div class="card"><h3>Recent conversations</h3><div id="hC"></div></div></div>
<div class="card"><h3>System status</h3><div id="hS"></div><small class="mut">These labels reflect this Stage 1 prototype. No AI provider, cloud service or live feed is connected.</small></div>`,

  chat: () => `<div class="card"><div class="row">${av(40)}<div style="flex:1"><h2>Chat</h2><small>Replies come from the core engine: real provider answers, or an honest error when no provider is verified.</small></div><button class="btn ghost sm" data-a="cnew">New conversation</button><button class="btn ghost sm" data-a="cclr">Clear</button></div>
<div class="row" style="margin-top:10px"><input id="cq" placeholder="Search conversations" aria-label="Search conversations" style="flex:1"><button class="btn ghost sm" data-a="cpanel" aria-expanded="false">Conversations</button></div></div>
<div class="card" id="cpanel" hidden><h3>Conversations</h3><div id="cl"></div></div>
<div class="card"><div id="msgs" aria-live="polite"></div><p id="typing" class="mut" hidden>Waiting for the engine…</p>
<form id="cf" style="margin-top:10px"><label class="fld"><span>Message</span><textarea id="ci" rows="2" maxlength="4000" placeholder="Write a message. Ctrl/Cmd+Enter sends." aria-label="Message"></textarea></label>
<div class="row"><button type="button" class="btn ghost sm" data-a="cattach" aria-describedby="cattachnote">${ic('attach')} Attach</button><span id="cattachnote" class="mut small" style="flex:1">Attachments are not available in Stage 2.</span><button class="btn">Send</button></div></form>
<div class="err" id="cerr" role="alert"></div></div>`,
  voice: () => `<div class="vs" id="vsc"><div class="vbg"><img alt="" src="${IMG.vbg}"><button class="chip" id="chL" data-a="ser" style="left:1.7%;top:1.68%;width:28.3%;height:8.0%" aria-label="Toggle Serious Mode"></button><button class="chip" id="chR" data-a="shar" style="left:74%;top:1.01%;width:24.4%;height:8.84%" aria-label="Toggle Sharingan"></button><button class="vring" id="mic" data-a="mic" aria-label="Start listening" style="top:47.31%">${ic('voice')}</button><div class="vt" style="top:61.03%"><b id="vst">Ready</b><span id="vsub">Tap the mic to speak</span></div><div class="ban" style="top:74.07%;height:10.69%"><img class="l" alt="" src="${IMG.cloud}"><div><b>Dangerous Moment</b><small>Silent Moment...</small></div><img class="r" alt="" src="${IMG.cloud}"></div><div class="vbtn" style="top:89.39%;height:8.84%"><button data-a="mstop" aria-label="Stop microphone">${SQ} Stop mic</button><button class="go" data-a="mic">${PL} Start</button><button data-a="vstopsp" aria-label="Stop spoken reply">${SQ} Stop voice</button></div></div></div>
<div class="vm"><span id="mst">Microphone: not requested yet. It only turns on when you press the mic.</span><div id="vmsg" class="err"></div></div>
<div class="card"><h3>Transcript</h3><p id="vtr" class="mut">Nothing yet.</p><h3 style="margin-top:10px">Reply</h3><p id="vrp" class="mut">Nothing yet.</p></div>
<div class="card"><h3>Text fallback</h3><form id="vf" class="row"><input id="vi" maxlength="2000" placeholder="Type instead of speaking" aria-label="Voice text fallback"><button class="btn">Send</button></form><small>Speech recognition may send audio to your browser vendor's speech service. Spoken replies are optional (Settings).</small></div>`,

  tasks: () => `<div class="card"><h2>Productivity</h2><div id="tp"></div></div>
<div class="card"><h3>Add task</h3><form id="tf"><div class="calcgrid"><label><span>Task title</span><input id="tt" maxlength="140" placeholder="Task title" aria-label="Task title"></label><label><span>Priority</span><select id="tpri" aria-label="Priority"><option value="medium">Medium</option><option value="high">High</option><option value="low">Low</option></select></label><label><span>Due date</span><input type="date" id="td" aria-label="Due date"></label><label><span>Reminder time (local only)</span><input type="time" id="trem" aria-label="Reminder time"></label></div><button class="btn" style="margin-top:8px">Add task</button><small class="mut" style="display:block;margin-top:6px">Reminders are saved locally. No notification is sent in Stage 1.</small></form><div class="err" id="terr"></div></div>
<div class="card"><div class="row"><h3 style="flex:1">Tasks</h3><select id="tfl" aria-label="Filter tasks" style="max-width:190px"><option value="open">Open</option><option value="today">Due today</option><option value="overdue">Overdue</option><option value="done">Completed</option><option value="all">All</option></select></div><ul class="l" id="tl"></ul></div>
<div class="card"><div class="calhead"><button class="btn ghost sm" data-a="calprev" aria-label="Previous month">${ic('chevL')}</button><b id="calLabel"></b><button class="btn ghost sm" data-a="calnext" aria-label="Next month">${ic('chevR')}</button><button class="btn ghost sm" data-a="caltoday">Today</button></div><div class="calgrid" id="cal"></div><h3 style="margin-top:14px">Agenda</h3><div id="agenda"></div></div>
<div class="card"><h3>Goals</h3><form id="gf" class="row"><input id="gt" maxlength="120" placeholder="Goal title" aria-label="Goal title" style="flex:2"><input type="number" id="gtarget" min="1" max="1000" value="10" aria-label="Goal target" style="max-width:110px"><button class="btn">Add goal</button></form><div class="err" id="gerr"></div><div id="gl"></div></div>
<div class="card"><h3>Notes</h3><form id="nf"><textarea id="nt" maxlength="2000" placeholder="Write a note" aria-label="Note"></textarea><button class="btn" style="margin-top:8px">Save note</button></form><ul class="l" id="nl"></ul></div>`,

  research: () => `<div class="banner">No internet research is connected. This workspace saves your own queries, sources and notes locally. Nothing is cited unless you enter the source yourself.</div>
<div class="card"><h2>Research &amp; Knowledge</h2><form id="rf"><label class="fld"><span>Research query</span><input id="rq" maxlength="200"></label><label class="fld"><span>Category</span><select id="rc"><option>General</option><option>Technology</option><option>Finance</option><option>Learning</option><option>Personal</option></select></label><label class="fld"><span>Source (optional, entered by you)</span><input id="rsrc" maxlength="300" placeholder="https://… or book title"></label><label class="fld"><span>Notes / summary</span><textarea id="rn" maxlength="2000"></textarea></label><button class="btn">Save to board</button></form><div class="err" id="rerr"></div></div>
<div class="card"><h3>Topic ideas (samples)</h3><div class="row" id="rt"></div></div>
<div class="card"><div class="row"><h3 style="flex:1">Saved research</h3><input id="rs" placeholder="Search" aria-label="Search research" style="max-width:200px"><select id="rbf" aria-label="Filter saved research" style="max-width:150px"><option value="all">All</option><option value="book">Bookmarks</option></select></div><ul class="l" id="rl"></ul></div>`,

  files: () => `<div class="card"><h2>Files &amp; Documents</h2><p class="mut">Files stay on this device. Nothing is uploaded. The list resets when you reload the page. OCR, analysis and virus scanning are not available.</p><div class="row" style="margin-top:8px"><label class="btn" style="display:inline-flex;align-items:center"><input type="file" id="fi" multiple hidden>Choose files</label><button class="btn ghost sm" data-a="fclear">Clear list</button></div></div><div class="card"><h3>Selected files</h3><ul class="l" id="fl"></ul></div>`,

  market: () => `<div class="banner"><b>DEMO DATA — NOT LIVE MARKET DATA</b>. No trading, no brokers, no predictions. This is not financial advice.</div>
<div class="card"><h2>Market Analysis</h2><div class="row"><input id="mq" placeholder="Search demo instruments" aria-label="Search demo instruments" style="flex:1"><form id="wf" class="row" style="flex:1;margin:0"><input id="wi" maxlength="40" placeholder="Add to watchlist" aria-label="Add instrument to watchlist"><button class="btn sm">Add</button></form></div><div class="chips" id="wl"></div></div>
<div class="card"><div class="grid" id="mw"></div></div>
<div class="card"><h3 id="mct">Chart</h3><div id="mch"></div><small>Data timestamp: none. Static sample dataset, not updated.</small></div>
<div class="card"><h3>Risk / reward calculator</h3><form id="calc"><div class="calcgrid"><label><span>Entry price</span><input type="number" id="ce" step="any" min="0" placeholder="100"></label><label><span>Stop loss</span><input type="number" id="cs" step="any" min="0" placeholder="95"></label><label><span>Target price</span><input type="number" id="ct" step="any" min="0" placeholder="110"></label><label><span>Capital</span><input type="number" id="cc" step="any" min="0" placeholder="10000"></label><label><span>Risk % of capital</span><input type="number" id="cr" step="any" min="0.1" max="100" value="1"></label></div><button class="btn" style="margin-top:8px">Calculate</button><div class="err" id="calcerr"></div><div class="calcout" id="cout"><span class="mut">Enter values to see risk, reward and position size. Calculations are educational only.</span></div></form></div>
<div class="card"><h3>Trading journal (local)</h3><form id="jf" class="row"><input id="ji" maxlength="500" placeholder="Note a decision, not an order" aria-label="Journal entry" style="flex:2"><button class="btn">Add</button></form><ul class="l" id="jl"></ul></div>
<div class="grid" style="margin-bottom:12px"><div class="card"><h3>Technical analysis (planned)</h3><p class="mut">Moving averages, RSI and support/resistance will need a verified data provider. Not available in this stage.</p></div><div class="card"><h3>Market news</h3><p class="mut">Placeholder. No news feed is connected.</p></div><div class="card"><h3>Risk information</h3><p class="mut">Markets can cause losses. Analysis is not advice and is separate from any trade. No outcome is guaranteed.</p></div></div>
<div class="card"><h3>Analysis notes</h3><textarea id="mn" maxlength="3000" aria-label="Analysis notes"></textarea><button class="btn" style="margin-top:8px" data-a="msave">Save notes</button></div>`,
  content: () => `<div class="card"><h2>Content Studio</h2><p class="mut">An optional capability. Nothing is generated or published by an external service.</p><form id="xf"><div class="calcgrid"><label><span>Type</span><select id="xt"><option>Text idea</option><option>Script draft</option><option>Content plan</option><option>Social-media plan</option></select></label><label><span>Title</span><input id="xtitle" maxlength="120" placeholder="Working title"></label><label><span>Hashtags</span><input id="xtags" maxlength="200" placeholder="#tag1 #tag2"></label><label><span>Media plan</span><input id="xmedia" maxlength="200" placeholder="Image / video / none"></label></div><label class="fld"><span>Description</span><textarea id="xdesc" maxlength="1000" placeholder="Short description or outline"></textarea></label><label class="fld"><span>Idea / draft</span><textarea id="xi" maxlength="2000" placeholder="Write it down"></textarea></label><button class="btn">Save</button></form><div class="err" id="xerr"></div><ul class="l" id="xl"></ul></div>
<div class="grid"><div class="card"><h3>Image generation</h3><span class="tag">Planned</span><p class="mut">Needs an image provider through a secure backend.</p><button class="btn" disabled>Unavailable</button></div><div class="card"><h3>Video generation</h3><span class="tag">Planned</span><p class="mut">Future workflow. Not available in this stage.</p><button class="btn" disabled>Unavailable</button></div><div class="card"><h3>Publishing</h3><span class="tag">Planned</span><p class="mut">Would always show a preview and ask for confirmation.</p><button class="btn" disabled>Unavailable</button></div></div>`,

  memory: () => `<div class="card"><h2>Memory &amp; History</h2><p class="mut">Local prototype storage only. It lives in this browser on this device. It is not cloud memory and does not move to another phone.</p><input id="ms" placeholder="Search memory, history and notes" aria-label="Search memory"></div>
<div class="card"><h3>Memory facts</h3><form id="memf" class="row"><input id="mi" maxlength="300" placeholder="A preference or fact you want JARVIS to remember" aria-label="Memory fact" style="flex:2"><button class="btn">Add</button></form><div class="err" id="memerr"></div><ul class="l" id="mm"></ul><small class="mut">Memory is inspectable, editable and deletable. Cloud sync is a future stage.</small></div>
<div class="grid" id="mcat" style="margin-bottom:12px"></div>
<div class="card"><div class="row"><h3 style="flex:1">Conversation history</h3><button class="btn ghost sm" data-a="hclr">Clear history</button></div><ul class="l" id="mh"></ul></div><div class="card"><h3>Saved notes</h3><ul class="l" id="mn2"></ul></div>`,

  providers: () => `<div class="card"><h2>AI Provider Manager</h2><div class="banner">Security: API keys must never go in this page or in browser storage. Real providers will connect through a secure backend in a later stage. No key entry exists here.</div><div id="pstat"></div></div><div class="grid" id="pv"></div>`,

  settings: () => `<div class="hero prof"><img alt="" src="${IMG.port}"><div class="hv"><h2>JARVIS <em class="ai">AI</em></h2><small>Stage 1 prototype · assistant profile</small></div></div><div class="card"><h2>Settings</h2>
<label class="fld"><span>Theme</span><select data-s="theme"><option value="dark">Dark (black)</option><option value="graphite">Graphite</option></select></label>
<label class="fld"><span>Language (replies and voice)</span><select data-s="lang"><option value="hinglish">Hindi / Hinglish</option><option value="english">English</option></select></label>
<label class="fld"><span>Assistant style</span><select data-s="tone"><option value="concise">Concise</option><option value="detailed">Detailed</option></select></label>
<label class="fld"><span>Screen layout</span><select id="viewsel"><option value="phone">Phone-friendly (default)</option><option value="wide">Desktop preview (may be cramped on phones)</option></select></label>
<label class="fld c"><input type="checkbox" data-s="toast"><span>Show in-app notifications</span></label>
<label class="fld c"><input type="checkbox" data-s="speak"><span>Speak replies aloud (voice screen)</span></label>
<label class="fld c"><input type="checkbox" data-s="motion"><span>Animations</span></label>
<label class="fld c"><input type="checkbox" data-s="serious"><span>Serious Mode</span></label>
<label class="fld c"><input type="checkbox" data-s="sharingan"><span>Sharingan accent</span></label></div>
<div class="card"><h3>Assistant avatar</h3><p class="mut">A placeholder is used. Use only an image you have the right to use. The image is stored locally in this browser.</p><div class="row">${av(64)}<label class="btn ghost sm" style="display:inline-flex;align-items:center"><input type="file" id="avf" accept="image/*" hidden>Replace image</label><button class="btn ghost sm" data-a="avreset">Use placeholder</button></div><div class="err" id="averr"></div></div>
<div class="card"><h3>Data controls</h3><p class="mut">Export a JSON backup before clearing your browser or changing phones. Import replaces all local JARVIS data on this device.</p><div class="row"><button class="btn ghost sm" data-a="export">${ic('download')} Export backup</button><button class="btn ghost sm" data-a="import">${ic('upload')} Import backup</button><input type="file" id="imp" accept="application/json,.json" hidden></div><div id="store" class="diag"></div></div>
<div class="card"><h3>Diagnostics</h3><div id="diag" class="diag"></div></div>
<div class="card"><h3>Privacy &amp; local data</h3><p class="mut">Tasks, notes and chats are kept in this browser only (non-sensitive prototype data). No passwords or API keys are stored. Chrome voice input may use the browser vendor's speech service.</p><button class="btn ghost" data-a="wipe">Delete all local data</button></div>
<div class="card"><h3>About JARVIS</h3><p class="mut">Stage 1 frontend prototype, schema v${VER}. AI Status and Premium show honest states: no provider is connected and no subscription is active. Itachi-inspired direction; the avatar is an original placeholder, not an official asset. Voice is not a copy of any actor's voice. AI, accounts, cloud sync, live market data, device control and APK packaging are future stages.</p></div>`
};

function build() {
  $('#side').innerHTML = `<div class="pf">${av(92)}<b>JARVIS <em class="ai">AI</em></b><small>Your personal AI assistant</small></div>` + NAV.map(([k, n]) => `<button class="nb" data-a="go" data-id="${k}">${ic(k)}<span>${n}</span></button>`).join('') + '<div class="nfoot"><svg class="logo" viewBox="0 0 60 40" aria-hidden="true"><path fill="#c4101d" stroke="#ef3340" stroke-width="1.5" d="M14 34a9 9 0 0 1-1-17.8A11 11 0 0 1 33 9a10 10 0 0 1 17 8 8 8 0 0 1-2 16.5 8 8 0 0 1-12 1.2A10 10 0 0 1 14 34z"/></svg><div><span class="qt">“Silence is my power.”</span><br><small>Itachi-inspired identity</small></div></div>';

  const LB = { home: 'Dashboard', chat: 'Chat', tasks: 'Productivity', research: 'Research', files: 'Files', market: 'Market', content: 'Content Studio', memory: 'Memory', providers: 'Providers', settings: 'Settings' };
  const bb = (k, x) => `<button class="nb${x ? ' xt' : ''}" data-a="go" data-id="${k}">${ic(k)}<span>${LB[k]}</span></button>`;
  $('#bar').innerHTML = bb('home') + bb('chat') + `<button class="fab" data-a="go" data-id="voice" aria-label="Voice assistant">${ic('voice')}<span>Voice</span></button>` + bb('tasks') + ['research', 'files', 'market', 'content', 'memory', 'providers', 'settings'].map(k => bb(k, 1)).join('') + `<button class="nb mo" data-a="menu">${ic('menu')}<span>More</span></button>`;

  $('#menu').innerHTML = ic('menu');
  $('#gsearch').innerHTML = ic('search');
  $('#crown').innerHTML = ii('crown');
  $('#bell').innerHTML = ic('bell');
  $('#gear').innerHTML = ic('settings');
  $('#hav').innerHTML = av(34);
  $('#main').innerHTML = NAV.map(([k]) => `<section id="s-${k}" hidden>${SEC[k]()}</section>`).join('');
}

function setDrawer(open) {
  const side = $('#side'), scrim = $('#scrim');
  if (!side) return;
  side.classList.toggle('open', open);
  if (scrim) { scrim.classList.toggle('on', open); scrim.hidden = !open; }
  const mobile = isMobile();
  side.setAttribute('aria-hidden', String(!open && mobile));
  if (mobile) side.toggleAttribute('inert', !open); else side.removeAttribute('inert');
  const m = $('#menu');
  if (m) m.setAttribute('aria-expanded', String(open));
}

function go(k) {
  $$('main>section').forEach(s => { s.hidden = s.id !== 's-' + k; });
  $$('[data-a=go]').forEach(b => b.dataset.id === k ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  setDrawer(false);
  scrollTo(0, 0);
  refresh();
}

function setState(s) {
  st = s;
  document.body.dataset.state = s;
  const hs = $('#hsub');
  if (hs) hs.textContent = s === 'listening' ? 'JARVIS is listening…' : s === 'processing' ? 'Processing…' : 'Opens the voice screen and starts the mic.';
  const m = { idle: ['Ready', 'Tap the mic to speak'], listening: ['Listening...', 'Speak Now'], processing: ['Processing...', 'Waiting for engine'], speaking: ['Speaking...', 'JARVIS is replying'] };
  const e = $('#vst');
  if (e) {
    e.textContent = m[s][0];
    const e2 = $('#vsub');
    if (e2) e2.textContent = m[s][1];
  }
  const t = $('#typing');
  if (t) t.hidden = s !== 'processing';
  const btn = $('#cf button.btn');
  if (btn) {
    const busy = s === 'processing';
    btn.disabled = busy;
    btn.textContent = busy ? 'Waiting…' : 'Send';
    btn.setAttribute('aria-busy', busy ? 'true' : 'false');
  }
}

function renderConn() {
  const el = $('#hconn');
  const verified = CONN.state === 'connected';
  if (el) {
    el.textContent = CONN_LABEL[CONN.state];
    el.className = 'statuschip ' + connClass(CONN.state);
    el.title = verified
      ? 'Verified: ' + (CONN.provider || 'provider') + ' returned a real test response.'
      : CONN.state === 'failed'
        ? 'The last provider test failed: ' + (CONN.error || 'see AI Providers for details')
        : 'No AI provider has passed a real connection test yet.';
  }
  const crown = $('#crown');
  if (crown) crown.setAttribute('aria-label', 'Premium status: ' + (PREMIUM.active ? 'Active' : 'Not Active'));
  const ps = $('#pstat');
  if (ps) {
    const s = ENGINE ? ENGINE.status() : ENGINE_STATUS;
    ps.innerHTML = `<div class="row"><span class="statuschip ${connClass(CONN.state)}">${CONN_LABEL[CONN.state]}</span><span class="badge ${PREMIUM.active ? 'on' : ''}">Premium: ${PREMIUM.active ? 'Active' : 'Not Active'}</span><button type="button" class="btn ghost sm" data-a="ptest">Test providers</button><button type="button" class="btn ghost sm" data-a="pstatus">Refresh status</button></div>`
      + `<p class="mut" style="margin-top:8px">${s.verified ? 'Verified provider: ' + esc(s.providerLabel || s.provider || '') : 'No provider verified.'} · Configured keys: ${s.configuredCount || 0} · Healthy: ${s.healthyCount || 0}${s.lastError ? ' · ' + esc(s.lastError) : ''}</p>`
      + `<p class="mut small">Keys live only in the server environment. This page never stores or displays them. "Connected" appears only after a real API test succeeds.</p>`;
  }
}

function setConn(next, opts = {}) {
  const allowed = { disconnected: ['connecting'], connecting: ['connected', 'failed', 'disconnected'], connected: ['disconnected'], failed: ['connecting', 'disconnected'] };
  if (!allowed[CONN.state].includes(next)) return false;
  if (next === 'connected' && !ENGINE_STATUS.verified) return false;
  CONN.state = next;
  CONN.provider = opts.provider !== undefined ? opts.provider : CONN.provider;
  CONN.error = opts.error !== undefined ? opts.error : null;
  CONN.at = Date.now();
  renderConn();
  refresh();
  return true;
}

function renderChat() {
  const box = $('#msgs');
  if (!box) return;
  const items = S.chat.slice(-LIMITS.chat);
  box.innerHTML = items.length ? items.map(m => `<div class="m ${m.r}${m.err ? ' merr' : ''}"><div>${esc(m.t)}</div><div class="mmeta"><small>${fmt(m.ts)}${m.r === 'a' ? ' · ' + esc(m.meta || 'JARVIS') : ''}</small><span class="acts"><button type="button" data-a="mcopy" data-id="${m.id}">Copy</button>${m.r === 'u' ? `<button type="button" data-a="medit" data-id="${m.id}">Edit &amp; resend</button>` : ''}<button type="button" data-a="mdel" data-id="${m.id}">Delete</button></span></div></div>`).join('') : empty('No messages yet. Say hello.');
  box.scrollTop = box.scrollHeight;
}

function renderConvs() {
  const box = $('#cl');
  if (!box) return;
  const qv = chatQ.trim().toLowerCase();
  const match = a => !qv || ((a.title || '') + ' ' + (a.m || []).map(m => m.t).join(' ')).toLowerCase().includes(qv);
  const current = S.chat.length ? `<div class="convrow"><div class="g"><b>Current conversation</b><br><small>${S.chat.length} messages · not archived</small></div><button type="button" class="btn ghost sm" data-a="go" data-id="chat">Open</button></div>` : '';
  const rows = S.archive.filter(match).map(a => `<div class="convrow"><div class="g"><b>${esc(a.title || 'Conversation')}</b><br><small>${fmt(a.ts)} · ${(a.m || []).length} messages</small></div><button type="button" class="btn ghost sm" data-a="copen" data-id="${a.id}">Open</button><button type="button" class="btn ghost sm" data-a="cdel" data-id="${a.id}">Delete</button></div>`).join('');
  box.innerHTML = current + (rows || (S.archive.length ? empty('No conversations match that search.') : empty('No saved conversations yet.')));
}
function renderCalendar() {
  const el = $('#cal');
  if (!el) return;
  const base = new Date();
  base.setDate(1);
  base.setMonth(base.getMonth() + calOffset);
  const y = base.getFullYear(), m = base.getMonth();
  const label = $('#calLabel');
  if (label) label.textContent = base.toLocaleDateString([], { month: 'long', year: 'numeric' });
  const firstDow = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const counts = {};
  S.tasks.forEach(t => { if (t.d) counts[t.d] = (counts[t.d] || 0) + 1; });
  const dow = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => `<span class="dow">${d}</span>`).join('');
  let cells = '';
  for (let i = 0; i < firstDow; i++) cells += '<span class="calpad"></span>';
  const now = today();
  for (let d = 1; d <= days; d++) {
    const dsx = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells += `<button type="button" class="calday${calDay === dsx ? ' sel' : ''}${now === dsx ? ' today' : ''}" data-a="calday" data-id="${dsx}" aria-label="${fmtDay(dsx)}">${d}${counts[dsx] ? '<i>' + counts[dsx] + '</i>' : ''}</button>`;
  }
  el.innerHTML = dow + cells;
  const ag = $('#agenda');
  if (ag) {
    const target = calDay || now;
    const rows = ds().filter(t => t.d === target);
    ag.innerHTML = `<p class="mut small">${calDay ? fmtDay(target) : 'Today'} · ${rows.length} task${rows.length === 1 ? '' : 's'}</p>` + (rows.map(t => `<div class="it ${t.done ? 'done' : ''}"><input type="checkbox" ${t.done ? 'checked' : ''} data-a="tdone" data-id="${t.id}" aria-label="Completed"><div class="g"><b>${esc(t.t)}</b><br><small>${t.p} priority${t.remind ? ' · reminder ' + esc(t.remind) : ''}</small></div></div>`).join('') || empty('Nothing scheduled for this day.'));
  }
}

function renderGoals() {
  const box = $('#gl');
  if (!box) return;
  box.innerHTML = S.goals.length ? S.goals.map(g => {
    const target = Math.max(1, Number(g.target) || 1);
    const prog = clamp(Number(g.progress) || 0, 0, target);
    const pct = Math.round(prog / target * 100);
    return `<div class="goal"><div class="row"><b style="flex:1">${esc(g.t)}</b><small>${prog} / ${target} · ${pct}%</small></div><div class="goalbar"><i style="width:${pct}%"></i></div><div class="row"><button type="button" class="btn ghost sm" data-a="gdec" data-id="${g.id}" aria-label="Decrease progress">−</button><button type="button" class="btn ghost sm" data-a="ginc" data-id="${g.id}" aria-label="Increase progress">+</button><button type="button" class="btn ghost sm" data-a="gdel" data-id="${g.id}">Delete</button></div></div>`;
  }).join('') : empty('No goals yet.');
}

function renderNotes() {
  const box = $('#nl');
  if (!box) return;
  const sorted = [...S.notes].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.ts - a.ts);
  box.innerHTML = sorted.length ? sorted.map(n => `<li class="it"><div class="g"><b>${esc(n.t)}</b>${n.pinned ? ' <span class="badge on">Pinned</span>' : ''}<br><small>${fmt(n.ts)}</small></div><button type="button" class="btn ghost sm" data-a="npin" data-id="${n.id}">${n.pinned ? 'Unpin' : 'Pin'}</button><button type="button" class="btn ghost sm" data-a="nedit" data-id="${n.id}">Edit</button><button type="button" class="btn ghost sm" data-a="ndel" data-id="${n.id}">Delete</button></li>`).join('') : empty('No notes yet.');
}

function renderResearch() {
  const box = $('#rl');
  if (!box) return;
  const qv = (($('#rs') || {}).value || '').trim().toLowerCase();
  const bf = (($('#rbf') || {}).value || 'all');
  const rows = S.research.filter(r => (!qv || (r.q + ' ' + r.n + ' ' + r.c + ' ' + (r.src || '')).toLowerCase().includes(qv)) && (bf === 'all' || r.b));
  box.innerHTML = rows.length ? rows.map(r => `<li class="it"><div class="g"><b>${esc(r.q)}</b> <span class="tag">${esc(r.c)}</span>${r.b ? ' <span class="badge on">Bookmark</span>' : ''}<br>${esc(r.n)}${r.src ? `<br><small>Source (yours): ${esc(r.src)}</small>` : ''}<br><small>${fmt(r.ts)}</small></div><button type="button" class="btn ghost sm" data-a="rbook" data-id="${r.id}">${r.b ? 'Unbookmark' : 'Bookmark'}</button><button type="button" class="btn ghost sm" data-a="rdel" data-id="${r.id}">Delete</button></li>`).join('') : empty('Nothing saved.');
}

function renderFiles() {
  const box = $('#fl');
  if (!box) return;
  box.innerHTML = files.length ? files.map((x, i) => `<li class="it">${x.preview ? `<img class="filethumb" alt="" src="${x.preview}">` : ''}<div class="g"><b>${esc(x.name)}</b><br><small>${esc(x.type || 'unknown type')} · ${x.size < 1024 ? x.size + ' B' : x.size < 1048576 ? (x.size / 1024).toFixed(1) + ' KB' : (x.size / 1048576).toFixed(1) + ' MB'}</small></div><button type="button" class="btn ghost sm" data-a="fdet" data-id="${i}">Preview</button><button type="button" class="btn ghost sm" data-a="fdel" data-id="${i}">Remove</button></li>`).join('') : empty('No files selected.');
}

function renderMarket() {
  const wl = $('#wl');
  if (wl) wl.innerHTML = S.watchlist.length ? S.watchlist.map(n => `<span class="chipx">${esc(n)}<button type="button" data-a="mdelw" data-id="${esc(n)}" aria-label="Remove ${esc(n)} from watchlist">×</button></span>`).join('') : '<span class="mut small">Watchlist is empty.</span>';
  const mw = $('#mw');
  if (mw) {
    const qv = mktQ.trim().toLowerCase();
    const items = MK.filter(m => !qv || m[0].toLowerCase().includes(qv));
    mw.innerHTML = items.length ? items.map(m => {
      const i = MK.indexOf(m), d = m[1], c = ((d[d.length - 1] / d[0] - 1) * 100).toFixed(1), watched = S.watchlist.includes(m[0]);
      return `<div class="card" style="margin:0;${i === mk ? 'border-color:var(--r)' : ''}"><div class="row"><b style="flex:1">${m[0]}</b><button type="button" class="btn ghost sm" data-a="wtoggle" data-id="${esc(m[0])}">${watched ? 'Unwatch' : 'Watch'}</button></div><small>sample change ${c}%</small><button type="button" class="btn ghost sm" style="margin-top:8px" data-a="mk" data-id="${i}">View chart</button></div>`;
    }).join('') : empty('No demo instruments match that search.');
  }
  const d = MK[mk][1], lo = Math.min(...d), hi2 = Math.max(...d);
  set('#mch', `<svg viewBox="0 0 300 120" style="width:100%;max-height:200px" role="img" aria-label="Sample chart for ${MK[mk][0]}"><polyline fill="none" stroke="#e0303d" stroke-width="2" points="${d.map((v, i) => (i * 300 / (d.length - 1)).toFixed(1) + ',' + (110 - (v - lo) / (hi2 - lo || 1) * 100).toFixed(1)).join(' ')}"/></svg>`);
  const mt = $('#mct');
  if (mt) mt.textContent = 'Chart: ' + MK[mk][0] + ' (demo)';
  const mn = $('#mn');
  if (mn && document.activeElement !== mn) mn.value = S.mnotes;
  const jl = $('#jl');
  if (jl) jl.innerHTML = S.journal.length ? S.journal.map(j => `<li class="it"><div class="g">${esc(j.t)}<br><small>${fmt(j.ts)}</small></div><button type="button" class="btn ghost sm" data-a="jdel" data-id="${j.id}">Delete</button></li>`).join('') : empty('No journal entries yet.');
}

function renderContent() {
  const box = $('#xl');
  if (!box) return;
  box.innerHTML = S.ideas.length ? S.ideas.map(x => `<li class="it"><div class="g"><span class="tag">${esc(x.k)}</span>${x.title ? ` <b>${esc(x.title)}</b>` : ''}<br>${esc(x.t)}${x.desc ? `<br><small>${esc(x.desc)}</small>` : ''}${x.tags ? `<div class="taglist">${esc(x.tags).split(/\s+/).filter(Boolean).map(t => `<span class="badge">${esc(t)}</span>`).join('')}</div>` : ''}${x.media ? `<br><small>Media: ${esc(x.media)}</small>` : ''}<br><small>${fmt(x.ts)}</small></div><button type="button" class="btn ghost sm" data-a="iedit" data-id="${x.id}">Edit</button><button type="button" class="btn ghost sm" data-a="imdel" data-id="${x.id}">Delete</button></li>`).join('') : empty('No saved content yet.');
}

function renderMemory() {
  const qv = (($('#ms') || {}).value || '').trim().toLowerCase();
  const has = s => !qv || String(s).toLowerCase().includes(qv);
  const mm = $('#mm');
  if (mm) mm.innerHTML = S.memory.filter(x => has(x.t)).length ? [...S.memory].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.ts - a.ts).filter(x => has(x.t)).map(x => `<li class="it"><div class="g">${esc(x.t)}${x.pinned ? ' <span class="badge on">Pinned</span>' : ''}<br><small>${fmt(x.ts)}</small></div><button type="button" class="btn ghost sm" data-a="mempin" data-id="${x.id}">${x.pinned ? 'Unpin' : 'Pin'}</button><button type="button" class="btn ghost sm" data-a="memedit" data-id="${x.id}">Edit</button><button type="button" class="btn ghost sm" data-a="memdel" data-id="${x.id}">Delete</button></li>`).join('') : empty(qv ? 'No memory facts match.' : 'No memory facts yet.');
  set('#mcat', [['Memory facts', S.memory.length], ['Conversations', S.archive.length + (S.chat.length ? 1 : 0)], ['Notes', S.notes.length], ['Research', S.research.length], ['Content ideas', S.ideas.length], ['Journal', S.journal.length]].map(c => `<div class="card"><b>${c[0]}</b><br><span class="mut">${c[1]} items</span></div>`).join(''));
  const mh = $('#mh');
  if (mh) {
    const rows = S.archive.filter(a => has((a.title || '') + ' ' + (a.m || []).map(x => x.t).join(' ')));
    mh.innerHTML = rows.length ? rows.map(a => `<li class="it"><div class="g"><b>${esc(a.title || (a.m[0] ? a.m[0].t.slice(0, 60) : 'Conversation'))}</b><br><small>${fmt(a.ts)} · ${(a.m || []).length} messages</small></div><button type="button" class="btn ghost sm" data-a="hview" data-id="${a.id}">View</button><button type="button" class="btn ghost sm" data-a="hdel" data-id="${a.id}">Delete</button></li>`).join('') : empty('No saved conversations.');
  }
  const mn2 = $('#mn2');
  if (mn2) mn2.innerHTML = S.notes.filter(n => has(n.t)).length ? S.notes.filter(n => has(n.t)).map(n => `<li class="it"><div class="g">${esc(n.t)}${n.pinned ? ' <span class="badge on">Pinned</span>' : ''}</div><button type="button" class="btn ghost sm" data-a="npin" data-id="${n.id}">${n.pinned ? 'Unpin' : 'Pin'}</button><button type="button" class="btn ghost sm" data-a="nedit" data-id="${n.id}">Edit</button><button type="button" class="btn ghost sm" data-a="ndel" data-id="${n.id}">Delete</button></li>`).join('') : empty('No notes.');
}

const PV_META = {
  gemini: 'Google Gemini · chat and summaries',
  openrouter: 'OpenRouter · multi-model routing',
  grok: 'Grok (xAI) · chat',
  openai: '[OI] · chat'
};

function providerStateLabel(p) {
  if (!p.configured) return 'Not configured';
  if (p.state === 'healthy') return 'Healthy';
  if (p.state === 'unhealthy') return 'Unhealthy';
  return 'Configured · not verified';
}

function renderProviders() {
  const box = $('#pv');
  if (!box) { renderConn(); return; }
  const s = ENGINE ? ENGINE.status() : ENGINE_STATUS;
  const rows = (s.providers || []).map(p => {
    const good = p.state === 'healthy';
    const bad = p.state === 'unhealthy';
    return `<div class="card"><div class="row"><span class="av" style="--s:36px;display:grid;place-items:center;font-weight:700">${esc((p.label || p.id)[0])}</span><h3 style="flex:1">${esc(p.label || p.id)}</h3><span class="badge ${good ? 'on' : bad ? 'warn' : ''}">${esc(providerStateLabel(p))}</span></div><p class="mut">${esc(PV_META[p.id] || 'AI provider')} · model: ${esc(p.model || 'default')} · keys: ${p.keyCount || 0}</p>${p.keyCount ? `<p class="mut small">Key masks: ${esc((p.keyMasks || []).join(', '))}</p>` : ''}${p.lastError ? `<p class="mut small">Last error: ${esc(p.lastError)}</p>` : ''}<div style="margin-top:8px"><button type="button" class="btn ghost sm" data-a="ptest" data-id="${esc(p.id)}">Test this provider</button><button type="button" class="btn ghost sm" data-a="pconfig" data-id="${esc(p.id)}">How to configure</button></div></div>`;
  }).join('');
  box.innerHTML = rows || '<p class="mut">Provider list unavailable. Start the secure server and reload.</p>';
  renderConn();
}

function storageBytes() {
  try { return new Blob([JSON.stringify(S)]).size; } catch (e) { return JSON.stringify(S).length; }
}

function cssSupports(prop) {
  try { return window.CSS && CSS.supports ? CSS.supports(prop) : false; } catch (e) { return false; }
}

function renderDiag() {
  const d = $('#diag');
  const store = $('#store');
  const bytes = storageBytes();
  const caps = [
    ['localStorage', (() => { try { localStorage.setItem('__j', '1'); localStorage.removeItem('__j'); return true; } catch (e) { return false; } })()],
    ['Speech recognition', !!SR],
    ['Speech synthesis', 'speechSynthesis' in window],
    ['Dialog element', typeof document.createElement('dialog').showModal === 'function'],
    ['Clipboard API', !!(navigator.clipboard && navigator.clipboard.writeText)],
    ['Container queries', cssSupports('container-type: inline-size')],
    ['Dynamic viewport (dvh)', cssSupports('height: 100dvh')],
    ['Online', navigator.onLine !== false]
  ];
  const rows = [
    ['Schema version', 'v' + VER],
    ['Layout mode', (() => { try { return localStorage.getItem('jarvis.view') || 'phone'; } catch (e) { return 'phone'; } })()],
    ['AI connection', CONN_LABEL[CONN.state] + ' (no provider configured)'],
    ['Premium', 'Not Active (no subscription)'],
    ['Stored data', (bytes / 1024).toFixed(1) + ' KB'],
    ['Last save', S.__saveError ? 'FAILED — ' + S.__saveError : 'OK'],
    ['Tasks / notes / chats', `${S.tasks.length} / ${S.notes.length} / ${S.chat.length + S.archive.length}`],
    ['Memory / research / ideas', `${S.memory.length} / ${S.research.length} / ${S.ideas.length}`]
  ];
  const capHtml = caps.map(c => `<div class="kv"><span>${esc(c[0])}</span><b class="${c[1] ? 'c-ok' : 'c-warn'}">${c[1] ? 'Supported' : 'Not available'}</b></div>`).join('');
  if (d) d.innerHTML = rows.map(r => `<div class="kv"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('') + capHtml;
  if (store) {
    store.innerHTML = `<div class="kv"><span>Local storage used</span><b>${(bytes / 1024).toFixed(1)} KB</b></div><div class="kv"><span>Backup</span><b>${S.__saveError ? 'Last save failed' : 'JSON export available'}</b></div><div class="kv"><span>Files</span><b>${files.length} selected (memory only)</b></div>`;
  }
}
function refresh() {
  const T = S.tasks, open = T.filter(t => !t.done), done = T.length - open.length, now = today();
  const pct = T.length ? Math.round(done / T.length * 100) : 0;

  const g = $('#greet');
  if (g) g.textContent = hi() ? 'Namaste. Main JARVIS hoon. Aaj kya plan karein?' : "Good day. I'm JARVIS. What shall we plan today?";
  clock();

  const qa = $('#qa');
  if (qa && !qa.children.length) qa.innerHTML = [['go', 'chat', 'chat', 'New Chat', 'c-r'], ['soon', 'video', 'play2', 'Create Video', 'c-r'], ['soon', 'image', 'image', 'Generate Image', 'c-b'], ['soon', 'web', 'globe', 'Research Web', 'c-b'], ['go', 'files', 'folder', 'Open Files', 'c-o'], ['menu', '', 'grid', 'More Tools', 'c-r']].map(a => `<button type="button" class="nb" data-a="${a[0]}" data-id="${a[1]}"><span class="${a[4]}">${ii(a[2] === 'play2' ? 'play' : a[2])}</span><span>${a[3]}</span></button>`).join('');

  const tm = t => `<li class="it"><div class="g"><b>${esc(t.t)}</b><br><small>${t.p}${t.d ? ' · ' + esc(t.d) : ''}${t.remind ? ' · ' + esc(t.remind) : ''}</small></div></li>`;
  set('#hT', list(ds().filter(t => !t.done && t.d && t.d <= now).slice(0, 4), tm) || empty(T.length ? 'Nothing due today.' : '<span class="c-r" style="opacity:.7">' + ic('check') + '</span><br>No tasks yet<br><small>Create your first task</small>'));
  set('#hU', list(ds().filter(t => !t.done && t.d && t.d > now).slice(0, 4), tm) || empty('No upcoming tasks.'));
  set('#chL', SIC + (S.set.serious ? '<span><b>Serious Mode</b><small>Activated</small></span>' : '<span><b>Normal Mode</b><small style="color:#bbb">Friendly</small></span>'));
  set('#chR', SHI(S.set.sharingan) + '<span><b>Sharingan</b><b style="font-size:3.3cqw;color:' + (S.set.sharingan ? '#ff5a1f' : '#999') + '">' + (S.set.sharingan ? 'ON' : 'OFF') + '</b></span>');
  { const vc = $('#vsc'); if (vc) vc.classList.toggle('normal', !S.set.serious); }

  set('#hk', `<div class="stat"><span class="si">${ii('check')}</span><div><small>Tasks</small><b>${done} / ${T.length}</b><small>Completed</small></div><span class="mb c-g"><i></i><i></i><i></i></span></div>
<div class="stat"><span class="si">${ii('bolt')}</span><div><small>Productivity</small><b>${pct}%</b><small>Overall</small></div><span class="mb c-b"><i></i><i></i><i></i></span></div>
<div class="stat"><span class="si">${ii('star')}</span><div><small>AI Status</small><b class="${connTextClass(CONN.state)}">${CONN_LABEL[CONN.state]}</b><small>${CONN.state === 'connected' ? esc((ENGINE_STATUS.providerLabel || CONN.provider || 'verified')) : 'No verified provider'}</small></div></div>
<div class="stat"><span class="si">${ii('crown')}</span><div><small>Premium</small><b class="c-mut">${PREMIUM.active ? 'Active' : 'Not Active'}</b><small>${PREMIUM.active ? 'Subscription verified' : 'No subscription'}</small></div></div>`);

  set('#hP', `<svg viewBox="0 0 36 36" role="img" aria-label="${pct}% complete"><circle cx="18" cy="18" r="15" fill="none" stroke="#26262b" stroke-width="4"/><circle cx="18" cy="18" r="15" fill="none" stroke="#ef3340" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(pct * 0.9425).toFixed(1)} 94.25" transform="rotate(-90 18 18)"/><text x="18" y="22.5" text-anchor="middle" style="font-size:9px">${pct}%</text></svg><p>${done} of ${T.length} tasks completed</p>`);
  set('#hL', list(S.log.slice(0, 4), l => `<li class="it"><div class="g">${esc(l.t)}<br><small>${fmt(l.ts)}</small></div></li>`) || empty('No activity yet.'));
  const rec = S.archive.slice(0, 3);
  set('#hC', rec.length ? rec.map(a => `<div class="convrow"><div class="g"><b>${esc(a.title || 'Conversation')}</b><br><small>${fmt(a.ts)} · ${(a.m || []).length} messages</small></div><button type="button" class="btn ghost sm" data-a="hview" data-id="${a.id}">View</button></div>`).join('') : (S.chat.length ? `<p>${S.chat.length} messages in the current chat</p><button type="button" class="btn ghost sm" data-a="go" data-id="chat">Open chat</button>` : empty('No conversations yet.')));
  set('#hS', `<p>Assistant engine: <span class="tag">${ENGINE ? 'Core engine loaded' : 'Unavailable'}</span></p><p>AI providers: <span class="tag">${CONN_LABEL[CONN.state]}</span></p><p>Premium: <span class="tag">${PREMIUM.active ? 'Active' : 'Not Active'}</span></p><p>Storage: <span class="tag">Local browser only</span></p><p>Live data, cloud sync, device control: <span class="tag">Planned</span></p>`);

  renderChat();
  renderConvs();

  set('#tp', `<p>${done} of ${T.length} tasks completed (${pct}%)</p><div class="bar"><i style="width:${pct}%"></i></div>`);
  const f = $('#tfl') ? $('#tfl').value : 'open';
  const tl = ds().filter(t => f === 'all' || (f === 'open' && !t.done) || (f === 'done' && t.done) || (f === 'overdue' && od(t)) || (f === 'today' && !t.done && t.d === now));
  set('#tl', tl.map(t => `<li class="it ${t.done ? 'done' : ''}"><input type="checkbox" ${t.done ? 'checked' : ''} data-a="tdone" data-id="${t.id}" aria-label="Completed"><div class="g"><b>${esc(t.t)}</b><br><small>${t.p} priority${t.d ? ' · due ' + esc(t.d) : ''}${t.remind ? ' · reminder ' + esc(t.remind) : ''}${od(t) ? ' · overdue' : ''}</small></div><button type="button" class="btn ghost sm" data-a="tedit" data-id="${t.id}">Edit</button><button type="button" class="btn ghost sm" data-a="tdel" data-id="${t.id}">Delete</button></li>`).join('') || empty('No tasks here.'));
  renderCalendar();
  renderGoals();
  renderNotes();

  const rq = $('#rt');
  if (rq && !rq.children.length) rq.innerHTML = ['Compare two study methods', 'Summarise a topic I know', 'Plan a weekly schedule', 'Basics of risk in markets'].map(x => `<button type="button" class="btn ghost sm" data-a="rtopic" data-id="${esc(x)}">${esc(x)}</button>`).join('');
  renderResearch();

  renderFiles();
  renderMarket();
  renderContent();
  renderMemory();
  renderProviders();

  $$('[data-s]').forEach(e => { const v = S.set[e.dataset.s]; if (e.type === 'checkbox') e.checked = !!v; else e.value = v; });
  $('#hav').innerHTML = av(36);
  const od2 = T.filter(od).length;
  $('#bell').innerHTML = ic('bell') + (od2 ? `<span style="position:absolute;top:6px;right:6px;background:var(--r);border-radius:9px;font-size:.65rem;min-width:16px;line-height:16px;text-align:center">${od2}</span>` : '');
  document.documentElement.dataset.theme = S.set.theme;
  const vs = $('#viewsel');
  if (vs) { try { vs.value = localStorage.getItem('jarvis.view') || 'phone'; } catch (e) { vs.value = 'phone'; } }
  document.body.classList.toggle('nomo', !S.set.motion);
  document.documentElement.lang = hi() ? 'hi' : 'en';
  renderDiag();
  renderConn();
}

function clock() {
  const e = $('#gtime');
  if (!e) return;
  const now = new Date();
  e.textContent = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ' · ' + now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const ENGINE_STATUS = { connection: 'disconnected', verified: false, provider: null, providerLabel: null, providers: [], configuredCount: 0, healthyCount: 0, lastError: null, checkedAt: 0 };
let lastStatusSig = '';

function syncConn(s) {
  if (!s) return;
  const map = { connected: 'connected', failed: 'failed', connecting: 'connecting', disconnected: 'disconnected' };
  CONN.state = map[s.connection] || 'disconnected';
  CONN.provider = s.provider || null;
  CONN.error = s.lastError || null;
  CONN.at = s.checkedAt || Date.now();
  Object.assign(ENGINE_STATUS, s);
  renderConn();
}

const ENGINE = (window.JARVIS_ENGINE && window.JARVIS_ENGINE.controller)
  ? window.JARVIS_ENGINE.controller.createController({
    getState: () => S,
    log: (ev, d) => { try { log(ev + (d && d.action ? ': ' + d.action : '')); } catch (e) {} },
    onStatus: s => {
      const sig = [s.connection, s.verified, s.provider, s.healthyCount, s.configuredCount].join('|');
      const changed = sig !== lastStatusSig;
      lastStatusSig = sig;
      syncConn(s);
      if (S.__booted && changed) refresh();
    },
    host: {
      addTask: ({ title, priority, due }) => {
        const t = { id: uid(), t: title, p: priority || 'medium', d: due || '', remind: '', done: false, ts: Date.now() };
        S.tasks.push(t); log('Task added via command: ' + title); trimState(); save(); refresh();
        return { id: t.id, title: t.t, priority: t.p, due: t.d };
      },
      completeTask: q => {
        const needle = String(q || '').toLowerCase();
        const t = S.tasks.filter(x => !x.done && x.t.toLowerCase().includes(needle)).pop();
        if (!t) return null;
        t.done = true; log('Task completed via command: ' + t.t); save(); refresh();
        return { id: t.id, t: t.t };
      },
      addNote: text => {
        const n = { id: uid(), t: text, pinned: false, ts: Date.now() };
        S.notes.unshift(n); log('Note added via command'); trimState(); save(); refresh();
        return { id: n.id };
      },
      addMemory: text => {
        const m = { id: uid(), t: text, pinned: false, ts: Date.now() };
        S.memory.unshift(m); log('Memory saved via explicit command'); trimState(); save(); refresh();
        return { id: m.id };
      },
      addResearch: q => {
        const r = { id: uid(), q, c: 'Command', src: '', n: '', b: false, ts: Date.now() };
        S.research.unshift(r); log('Research saved via command'); trimState(); save(); refresh();
        return { id: r.id };
      },
      go,
      openSearch: q => { openSearch(); const el = $('#sq'); if (el) { el.value = q; runSearch(q); } }
    }
  })
  : null;

function engineStatusText() {
  if (!ENGINE) return 'Engine unavailable';
  const s = ENGINE.status();
  if (s.connection === 'connected' && s.verified) return 'Connected · ' + (s.providerLabel || s.provider);
  if (s.connection === 'failed') return 'Connection Failed';
  return 'Not Connected';
}

function send(text) {
  text = String(text || '').trim();
  const e = $('#cerr');
  if (e) e.textContent = '';
  if (!text) { if (e) e.textContent = 'Type a message first.'; return Promise.resolve(null); }
  if (text.length > 4000) { if (e) e.textContent = 'Message is too long (max 4000 characters).'; return Promise.resolve(null); }
  if (!ENGINE) {
    if (e) e.textContent = 'The JARVIS engine failed to load. Reload the page.';
    return Promise.resolve(null);
  }
  const seq = chatSeq;
  S.chat.push({ id: uid(), r: 'u', t: text, ts: Date.now() });
  trimState(); save(); setState('processing'); refresh();
  return ENGINE.handle(text).then(res => {
    if (seq !== chatSeq) { setState('idle'); return null; }
    let reply, meta;
    if (res.kind === 'answer') {
      reply = res.text;
      meta = 'via ' + (res.providerLabel || res.provider || 'AI provider') + (res.model ? ' · ' + res.model : '');
    } else if (res.kind === 'command') {
      reply = res.text;
      meta = 'Local command · ' + res.action;
    } else {
      reply = 'Engine error: ' + ((res.error && res.error.message) || 'unknown error');
      meta = 'Engine · ' + ((res.error && res.error.code) || 'ERROR');
    }
    S.chat.push({ id: uid(), r: 'a', t: reply, ts: Date.now(), meta, err: res.kind === 'error' });
    trimState(); save(); setState('idle'); refresh();
    return reply;
  }, err => {
    if (seq !== chatSeq) { setState('idle'); return null; }
    S.chat.push({ id: uid(), r: 'a', t: 'Engine error: ' + ((err && err.message) || 'request failed'), ts: Date.now(), meta: 'Engine · ERROR', err: true });
    trimState(); save(); setState('idle'); refresh();
    return null;
  });
}

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;

function mstat(t) { const e = $('#mst'); if (e) e.textContent = 'Microphone: ' + t; }

function micStart() {
  const m = $('#vmsg');
  if (m) m.textContent = '';
  if (!SR) { if (m) m.textContent = 'Speech recognition is not supported in this browser. Use the text box below.'; mstat('unsupported'); return; }
  if (st === 'listening' || st === 'processing') return;
  try {
    rec = new SR();
    rec.lang = hi() ? 'hi-IN' : 'en-IN';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onstart = () => { setState('listening'); mstat('on (listening)'); };
    rec.onresult = ev => {
      let s = '';
      for (const r of ev.results) s += r[0].transcript;
      const tr = $('#vtr');
      if (tr) tr.textContent = s;
      if (ev.results[ev.results.length - 1].isFinal) { rec.stop(); voice(s); }
    };
    rec.onerror = ev => {
      setState('idle');
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        mstat('permission denied');
        if (m) m.textContent = 'Microphone permission was denied. Allow it in browser settings or use the text box.';
      } else if (ev.error === 'no-speech') {
        mstat('off'); if (m) m.textContent = 'No speech heard. Try again.';
      } else {
        mstat('off'); if (m) m.textContent = 'Voice error: ' + ev.error;
      }
    };
    rec.onend = () => { if (st === 'listening') setState('idle'); const e = $('#mst'); if (e && !/denied/.test(e.textContent)) mstat('off'); };
    rec.start();
  } catch (x) { if (m) m.textContent = 'Could not start the microphone.'; setState('idle'); }
}

function micStop() {
  try { rec && rec.stop(); } catch (e) {}
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  setState('idle');
  mstat('off');
}

function voice(t) {
  const tr = $('#vtr');
  if (tr) tr.textContent = t;
  send(t).then(r => {
    if (!r) return;
    const rp = $('#vrp');
    if (rp) rp.textContent = r;
    if (S.set.speak && 'speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(r);
      u.lang = hi() ? 'hi-IN' : 'en-IN';
      u.onstart = () => setState('speaking');
      u.onend = u.onerror = () => setState('idle');
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    }
  });
}

function openModal(d) {
  if (!d) return;
  if (typeof d.showModal === 'function') {
    try { d.showModal(); return; } catch (e) {}
  }
  d.setAttribute('open', '');
}

function closeModal(d) {
  if (!d) return;
  if (typeof d.close === 'function') { try { d.close(); return; } catch (e) {} }
  d.removeAttribute('open');
}

function dlg(title, body, ok, label) {
  const d = $('#dlg');
  if (!d) return;
  if (d.hasAttribute('open')) closeModal(d);
  lastFocus = document.activeElement;
  d.innerHTML = `<div class="dlgbody"><h3 id="dlgT">${esc(title)}</h3><div>${body}</div><div class="row" style="margin-top:12px;justify-content:flex-end">${ok ? `<button type="button" class="btn" id="dlgOk">${esc(label || 'Confirm')}</button>` : ''}<button type="button" class="btn ghost" id="dlgX">${ok ? 'Cancel' : 'Close'}</button></div></div>`;
  d.setAttribute('aria-labelledby', 'dlgT');
  const x = $('#dlgX', d);
  if (x) x.onclick = () => closeModal(d);
  const o = $('#dlgOk', d);
  if (o && ok) o.onclick = () => { if (ok(d) !== false) closeModal(d); };
  d.onclose = () => { if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} } };
  openModal(d);
  setTimeout(() => { const f = d.querySelector('input:not([type=hidden]),textarea,select,button'); if (f && f.focus) f.focus(); }, 30);
}

const sure = (m, fn) => dlg('Please confirm', '<p>' + esc(m) + '</p>', fn, 'Yes, delete');

function openSearch() {
  const d = $('#sdlg');
  if (!d) return;
  lastFocus = document.activeElement;
  const q = $('#sq');
  if (q) q.value = '';
  runSearch('');
  openModal(d);
  setTimeout(() => q && q.focus(), 30);
}

function closeSearch() {
  const d = $('#sdlg');
  if (d) closeModal(d);
}

function runSearch(qv) {
  const box = $('#sres');
  if (!box) return;
  qv = String(qv || '').trim().toLowerCase();
  if (qv.length < 2) { box.innerHTML = '<p class="mut small">Type at least 2 characters. Search runs only on data stored in this browser.</p>'; return; }
  const groups = [];
  const push = (g, sec, title, sub) => groups.push({ g, sec, title, sub });
  S.tasks.filter(t => (t.t + ' ' + (t.p || '')).toLowerCase().includes(qv)).slice(0, 5).forEach(t => push('Tasks', 'tasks', t.t, `${t.p} priority${t.d ? ' · due ' + t.d : ''}${t.done ? ' · completed' : ''}`));
  S.notes.filter(n => n.t.toLowerCase().includes(qv)).slice(0, 5).forEach(n => push('Notes', 'tasks', n.t.slice(0, 90), fmt(n.ts)));
  S.memory.filter(m => m.t.toLowerCase().includes(qv)).slice(0, 5).forEach(m => push('Memory', 'memory', m.t.slice(0, 90), fmt(m.ts)));
  S.research.filter(r => (r.q + ' ' + r.n + ' ' + (r.src || '')).toLowerCase().includes(qv)).slice(0, 5).forEach(r => push('Research', 'research', r.q, r.c + (r.src ? ' · ' + r.src : '')));
  S.ideas.filter(x => (x.t + ' ' + (x.title || '') + ' ' + (x.desc || '') + ' ' + (x.tags || '')).toLowerCase().includes(qv)).slice(0, 5).forEach(x => push('Content', 'content', x.title || x.t.slice(0, 90), x.k));
  S.journal.filter(j => j.t.toLowerCase().includes(qv)).slice(0, 5).forEach(j => push('Journal', 'market', j.t.slice(0, 90), fmt(j.ts)));
  S.chat.filter(m => m.t.toLowerCase().includes(qv)).slice(-5).forEach(m => push('Current chat', 'chat', m.t.slice(0, 90), m.r === 'u' ? 'You' : 'JARVIS'));
  S.archive.filter(a => ((a.title || '') + ' ' + (a.m || []).map(m => m.t).join(' ')).toLowerCase().includes(qv)).slice(0, 5).forEach(a => push('Saved conversations', 'chat', a.title || 'Conversation', fmt(a.ts)));
  if (!groups.length) { box.innerHTML = '<p class="mut small">No matches. Search covers local tasks, notes, memory, research, content, journal and chats only.</p>'; return; }
  let html = '', last = '';
  groups.forEach(x => {
    if (x.g !== last) { html += `<div class="sres-group">${esc(x.g)}</div>`; last = x.g; }
    html += `<button type="button" class="sr-item" data-a="sjump" data-id="${esc(x.sec)}">${esc(x.title)}<small>${esc(x.sub || '')}</small></button>`;
  });
  box.innerHTML = html;
}

function applyView() {
  let v = 'phone';
  try { v = localStorage.getItem('jarvis.view') || 'phone'; } catch (e) {}
  document.documentElement.classList.toggle('wide', v === 'wide');
  document.documentElement.dataset.view = v;
}

function exportData() {
  const out = Object.assign({}, S);
  delete out.__saveError;
  const data = JSON.stringify(out, null, 2);
  try {
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jarvis-ai-backup-' + today() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 1500);
    toast('Backup downloaded. Keep it somewhere safe.');
  } catch (e) {
    dlg('Backup JSON', '<p class="mut">Download is not available in this browser. Copy the JSON below and save it yourself.</p><textarea id="expjson" readonly style="min-height:220px">' + esc(data) + '</textarea>');
  }
}

function validateImport(d) {
  if (!d || typeof d !== 'object') return 'This file is not a JARVIS backup.';
  if (d.v !== 1 && d.v !== VER) return 'Unsupported backup version.';
  for (const k of ['tasks', 'notes', 'chat', 'archive', 'research', 'ideas', 'goals', 'memory', 'journal']) {
    if (d[k] !== undefined && !Array.isArray(d[k])) return 'Backup field "' + k + '" is invalid.';
  }
  return null;
}

function importData(d) {
  const err = validateImport(d);
  if (err) { toast(err, 1); return; }
  const m = migrate(d);
  if (!m) { toast('Unsupported backup version.', 1); return; }
  sure('Replace ALL local JARVIS data on this device with this backup?', () => {
    Object.assign(S, fresh());
    applyData(m);
    save();
    refresh();
    toast('Backup imported.');
  });
}

function calcRisk() {
  const er = $('#calcerr'), out = $('#cout');
  if (er) er.textContent = '';
  const num = id => { const e = $(id); return e ? parseFloat(e.value) : NaN; };
  const entry = num('#ce'), stop = num('#cs'), target = num('#ct'), capital = num('#cc'), riskPct = num('#cr');
  if (![entry, stop, target, capital, riskPct].every(v => isFinite(v) && v > 0)) { if (er) er.textContent = 'Enter positive numbers in every field.'; return; }
  if (entry === stop) { if (er) er.textContent = 'Entry and stop loss cannot be equal.'; return; }
  const riskPer = Math.abs(entry - stop), rewardPer = Math.abs(target - entry);
  if (!rewardPer) { if (er) er.textContent = 'Target must differ from entry.'; return; }
  const dir = target > entry ? 'Long' : 'Short';
  const riskAmount = capital * riskPct / 100;
  const qty = Math.floor(riskAmount / riskPer);
  const rr = rewardPer / riskPer;
  if (out) out.innerHTML = `<div class="kv"><span>Direction</span><b>${dir} (assumed from target vs entry)</b></div><div class="kv"><span>Risk per unit</span><b>${riskPer.toFixed(4)}</b></div><div class="kv"><span>Reward per unit</span><b>${rewardPer.toFixed(4)}</b></div><div class="kv"><span>Risk : reward</span><b>1 : ${rr.toFixed(2)}</b></div><div class="kv"><span>Max loss (risk %)</span><b>${riskAmount.toFixed(2)}</b></div><div class="kv"><span>Position size</span><b>${qty} units</b></div><div class="kv"><span>Potential gain</span><b>${(qty * rewardPer).toFixed(2)}</b></div><small class="mut">Educational calculation only. No fees, slippage or liquidity are included. Not financial advice.</small>`;
}
const A = {
  go: id => go(id),
  ser: () => { S.set.serious = !S.set.serious; save(); refresh(); },
  shar: () => { S.set.sharingan = !S.set.sharingan; save(); refresh(); },
  vstopsp: () => { try { speechSynthesis.cancel(); } catch (e) {} setState('idle'); },
  mic2: () => { go('voice'); micStart(); },
  menu: () => setDrawer(true),
  soon: id => {
    const t = { video: 'Create Video', image: 'Generate Image', web: 'Research Web', mode: 'Voice modes' }[id] || 'This feature';
    dlg('Coming soon', '<p><b>' + esc(t) + '</b> is a design preview in this prototype. It is not functional yet and needs a secure backend and a provider.</p>');
  },
  premium: () => dlg('Premium status', '<p>Premium: <b>Not Active</b>.</p><p class="mut">No subscription exists in Stage 1, so no premium claim is shown. A real subscription can only show Active after server-side verification in a future stage.</p>'),
  ctest: () => dlg('AI connection', `<p>Status: <b>${CONN_LABEL[CONN.state]}</b></p><p class="mut">Connected appears only after the secure server sends a real test request to a configured provider and receives a valid response. No key is stored in this page.</p>`),
  pstatus: () => { if (!ENGINE) { toast('Engine unavailable.', 1); return; } ENGINE.refreshStatus().then(s => { toast('Status: ' + s.connection + (s.provider ? ' · ' + s.provider : '')); refresh(); }, () => toast('Status check failed.', 1)); },
  ptest: id => {
    if (!ENGINE) { toast('Engine unavailable.', 1); return; }
    if (!window.JARVIS_ENGINE.api.available()) { toast('Start the secure server to test providers.', 1); return; }
    toast('Testing ' + (id || 'all providers') + '…');
    ENGINE.testProviders(id).then(r => {
      const ok = (r.tested || []).filter(x => x.ok).length;
      dlg('Provider test result', `<p><b>${ok}</b> of ${(r.tested || []).length} provider(s) returned a real response.</p>` + (r.tested || []).map(x => `<p><b>${esc(x.label || x.id)}</b>: ${x.ok ? '<span class="badge on">OK</span> ' + esc(x.model || '') : '<span class="badge warn">Failed</span> ' + esc(x.error || '')}</p>`).join('') + '<p class="mut small">Only a successful real response marks a provider healthy.</p>');
      refresh();
    }, err => { toast('Provider test failed: ' + ((err && err.message) || 'unknown'), 1); });
  },
  tdone: id => { const t = byId(S.tasks, id); if (t) { t.done = !t.done; log((t.done ? 'Completed: ' : 'Reopened: ') + t.t); save(); refresh(); } },
  tedit: id => {
    const t = byId(S.tasks, id);
    if (!t) return;
    dlg('Edit task', `<label class="fld"><span>Title</span><input id="et" maxlength="140" value="${esc(t.t)}"></label><label class="fld"><span>Priority</span><select id="ep">${['high', 'medium', 'low'].map(p => `<option ${p === t.p ? 'selected' : ''}>${p}</option>`).join('')}</select></label><label class="fld"><span>Due date</span><input type="date" id="ed" value="${esc(t.d || '')}"></label><label class="fld"><span>Reminder time (local only)</span><input type="time" id="erem" value="${esc(t.remind || '')}"></label>`, d => {
      const v = $('#et', d).value.trim();
      if (!v) { toast('Title cannot be empty.', 1); return false; }
      t.t = v; t.p = $('#ep', d).value; t.d = $('#ed', d).value; t.remind = $('#erem', d).value;
      log('Edited task: ' + v); save(); refresh();
    }, 'Save');
  },
  tdel: id => sure('Delete this task?', () => { S.tasks = S.tasks.filter(x => x.id !== id); save(); refresh(); }),
  npin: id => { const n = byId(S.notes, id); if (n) { n.pinned = !n.pinned; save(); refresh(); } },
  nedit: id => {
    const n = byId(S.notes, id);
    if (!n) return;
    dlg('Edit note', `<label class="fld"><span>Note</span><textarea id="ent" maxlength="2000">${esc(n.t)}</textarea></label>`, d => {
      const v = $('#ent', d).value.trim();
      if (!v) { toast('Note cannot be empty.', 1); return false; }
      n.t = v; save(); refresh();
    }, 'Save');
  },
  ndel: id => sure('Delete this note?', () => { S.notes = S.notes.filter(x => x.id !== id); save(); refresh(); }),
  rbook: id => { const r = byId(S.research, id); if (r) { r.b = !r.b; save(); refresh(); } },
  rdel: id => sure('Delete this saved research item?', () => { S.research = S.research.filter(x => x.id !== id); save(); refresh(); }),
  rtopic: id => { const e = $('#rq'); if (e) { e.value = id; e.focus(); } },
  fdel: i => { files.splice(+i, 1); refresh(); },
  fclear: () => { if (!files.length) return; sure('Clear the selected file list? Files are not uploaded anywhere.', () => { files = []; refresh(); }); },
  fdet: i => {
    const x = files[+i];
    if (!x) return;
    dlg('File details', `${x.preview ? `<img class="previewimg" alt="Preview of ${esc(x.name)}" src="${x.preview}">` : '<p class="warnbox">Preview is not available for this file type in Stage 1. Only image previews are generated, and only in memory.</p>'}<p>Name: ${esc(x.name)}</p><p>Type: ${esc(x.type || 'unknown')}</p><p>Size: ${x.size} bytes</p><p>Modified: ${x.lastModified ? fmt(x.lastModified) : 'unknown'}</p><p class="mut">Stays on this device. Nothing is uploaded. The list resets on reload.</p>`);
  },
  mk: i => { mk = +i; refresh(); },
  msave: () => { const e = $('#mn'); S.mnotes = e ? e.value.slice(0, 3000) : ''; save(); toast('Notes saved locally.'); },
  mdelw: n => { S.watchlist = S.watchlist.filter(x => x !== n); save(); refresh(); },
  wtoggle: n => { S.watchlist = S.watchlist.includes(n) ? S.watchlist.filter(x => x !== n) : S.watchlist.concat([n]); save(); refresh(); },
  jdel: id => { S.journal = S.journal.filter(x => x.id !== id); save(); refresh(); },
  ginc: id => { const g = byId(S.goals, id); if (g) { g.progress = clamp((Number(g.progress) || 0) + 1, 0, Number(g.target) || 1); save(); refresh(); } },
  gdec: id => { const g = byId(S.goals, id); if (g) { g.progress = clamp((Number(g.progress) || 0) - 1, 0, Number(g.target) || 1); save(); refresh(); } },
  gdel: id => sure('Delete this goal?', () => { S.goals = S.goals.filter(x => x.id !== id); save(); refresh(); }),
  mempin: id => { const m = byId(S.memory, id); if (m) { m.pinned = !m.pinned; save(); refresh(); } },
  memedit: id => {
    const m = byId(S.memory, id);
    if (!m) return;
    dlg('Edit memory', `<label class="fld"><span>Memory fact</span><textarea id="emem" maxlength="300">${esc(m.t)}</textarea></label>`, d => {
      const v = $('#emem', d).value.trim();
      if (!v) { toast('Memory cannot be empty.', 1); return false; }
      m.t = v; save(); refresh();
    }, 'Save');
  },
  memdel: id => sure('Delete this memory fact?', () => { S.memory = S.memory.filter(x => x.id !== id); save(); refresh(); }),
  iedit: id => {
    const x = byId(S.ideas, id);
    if (!x) return;
    dlg('Edit content item', `<label class="fld"><span>Type</span><select id="ext">${['Text idea', 'Script draft', 'Content plan', 'Social-media plan'].map(t => `<option ${t === x.k ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label class="fld"><span>Title</span><input id="extitle" maxlength="120" value="${esc(x.title || '')}"></label><label class="fld"><span>Idea / draft</span><textarea id="exi" maxlength="2000">${esc(x.t)}</textarea></label><label class="fld"><span>Description</span><textarea id="exdesc" maxlength="1000">${esc(x.desc || '')}</textarea></label><label class="fld"><span>Hashtags</span><input id="extags" maxlength="200" value="${esc(x.tags || '')}"></label><label class="fld"><span>Media plan</span><input id="exmedia" maxlength="200" value="${esc(x.media || '')}"></label>`, d => {
      const t = $('#exi', d).value.trim();
      if (!t) { toast('Write something first.', 1); return false; }
      x.k = $('#ext', d).value; x.title = $('#extitle', d).value.trim(); x.t = t; x.desc = $('#exdesc', d).value.trim(); x.tags = $('#extags', d).value.trim(); x.media = $('#exmedia', d).value.trim();
      save(); refresh();
    }, 'Save');
  },
  imdel: id => sure('Delete this content item?', () => { S.ideas = S.ideas.filter(x => x.id !== id); save(); refresh(); }),
  pconfig: name => {
    const s = ENGINE ? ENGINE.status() : ENGINE_STATUS;
    const p = (s.providers || []).find(x => x.id === name || x.label === name) || { id: name, label: name, configured: false };
    const env = String(p.id || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    dlg('How to configure ' + (p.label || p.id), `<p>Status: <b>${p.configured ? esc(providerStateLabel(p)) : 'Not configured'}</b> · keys: ${p.keyCount || 0}</p><p class="mut">Add the key on the server only, then restart the server and run a test:</p><pre style="white-space:pre-wrap">${esc(env + '_API_KEY=your-key')}\n${esc(env + '_MODEL=optional-model')}</pre><p class="mut small">This page never accepts or stores API keys. Nothing is sent from this screen.</p><button type="button" class="btn ghost sm" disabled>Save key in browser (not available)</button>`);
  },
  export: exportData,
  import: () => { const e = $('#imp'); if (e) e.click(); },
  wipe: () => sure('Delete ALL local JARVIS data on this device? This cannot be undone.', () => {
    try { localStorage.removeItem(KEY); localStorage.removeItem('jarvis.view'); } catch (e) {}
    Object.assign(S, fresh());
    files = [];
    chatSeq++;
    save();
    refresh();
    toast('All local data deleted.', 1);
  }),
  avreset: () => { S.avatar = null; save(); refresh(); },
  cpanel: () => {
    const p = $('#cpanel');
    if (!p) return;
    p.hidden = !p.hidden;
    const b = $('[data-a="cpanel"]');
    if (b) b.setAttribute('aria-expanded', String(!p.hidden));
    renderConvs();
  },
  cnew: () => {
    if (S.chat.length) {
      const title = (S.chat.find(m => m.r === 'u') || {}).t || 'Conversation';
      S.archive.unshift({ id: uid(), ts: Date.now(), title: String(title).slice(0, 60), m: S.chat });
      S.chat = [];
      log('Started new conversation');
    }
    chatSeq++;
    save(); refresh();
  },
  cclr: () => { if (!S.chat.length) return; sure('Clear the current conversation?', () => { S.chat = []; chatSeq++; save(); refresh(); }); },
  copen: id => {
    const a = byId(S.archive, id);
    if (!a) return;
    if (S.chat.length) {
      const title = (S.chat.find(m => m.r === 'u') || {}).t || 'Conversation';
      S.archive.unshift({ id: uid(), ts: Date.now(), title: String(title).slice(0, 60), m: S.chat });
    }
    S.archive = S.archive.filter(x => x.id !== id);
    S.chat = a.m || [];
    chatSeq++;
    save(); refresh();
    const p = $('#cpanel'); if (p) p.hidden = true;
  },
  cdel: id => sure('Delete this saved conversation?', () => { S.archive = S.archive.filter(x => x.id !== id); save(); refresh(); }),
  mcopy: id => {
    const m = byId(S.chat, id);
    if (!m) return;
    const done = () => toast('Message copied.');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(m.t).then(done, () => fallbackCopy(m.t, done));
      else fallbackCopy(m.t, done);
    } catch (e) { fallbackCopy(m.t, done); }
  },
  medit: id => {
    const m = byId(S.chat, id);
    if (!m || m.r !== 'u') return;
    dlg('Edit message', `<label class="fld"><span>Message</span><textarea id="em" maxlength="4000">${esc(m.t)}</textarea></label><p class="mut small">Saving removes the replies after this message and sends the edited message through the engine again.</p>`, d => {
      const v = $('#em', d).value.trim();
      if (!v) { toast('Message cannot be empty.', 1); return false; }
      const idx = S.chat.findIndex(x => x.id === id);
      if (idx < 0) return false;
      S.chat = S.chat.slice(0, idx);
      save(); refresh();
      send(v);
    }, 'Save & resend');
  },
  mdel: id => sure('Delete this message?', () => { S.chat = S.chat.filter(x => x.id !== id); save(); refresh(); }),
  cattach: () => dlg('Attachments', '<p>Attachments are <b>not available</b> in Stage 1. A file upload needs a secure backend, storage and validation. This button is intentionally disabled and sends nothing.</p>'),
  mic: () => micStart(),
  mstop: () => micStop(),
  hview: id => { const a = byId(S.archive, id); if (a) dlg('Conversation', (a.m || []).map(m => `<p><b>${m.r === 'u' ? 'You' : 'JARVIS'}:</b> ${esc(m.t)}</p>`).join('')); },
  hdel: id => sure('Delete this saved conversation?', () => { S.archive = S.archive.filter(x => x.id !== id); save(); refresh(); }),
  hclr: () => sure('Clear all saved conversations and the current chat?', () => { S.archive = []; S.chat = []; chatSeq++; save(); refresh(); }),
  calprev: () => { calOffset--; refresh(); },
  calnext: () => { calOffset++; refresh(); },
  caltoday: () => { calOffset = 0; calDay = null; refresh(); },
  calday: id => { calDay = calDay === id ? null : id; refresh(); },
  sjump: sec => { closeSearch(); go(sec); toast('Opened ' + sec + ' from search.'); }
};

function fallbackCopy(text, done) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand && document.execCommand('copy');
    ta.remove();
    if (ok) done();
    else dlg('Copy message', '<textarea readonly style="min-height:140px">' + esc(text) + '</textarea>');
  } catch (e) {
    dlg('Copy message', '<textarea readonly style="min-height:140px">' + esc(text) + '</textarea>');
  }
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (b && A[b.dataset.a]) {
    if (b.dataset.a !== 'go' && b.tagName === 'BUTTON' && b.type === 'submit') e.preventDefault();
    A[b.dataset.a](b.dataset.id);
  }
});

document.addEventListener('submit', e => {
  const id = e.target.id;
  if (!id) return;
  e.preventDefault();
  if (id === 'qc') {
    const v = $('#qci').value;
    if (!v.trim()) return;
    go('chat'); send(v); $('#qci').value = '';
  }
  if (id === 'cf') {
    const el = $('#ci'), v = el ? el.value : '';
    if (!v.trim()) { const er = $('#cerr'); if (er) er.textContent = 'Type a message first.'; return; }
    send(v); if (el) el.value = '';
  }
  if (id === 'vf') {
    const el = $('#vi'), v = el ? el.value.trim() : '';
    if (v) { voice(v); el.value = ''; }
  }
  if (id === 'tf') {
    const t = $('#tt').value.trim(), er = $('#terr');
    if (er) er.textContent = '';
    if (!t) { if (er) er.textContent = 'Enter a task title.'; return; }
    S.tasks.push({ id: uid(), t, p: $('#tpri').value, d: $('#td').value, remind: $('#trem').value, done: false, ts: Date.now() });
    log('Added task: ' + t);
    save();
    $('#tt').value = ''; $('#td').value = ''; $('#trem').value = '';
    refresh();
  }
  if (id === 'nf') {
    const el = $('#nt'), t = el ? el.value.trim() : '';
    if (!t) { toast('Write a note first.', 1); return; }
    S.notes.unshift({ id: uid(), t, pinned: false, ts: Date.now() });
    save(); el.value = ''; refresh();
  }
  if (id === 'rf') {
    const t = $('#rq').value.trim(), er = $('#rerr');
    if (er) er.textContent = '';
    if (!t) { if (er) er.textContent = 'Enter a research query.'; return; }
    S.research.unshift({ id: uid(), q: t, c: $('#rc').value, src: $('#rsrc').value.trim(), n: $('#rn').value.trim(), b: false, ts: Date.now() });
    log('Saved research: ' + t);
    save();
    $('#rq').value = ''; $('#rsrc').value = ''; $('#rn').value = '';
    refresh();
  }
  if (id === 'xf') {
    const t = $('#xi').value.trim(), er = $('#xerr');
    if (er) er.textContent = '';
    if (!t) { if (er) er.textContent = 'Write something first.'; return; }
    S.ideas.unshift({ id: uid(), k: $('#xt').value, t, title: $('#xtitle').value.trim(), desc: $('#xdesc').value.trim(), tags: $('#xtags').value.trim(), media: $('#xmedia').value.trim(), ts: Date.now() });
    save();
    $('#xi').value = ''; $('#xtitle').value = ''; $('#xdesc').value = ''; $('#xtags').value = ''; $('#xmedia').value = '';
    refresh();
  }
  if (id === 'gf') {
    const t = $('#gt').value.trim(), target = clamp(parseInt($('#gtarget').value, 10) || 0, 1, 1000), er = $('#gerr');
    if (er) er.textContent = '';
    if (!t) { if (er) er.textContent = 'Enter a goal title.'; return; }
    S.goals.push({ id: uid(), t, target, progress: 0, ts: Date.now() });
    save(); $('#gt').value = ''; refresh();
  }
  if (id === 'wf') {
    const n = $('#wi').value.trim();
    if (!n) return;
    if (S.watchlist.length >= 20) { toast('Watchlist limit is 20 items.', 1); return; }
    if (!S.watchlist.includes(n)) S.watchlist.push(n);
    save(); $('#wi').value = ''; refresh();
  }
  if (id === 'calc') calcRisk();
  if (id === 'jf') {
    const el = $('#ji'), t = el ? el.value.trim() : '';
    if (!t) return;
    S.journal.unshift({ id: uid(), t, ts: Date.now() });
    save(); el.value = ''; refresh();
  }
  if (id === 'memf') {
    const el = $('#mi'), t = el ? el.value.trim() : '', er = $('#memerr');
    if (er) er.textContent = '';
    if (!t) { if (er) er.textContent = 'Write a memory fact first.'; return; }
    S.memory.unshift({ id: uid(), t, pinned: false, ts: Date.now() });
    save(); el.value = ''; refresh();
  }
});

document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset && t.dataset.s) {
    S.set[t.dataset.s] = t.type === 'checkbox' ? t.checked : t.value;
    save(); refresh(); return;
  }
  if (t.id === 'tfl') { refresh(); return; }
  if (t.id === 'rbf') { renderResearch(); return; }
  if (t.id === 'viewsel') {
    try { localStorage.setItem('jarvis.view', t.value); } catch (e) {}
    applyView(); refresh();
    toast(t.value === 'wide' ? 'Desktop preview enabled.' : 'Phone-friendly layout enabled.');
    return;
  }
  if (t.id === 'fi') {
    const chosen = [...t.files].map(f => ({ name: f.name, type: f.type, size: f.size, lastModified: f.lastModified, preview: null }));
    files.push(...chosen);
    [...t.files].forEach((f, idx) => {
      if (f.type && f.type.indexOf('image/') === 0 && f.size <= 1000000) {
        const r = new FileReader();
        r.onload = () => { const item = chosen[idx]; if (item) { item.preview = r.result; renderFiles(); } };
        r.readAsDataURL(f);
      }
    });
    t.value = '';
    refresh();
    return;
  }
  if (t.id === 'avf') {
    const f = t.files[0], er = $('#averr');
    if (er) er.textContent = '';
    if (!f) return;
    if (!f.type.startsWith('image/')) { if (er) er.textContent = 'Choose an image file.'; return; }
    if (f.size > 400000) { if (er) er.textContent = 'Image is too large (max 400 KB).'; return; }
    const r = new FileReader();
    r.onload = () => { S.avatar = r.result; save(); refresh(); toast('Avatar saved locally.'); };
    r.onerror = () => { if (er) er.textContent = 'Could not read that file.'; };
    r.readAsDataURL(f);
    return;
  }
  if (t.id === 'imp') {
    const f = t.files[0];
    t.value = '';
    if (!f) return;
    if (f.size > 5000000) { toast('Backup file is too large (max 5 MB).', 1); return; }
    const r = new FileReader();
    r.onload = () => { try { importData(JSON.parse(r.result)); } catch (e) { toast('That file is not valid JSON.', 1); } };
    r.onerror = () => toast('Could not read that file.', 1);
    r.readAsText(f);
  }
});

document.addEventListener('input', e => {
  const id = e.target.id;
  if (id === 'sq') { const v = e.target.value; debounce(() => runSearch(v), 120); }
  if (id === 'cq') { chatQ = e.target.value; debounce(renderConvs, 120); }
  if (id === 'rs') debounce(renderResearch, 120);
  if (id === 'ms') debounce(renderMemory, 120);
  if (id === 'mq') { mktQ = e.target.value; debounce(renderMarket, 120); }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    setDrawer(false);
    closeSearch();
    const d = $('#dlg');
    if (d && d.hasAttribute('open')) closeModal(d);
  }
  if (e.key === 'Tab') {
    const d = $$('dialog').find(x => x.hasAttribute('open'));
    if (!d) return;
    const f = $$('button,input,select,textarea,a[href]', d).filter(x => !x.disabled);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  }
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.id === 'ci') {
    const form = $('#cf');
    if (form) form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  }
});

$('#scrim').onclick = () => setDrawer(false);
$('#menu').onclick = () => setDrawer(true);
$('#gear').onclick = () => go('settings');
$('#hav').onclick = () => go('settings');
$('#gsearch').onclick = openSearch;
$('#sdlgX').onclick = closeSearch;
$('#bell').onclick = () => {
  const o = S.tasks.filter(od);
  dlg('Notifications', o.length ? o.map(t => `<p>Overdue: <b>${esc(t.t)}</b> (due ${esc(t.d)})</p>`).join('') : '<p>No alerts. Only overdue tasks are shown here.</p>');
};

if (navigator.permissions && navigator.permissions.query) {
  navigator.permissions.query({ name: 'microphone' }).then(p => {
    const u = () => { const e = $('#mst'); if (e && st !== 'listening') e.textContent = 'Microphone permission: ' + p.state + '. It only turns on when you press the mic button.'; };
    u();
    p.onchange = u;
  }).catch(() => {});
}

let resizeT;
window.addEventListener('resize', () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => setDrawer(false), 150);
});

load();
build();
applyView();
setDrawer(false);
go('home');
clock();
setInterval(clock, 30000);
S.__booted = true;

if (ENGINE) {
  ENGINE.refreshStatus().then(() => refresh(), () => refresh());
  setInterval(() => { ENGINE.refreshStatus(); }, 45000);
}

window.JARVIS = {
  version: 'stage2-v1',
  state: S,
  connection: CONN,
  premium: PREMIUM,
  engine: ENGINE,
  engineStatus: () => (ENGINE ? ENGINE.status() : ENGINE_STATUS),
  go,
  send,
  refresh,
  setConn,
  getFiles: () => files,
  getView: () => { try { return localStorage.getItem('jarvis.view') || 'phone'; } catch (e) { return 'phone'; } }
};
