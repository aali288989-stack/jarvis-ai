'use strict';

const crypto = require('crypto');
const { AuthError, ValidationError, RateLimitError } = require('../lib/errors');

function clean(value, max) {
  const s = String(value === undefined || value === null ? '' : value)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .trim();
  return max ? s.slice(0, max) : s;
}

function createSecurityManager(env = {}) {
  const token = String(env.JARVIS_API_TOKEN || '');
  const windowMs = Math.max(1000, parseInt(env.RATE_LIMIT_WINDOW_MS, 10) || 60000);
  const max = Math.max(1, parseInt(env.RATE_LIMIT_MAX, 10) || 60);
  const buckets = new Map();

  function checkRate(ip) {
    const now = Date.now();
    const key = ip || 'unknown';
    let b = buckets.get(key);
    if (!b || now - b.start >= windowMs) { b = { start: now, count: 0 }; buckets.set(key, b); }
    b.count += 1;
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) if (now - v.start >= windowMs) buckets.delete(k);
    }
    if (b.count > max) throw new RateLimitError('Rate limit exceeded (' + max + ' requests per ' + Math.round(windowMs / 1000) + 's).');
    return { remaining: Math.max(0, max - b.count), resetAt: b.start + windowMs };
  }

  function authorize(req, path) {
    if (!token) return true;
    if (path === '/api/health') return true;
    const header = String(req.headers.authorization || '');
    const m = /^Bearer\s+(.+)$/i.exec(header);
    if (!m) throw new AuthError();
    const a = Buffer.from(m[1]);
    const b = Buffer.from(token);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new AuthError('Invalid API token.');
    return true;
  }

  function validateChatPayload(body) {
    if (!body || typeof body !== 'object') throw new ValidationError('JSON body required.');
    const rawMessage = clean(body.message, 0);
    if (!rawMessage) throw new ValidationError('message is required (1-4000 characters).');
    if (rawMessage.length > 4000) throw new ValidationError('message is too long (max 4000 characters).');
    const message = rawMessage;
    let history = [];
    if (Array.isArray(body.history)) {
      history = body.history.slice(-20).map(m => {
        const role = m && m.role === 'assistant' ? 'assistant' : m && m.role === 'user' ? 'user' : null;
        if (!role) return null;
        const text = clean(m.text || m.content, 4000);
        return text ? { role, text } : null;
      }).filter(Boolean);
    }
    let memory = [];
    if (Array.isArray(body.memory)) {
      memory = body.memory.slice(0, 50).map(x => {
        if (typeof x === 'string') return clean(x, 500);
        return x && typeof x === 'object' ? clean(x.text || x.t, 500) : '';
      }).filter(Boolean);
    }
    return { message, history, memory };
  }

  function validateMemoryPayload(body) {
    if (!body || typeof body !== 'object') throw new ValidationError('JSON body required.');
    if (body.approved !== true) throw new ValidationError('Explicit approval is required to store memory (approved: true).');
    const text = clean(body.text, 0);
    if (!text) throw new ValidationError('Memory text is required (max 500 characters).');
    if (text.length > 500) throw new ValidationError('Memory text is too long (max 500 characters).');
    return { text, approved: true };
  }

  function validateTestPayload(body) {
    if (body === undefined || body === null) return {};
    if (typeof body !== 'object') throw new ValidationError('JSON body required.');
    return { provider: body.provider ? clean(body.provider, 40).toLowerCase() : undefined };
  }

  function clientIp(req, trustProxy) {
    if (trustProxy) {
      const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
      if (xf) return xf;
    }
    return (req.socket && req.socket.remoteAddress) || 'unknown';
  }

  return {
    authorize,
    checkRate,
    validateChatPayload,
    validateMemoryPayload,
    validateTestPayload,
    clientIp,
    limits: { windowMs, max },
    tokenRequired: !!token
  };
}

module.exports = { createSecurityManager, clean };
