'use strict';

const NAV_WORDS = {
  home: ['home', 'dashboard', 'main', 'होम', 'डैशबोर्ड'],
  chat: ['chat', 'conversation', 'चैट', 'बातचीत'],
  voice: ['voice', 'mic', 'वॉइस', 'आवाज़', 'माइक'],
  tasks: ['tasks', 'task', 'productivity', 'todo', 'कार्य', 'काम', 'टास्क'],
  research: ['research', 'रिसर्च', 'शोध'],
  files: ['files', 'फाइल', 'फाइलें'],
  market: ['market', 'stocks', 'मार्केट', 'बाज़ार'],
  content: ['content', 'studio', 'कंटेंट'],
  memory: ['memory', 'history', 'मेमोरी', 'याद'],
  providers: ['providers', 'provider', 'प्रोवाइडर'],
  settings: ['settings', 'setting', 'सेटिंग', 'सेटिंग्स']
};

const NAV_LOOKUP = (() => {
  const map = {};
  for (const [key, words] of Object.entries(NAV_WORDS)) for (const w of words) map[w] = key;
  return map;
})();

const PRIORITY_RE = /\b(?:priority\s*[:=]?\s*(high|medium|low|urgent)|!(high|medium|low))\b/i;
const DUE_RE = /\bdue\s*[:=]?\s*(\d{4}-\d{2}-\d{2})\b/i;

function norm(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function stripPriority(text) {
  let priority = 'medium';
  const m = text.match(PRIORITY_RE);
  if (m) {
    priority = (m[1] || m[2] || 'medium').toLowerCase();
    if (priority === 'urgent') priority = 'high';
    text = text.replace(m[0], ' ').replace(/\s+/g, ' ').trim();
  }
  return { text, priority };
}

function stripDue(text) {
  let due = '';
  const m = text.match(DUE_RE);
  if (m) { due = m[1]; text = text.replace(m[0], ' ').replace(/\s+/g, ' ').trim(); }
  return { text, due };
}

function command(name, args, confidence) {
  return { kind: 'command', action: { name, args: args || {} }, confidence: confidence === undefined ? 0.9 : confidence };
}

function question() { return { kind: 'question' }; }

function parseCommand(input) {
  let text = norm(input);
  if (!text) return question();

  if (/^[/!](?:cmd|command)\s+/i.test(text)) text = text.replace(/^[/!](?:cmd|command)\s+/i, '');
  if (/^\/(?:task|todo)\s+/i.test(text)) text = text.replace(/^\/(?:task|todo)\s+/i, 'add task ');

  let m;

  // task.add
  m = text.match(/^(?:add|create|new)\s+(?:a\s+)?task\s*[:\-]?\s*(.+)$/i)
    || text.match(/^(?:add|create|new)\s+task\s*[:\-]?\s*(.+)$/i)
    || text.match(/^task\s+(?:add|create|banao|banaao)\s*(?:karo|kar|karein|करो|करें)?\s*[:\-]?\s*(.+)$/i)
    || text.match(/^todo\s*[:\-]\s*(.+)$/i)
    || text.match(/^(?:नया\s+)?(?:काम|टास्क)\s*(?:जोड़ो|जोड़ें|बनाओ|बनाएं)\s*[:\-]?\s*(.+)$/i)
    || text.match(/^(?:काम|टास्क)\s+(?:add|जोड़ो|जोड़ें)\s*(?:करो|करें)?\s*[:\-]?\s*(.+)$/i);
  if (m) {
    let title = norm(m[1]);
    const p = stripPriority(title); title = p.text;
    const d = stripDue(title); title = d.text;
    if (title) return command('task.add', { title: title.slice(0, 500), priority: p.priority, due: d.due });
    return question();
  }

  // task.complete
  m = text.match(/^(?:complete|finish|done)\s+(?:the\s+)?task\s*[:\-]?\s*(.+)$/i)
    || text.match(/^task\s+(?:done|complete|finish|poora|pura)\s*(?:karo|kar|karein|करो|करें)?\s*[:\-]?\s*(.+)$/i)
    || text.match(/^(?:काम|टास्क)\s*(?:पूरा|पूर्ण|done)\s*(?:करो|करें)?\s*[:\-]?\s*(.+)$/i);
  if (m) {
    const q = norm(m[1]);
    if (q) return command('task.complete', { query: q.slice(0, 200) });
    return question();
  }

  // note.add
  m = text.match(/^(?:add\s+)?note\s*[:\-]?\s*(.+)$/i)
    || text.match(/^note\s+(?:likho|likhein|banao|save\s+karo)\s*[:\-]?\s*(.+)$/i)
    || text.match(/^(?:नोट|नोट्स)\s*(?:लिखो|लिखें|जोड़ो|सेव\s+करो)\s*[:\-]?\s*(.+)$/i);
  if (m) {
    const t = norm(m[1]);
    if (t) return command('note.add', { text: t.slice(0, 2000) });
    return question();
  }

  // memory.add (explicit remember only)
  m = text.match(/^remember\s*[:\-]?\s+(.+)$/i)
    || text.match(/^(?:yaad\s+rakho|yaad\s+rakhna|yaad\s+rakhein)\s*[:\-]?\s*(.+)$/i)
    || text.match(/^(?:memory\s+(?:mein|me)\s+save\s+karo)\s*[:\-]?\s*(.+)$/i)
    || text.match(/^(?:याद\s+रखो|याद\s+रखें|मेमोरी\s+में\s+सेव\s+करो)\s*[:\-]?\s*(.+)$/i);
  if (m) {
    const t = norm(m[1]);
    if (t) return command('memory.add', { text: t.slice(0, 500) });
    return question();
  }

  // research.add
  m = text.match(/^(?:save\s+research|research\s+save)\s*[:\-]\s*(.+)$/i)
    || text.match(/^(?:research|रिसर्च)\s*[:\-]\s*(.+)$/i);
  if (m) {
    const q = norm(m[1]);
    if (q) return command('research.add', { query: q.slice(0, 1000) });
    return question();
  }

  // ui.search
  m = text.match(/^(?:search|find|dhundo|khojo|खोजो|ढूंढो)\s+(?:for\s+)?(.+)$/i);
  if (m) {
    const q = norm(m[1]);
    if (q) return command('ui.search', { query: q.slice(0, 200) });
  }

  // ui.open
  m = text.match(/^(?:open|show|go\s+to)\s+(.+)$/i);
  if (m) {
    const target = norm(m[1]).toLowerCase().replace(/[.!?]+$/, '');
    if (NAV_LOOKUP[target]) return command('ui.open', { section: NAV_LOOKUP[target] });
  }
  m = text.match(/^(.+?)\s+(?:kholo|khol|open\s+karo|खोलो|खोलें)$/i);
  if (m) {
    const target = norm(m[1]).toLowerCase();
    if (NAV_LOOKUP[target]) return command('ui.open', { section: NAV_LOOKUP[target] });
  }

  return question();
}

function detectLanguage(text) {
  const s = String(text || '');
  if (/[\u0900-\u097F]/.test(s)) return 'hi';
  const hinglish = /\b(kya|kaise|kaisa|hai|hain|nahi|nahin|karo|kar|karein|mujhe|mera|meri|tum|aap|karne|batao|bata|kholo|dhundo|yaad|rakho|kaam|naya|acha|theek|haan|kyun|kyu)\b/i;
  if (hinglish.test(s)) return 'hinglish';
  return 'en';
}

module.exports = { parseCommand, detectLanguage, NAV_LOOKUP };
