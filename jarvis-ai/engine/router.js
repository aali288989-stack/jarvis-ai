/* JARVIS Stage 2 — command router (client). Mirrors server/engine/commandRouter.js rules. */
(function (root) {
  'use strict';
  var E = root.JARVIS_ENGINE = root.JARVIS_ENGINE || {};

  var NAV = {
    home: ['home', 'dashboard', 'main'],
    chat: ['chat', 'conversation'],
    voice: ['voice', 'mic'],
    tasks: ['tasks', 'task', 'productivity', 'todo'],
    research: ['research'],
    files: ['files'],
    market: ['market', 'stocks'],
    content: ['content', 'studio'],
    memory: ['memory', 'history'],
    providers: ['providers', 'provider'],
    settings: ['settings', 'setting']
  };
  var LOOKUP = {};
  Object.keys(NAV).forEach(function (k) { NAV[k].forEach(function (w) { LOOKUP[w] = k; }); });

  var PRIORITY_RE = /\b(?:priority\s*[:=]?\s*(high|medium|low|urgent)|!(high|medium|low))\b/i;
  var DUE_RE = /\bdue\s*[:=]?\s*(\d{4}-\d{2}-\d{2})\b/i;

  function norm(t) { return String(t == null ? '' : t).replace(/\s+/g, ' ').trim(); }

  function stripPriority(text) {
    var priority = 'medium', m = text.match(PRIORITY_RE);
    if (m) {
      priority = String(m[1] || m[2] || 'medium').toLowerCase();
      if (priority === 'urgent') priority = 'high';
      text = norm(text.replace(m[0], ' '));
    }
    return { text: text, priority: priority };
  }
  function stripDue(text) {
    var due = '', m = text.match(DUE_RE);
    if (m) { due = m[1]; text = norm(text.replace(m[0], ' ')); }
    return { text: text, due: due };
  }

  function command(name, args, confidence) {
    return { kind: 'command', action: { name: name, args: args || {} }, confidence: confidence == null ? 0.9 : confidence };
  }
  function question() { return { kind: 'question' }; }

  function parse(input) {
    var text = norm(input);
    if (!text) return question();
    var m;

    if (/^[/!](?:cmd|command)\s+/i.test(text)) text = text.replace(/^[/!](?:cmd|command)\s+/i, '');
    if (/^\/(?:task|todo)\s+/i.test(text)) text = text.replace(/^\/(?:task|todo)\s+/i, 'add task ');

    m = text.match(/^(?:add|create|new)\s+(?:a\s+)?task\s*[:\-]?\s*(.+)$/i)
      || text.match(/^task\s+(?:add|create|banao|banaao)\s*(?:karo|kar|karein|करो|करें)?\s*[:\-]?\s*(.+)$/i)
      || text.match(/^todo\s*[:\-]\s*(.+)$/i)
      || text.match(/^(?:नया\s+)?(?:काम|टास्क)\s*(?:जोड़ो|जोड़ें|बनाओ|बनाएं)\s*[:\-]?\s*(.+)$/i)
      || text.match(/^(?:काम|टास्क)\s+(?:add|जोड़ो|जोड़ें)\s*(?:करो|करें)?\s*[:\-]?\s*(.+)$/i);
    if (m) {
      var title = norm(m[1]);
      var p = stripPriority(title); title = p.text;
      var d = stripDue(title); title = d.text;
      if (title) return command('task.add', { title: title.slice(0, 500), priority: p.priority, due: d.due });
      return question();
    }

    m = text.match(/^(?:complete|finish|done)\s+(?:the\s+)?task\s*[:\-]?\s*(.+)$/i)
      || text.match(/^task\s+(?:done|complete|finish|poora|pura)\s*(?:karo|kar|karein|करो|करें)?\s*[:\-]?\s*(.+)$/i)
      || text.match(/^(?:काम|टास्क)\s*(?:पूरा|पूर्ण|done)\s*(?:करो|करें)?\s*[:\-]?\s*(.+)$/i);
    if (m) { var q = norm(m[1]); if (q) return command('task.complete', { query: q.slice(0, 200) }); return question(); }

    m = text.match(/^(?:add\s+)?note\s*[:\-]?\s*(.+)$/i)
      || text.match(/^note\s+(?:likho|likhein|banao|save\s+karo)\s*[:\-]?\s*(.+)$/i)
      || text.match(/^(?:नोट|नोट्स)\s*(?:लिखो|लिखें|जोड़ो|सेव\s+करो)\s*[:\-]?\s*(.+)$/i);
    if (m) { var t = norm(m[1]); if (t) return command('note.add', { text: t.slice(0, 2000) }); return question(); }

    m = text.match(/^remember\s*[:\-]?\s+(.+)$/i)
      || text.match(/^(?:yaad\s+rakho|yaad\s+rakhna|yaad\s+rakhein)\s*[:\-]?\s*(.+)$/i)
      || text.match(/^(?:memory\s+(?:mein|me)\s+save\s+karo)\s*[:\-]?\s*(.+)$/i)
      || text.match(/^(?:याद\s+रखो|याद\s+रखें|मेमोरी\s+में\s+सेव\s+करो)\s*[:\-]?\s*(.+)$/i);
    if (m) { var mem = norm(m[1]); if (mem) return command('memory.add', { text: mem.slice(0, 500) }); return question(); }

    m = text.match(/^(?:save\s+research|research\s+save)\s*[:\-]\s*(.+)$/i)
      || text.match(/^(?:research|रिसर्च)\s*[:\-]\s*(.+)$/i);
    if (m) { var rq = norm(m[1]); if (rq) return command('research.add', { query: rq.slice(0, 1000) }); return question(); }

    m = text.match(/^(?:search|find|dhundo|khojo|खोजो|ढूंढो)\s+(?:for\s+)?(.+)$/i);
    if (m) { var sq = norm(m[1]); if (sq) return command('ui.search', { query: sq.slice(0, 200) }); }

    m = text.match(/^(?:open|show|go\s+to)\s+(.+)$/i);
    if (m) {
      var target = norm(m[1]).toLowerCase().replace(/[.!?]+$/, '');
      if (LOOKUP[target]) return command('ui.open', { section: LOOKUP[target] });
    }
    m = text.match(/^(.+?)\s+(?:kholo|khol|open\s+karo|खोलो|खोलें)$/i);
    if (m) {
      var target2 = norm(m[1]).toLowerCase();
      if (LOOKUP[target2]) return command('ui.open', { section: LOOKUP[target2] });
    }

    return question();
  }

  function detectLanguage(text) {
    var s = String(text || '');
    if (/[\u0900-\u097F]/.test(s)) return 'hi';
    if (/\b(kya|kaise|kaisa|hai|hain|nahi|nahin|karo|kar|karein|mujhe|mera|meri|tum|aap|karne|batao|bata|kholo|dhundo|yaad|rakho|kaam|naya|acha|theek|haan|kyun|kyu)\b/i.test(s)) return 'hinglish';
    return 'en';
  }

  E.router = { parse: parse, detectLanguage: detectLanguage, NAV: NAV };
})(typeof window !== 'undefined' ? window : globalThis);
