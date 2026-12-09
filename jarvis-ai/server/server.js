'use strict';

const http = require('http');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { URL } = require('url');

const { loadEnv } = require('./lib/env');
const { createLogger, redact } = require('./lib/logger');
const { AppError } = require('./lib/errors');
const { createSecurityManager } = require('./security/securityManager');
const { createProviderManager } = require('./ai/providerManager');
const { createMemoryManager } = require('./engine/memoryManager');
const { createAIController } = require('./engine/controller');

const ROOT = path.resolve(__dirname, '..');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
};

function sendJson(res, status, body, extraHeaders) {
  const data = JSON.stringify(body);
  res.writeHead(status, Object.assign({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store'
  }, extraHeaders || {}));
  res.end(data);
}

function readBody(req, limit = 65536) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooBig = false;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > limit) {
        tooBig = true;
        if (size > limit * 8) { req.destroy(); }
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooBig) return reject(new AppError('BODY_TOO_LARGE', 'Request body is too large (max ' + limit + ' bytes).', 413));
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (e) { reject(new AppError('BAD_JSON', 'Request body must be valid JSON.', 400)); }
    });
    req.on('error', err => {
      if (!tooBig) reject(err);
    });
  });
}

function safeStaticPath(root, pathname) {
  let p = decodeURIComponent(pathname);
  if (p === '/' || p === '') p = '/index.html';
  const rel = p.replace(/^\/+/, '');
  if (!rel || rel.includes('\0')) return null;
  if (rel.startsWith('.') || rel.split('/').some(seg => seg.startsWith('.'))) return null;
  if (rel.startsWith('server/') || rel === 'server') return null;
  const full = path.resolve(root, rel);
  if (!full.startsWith(root + path.sep) && full !== root) return null;
  return full;
}

