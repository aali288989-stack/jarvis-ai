'use strict';

const SECRET_PATTERNS = [
  /\b(sk-[A-Za-z0-9_-]{12,})\b/g,
  /\b(AIza[0-9A-Za-z_-]{20,})\b/g,
  /\b(xai-[A-Za-z0-9_-]{12,})\b/g,
  /\b(Bearer\s+)[A-Za-z0-9._-]{12,}/gi
];

function redact(value) {
  let s = typeof value === 'string' ? value : JSON.stringify(value);
  for (const re of SECRET_PATTERNS) s = s.replace(re, (m, g1) => (g1 && /bearer/i.test(g1) ? g1 + '[redacted]' : '[redacted]'));
  return s;
}

function maskKey(key) {
  const s = String(key || '');
  if (!s) return '';
  if (s.length <= 8) return '****';
  return s.slice(0, 4) + '…' + s.slice(-4);
}

function createLogger(opts = {}) {
  const sink = opts.sink || ((line) => console.log(line));
  const records = [];
  function safeData(data) {
    if (data === undefined) return undefined;
    if (typeof data === 'string') return redact(data);
    try { return JSON.parse(redact(data)); } catch (e) { return redact(String(data)); }
  }
  function write(level, event, data) {
    const rec = { at: new Date().toISOString(), level, event, data: safeData(data) };
    records.push(rec);
    if (records.length > 500) records.shift();
    let line = `[${rec.at}] ${level.toUpperCase()} ${event}`;
    if (rec.data !== undefined) line += ' ' + JSON.stringify(rec.data);
    sink(line);
    return rec;
  }
  return {
    info: (event, data) => write('info', event, data),
    warn: (event, data) => write('warn', event, data),
    error: (event, data) => write('error', event, data),
    records: () => records.slice(),
    redact,
    maskKey
  };
}

module.exports = { createLogger, redact, maskKey };