function createServer(opts = {}) {
  const env = opts.env || loadEnv();
  const logger = opts.logger || createLogger({ sink: line => console.log(line) });
  const providerManager = opts.providerManager || createProviderManager({ env, logger });
  const memoryManager = opts.memoryManager || createMemoryManager({ file: env.JARVIS_MEMORY_FILE || path.join(__dirname, '.data', 'memory.json') });
  const security = opts.security || createSecurityManager(env);
  const controller = opts.controller || createAIController({ providerManager, logger, memoryManager });
  const root = path.resolve(opts.root || ROOT);
  const trustProxy = String(env.TRUST_PROXY || '').toLowerCase() === 'true';
  const cors = String(env.CORS_ORIGIN || '').trim();

  function corsHeaders(req) {
    if (!cors) return {};
    const origin = req.headers.origin || '';
    if (cors !== '*' && origin !== cors) return {};
    return {
      'access-control-allow-origin': cors === '*' ? '*' : origin,
      'access-control-allow-methods': 'GET,POST,DELETE,OPTIONS',
      'access-control-allow-headers': 'content-type,authorization',
      'access-control-max-age': '600'
    };
  }

  function securityHeaders(extra) {
    return Object.assign({
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'x-frame-options': 'SAMEORIGIN',
      'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'"
    }, extra || {});
  }

  async function handleApi(req, res, url) {
    const pathname = url.pathname;
    security.authorize(req, pathname);
    security.checkRate(security.clientIp(req, trustProxy));

    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, service: 'jarvis-core', version: 'stage2-v1', time: new Date().toISOString() });
    }
    if (pathname === '/api/status' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, status: providerManager.status() });
    }
    if (pathname === '/api/providers' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, providers: providerManager.listProviders(), security: { tokenRequired: security.tokenRequired, rateLimit: security.limits } });
    }
    if (pathname === '/api/providers/test' && req.method === 'POST') {
      const body = await readBody(req);
      const { provider } = security.validateTestPayload(body);
      const out = await providerManager.test(provider);
      return sendJson(res, 200, { ok: true, tested: out.results, status: out.status });
    }
    if (pathname === '/api/tools' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, tools: controller.tools() });
    }
    if (pathname === '/api/chat' && req.method === 'POST') {
      const body = await readBody(req);
      const clean = security.validateChatPayload(body);
      const out = await controller.chat(clean);
      return sendJson(res, 200, { ok: true, response: out, providerStatus: providerManager.status() });
    }
    if (pathname === '/api/memory' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, memory: await memoryManager.list() });
    }
    if (pathname === '/api/memory' && req.method === 'POST') {
      const body = await readBody(req);
      const clean = security.validateMemoryPayload(body);
      const entry = await controller.addMemory(clean.text);
      return sendJson(res, 200, { ok: true, entry });
    }
    if (pathname.startsWith('/api/memory/') && req.method === 'DELETE') {
      const id = pathname.slice('/api/memory/'.length);
      if (!/^[A-Za-z0-9-]{1,80}$/.test(id)) throw new AppError('VALIDATION', 'Invalid memory id.', 400);
      const removed = await memoryManager.remove(id);
      return sendJson(res, removed ? 200 : 404, { ok: removed, removed });
    }

    return sendJson(res, 404, { ok: false, error: { code: 'NOT_FOUND', message: 'Unknown API route.' } });
  }

  async function handleStatic(req, res, url) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, securityHeaders({ allow: 'GET,HEAD' }));
      return res.end('Method Not Allowed');
    }
    const full = safeStaticPath(root, url.pathname);
    if (!full) { res.writeHead(404, securityHeaders()); return res.end('Not found'); }
    try {
      const st = await fsp.stat(full);
      if (!st.isFile()) { res.writeHead(404, securityHeaders()); return res.end('Not found'); }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, securityHeaders({
        'content-type': MIME[ext] || 'application/octet-stream',
        'content-length': st.size,
        'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=300'
      }));
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(full).pipe(res);
    } catch (e) {
      res.writeHead(404, securityHeaders());
      res.end('Not found');
    }
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
    const extra = corsHeaders(req);
    if (req.method === 'OPTIONS' && cors) { res.writeHead(204, Object.assign(securityHeaders(), extra)); return res.end(); }
    try {
      if (url.pathname.startsWith('/api/')) {
        await handleApi(req, res, url);
      } else {
        await handleStatic(req, res, url);
      }
    } catch (err) {
      const status = err && err.status && Number.isInteger(err.status) ? err.status : 500;
      const code = err && err.code ? err.code : 'INTERNAL';
      const message = status >= 500 && code === 'INTERNAL' ? 'Internal server error.' : (err && err.message) || 'Request failed.';
      logger.error('request.failed', { path: url.pathname, code, status, message: redact(message) });
      if (!res.headersSent) sendJson(res, status, { ok: false, error: { code, message: redact(message), details: err && err.details ? JSON.parse(redact(err.details)) : undefined } }, extra);
      else res.end();
    }
  });

  server.on('clientError', (err, socket) => { try { socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'); } catch (e) {} });

  return { server, providerManager, memoryManager, security, controller, logger };
}

function start() {
  const env = loadEnv();
  const logger = createLogger({ sink: line => console.log(line) });
  const built = createServer({ env, logger });
  const port = parseInt(env.PORT, 10) || 4100;
  const host = env.HOST || '127.0.0.1';
  built.server.listen(port, host, () => {
    const status = built.providerManager.status();
    logger.info('server.started', {
      url: 'http://' + host + ':' + port,
      providersConfigured: status.configuredCount,
      totalKeys: status.totalKeys,
      connection: status.connection,
      tokenRequired: built.security.tokenRequired
    });
    if (!status.configuredCount) logger.warn('providers.none', 'No provider API keys configured. AI questions will return an honest error until server env keys are set.');
  });
  const shutdown = () => built.server.close(() => process.exit(0));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  return built;
}

if (require.main === module) start();

module.exports = { createServer, start, safeStaticPath, readBody };
