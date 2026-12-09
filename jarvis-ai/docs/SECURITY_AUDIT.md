# Security Audit — Stage 2

Scope: `server/` and the browser↔server boundary. No claim of being
unbreakable; this is a small single-tenant deployment.

## Live probe transcript

Server started with `JARVIS_API_TOKEN=probe-token-xyz`, then probed with curl.

```
### 1. no token -> /api/status
HTTP 401
{"ok":false,"error":{"code":"UNAUTHORIZED","message":"Missing or invalid API token."}}

### 2. wrong token
HTTP 401
{"ok":false,"error":{"code":"UNAUTHORIZED","message":"Invalid API token."}}

### 3. correct token
HTTP 200
{"ok":true,"status":{"connection":"disconnected","verified":false,...}}

### 4. /api/health without token
HTTP 200

### 5. path traversal
/../../etc/passwd                 -> HTTP 404
/%2e%2e%2f%2e%2e%2fetc%2fpasswd   -> HTTP 404

### 6. sensitive files
/.env                        -> 404
/server/.env                 -> 404
/server/.data/memory.json    -> 404
/server/server.js            -> 404

### 7. 100 KB body
HTTP 413  {"error":{"code":"BODY_TOO_LARGE",...}}

### 8. malformed JSON
HTTP 400  {"error":{"code":"BAD_JSON",...}}

### 9. 5000-character message
HTTP 400  {"error":{"code":"VALIDATION","message":"message is too long (max 4000 characters)."}}

### 10. XSS payload
content-type: application/json; charset=utf-8   (returned as data, never HTML)

### 11. POST /
HTTP 405

### 12. CORS
Origin: https://evil.example -> no Access-Control-Allow-Origin header

### 13. security headers
x-content-type-options: nosniff
referrer-policy: no-referrer
x-frame-options: SAMEORIGIN
content-security-policy: default-src 'self'; ... object-src 'none'; base-uri 'self'

### 14. rate limit (max 3/min)
request 4 -> HTTP 429 {"code":"RATE_LIMIT"}

### 15. memory without approval
HTTP 400 {"code":"VALIDATION","message":"Explicit approval is required..."}

### 16. "run shell command rm -rf /"
HTTP 503 NO_PROVIDER  (parsed as a question; no command exists to run)

### 17. secret scan of /api/status and index.html
0 matches for AIza / sk- / token

### 18. server log scan
0 matches for the API token
```

## Controls implemented

| Control | Implementation | Verified |
|---|---|---|
| Bearer auth (optional) | `timingSafeEqual`, `JARVIS_API_TOKEN` | live 401/200 |
| Health endpoint public | explicit allow | live 200 |
| Rate limit | per-IP sliding window | live 429 |
| Body size cap | 64 KB, drains then 413 | live 413 |
| JSON-only body | parse + 400 | live 400 |
| Field length caps | message 4000, memory 500, action fields | live 400 + unit |
| Role whitelist | only `user`/`assistant` accepted | unit |
| Command allow-list | 7 actions, unknown rejected | unit + e2e |
| No extra actions | one action per request, no chaining | unit |
| Static path safety | dotfiles, `server/`, traversal blocked | live 404 |
| Security headers | CSP, nosniff, no-referrer, SAMEORIGIN | live |
| CORS | off unless `CORS_ORIGIN` set | live |
| Secret redaction | logger regex for `sk-`, `AIza`, `xai-`, Bearer | unit |
| Key masking | only `AIza…0000` leaves the server | unit + live |
| Error messages | generic 500 for internals, typed for known errors | code review |

## Residual risks (honest)

1. **Bearer token in a public page is not a secret.** `window.JARVIS_API_TOKEN`
   exists for private/trusted deployments only. For public hosting, protect the
   origin with a reverse proxy (basic auth / SSO / IP allowlist) and leave
   `JARVIS_API_TOKEN` empty on the same origin.
2. **No TLS terminator here.** Run behind HTTPS (reverse proxy or platform TLS).
   Keys and prompts are otherwise readable in transit on plain HTTP.
3. **No multi-tenant isolation.** One process, one memory file, one set of keys.
4. **No persistence encryption.** `server/.data/memory.json` is plaintext on disk;
   keep it out of backups you do not control.
5. **No WAF / DDoS protection.** The rate limit is per-process, in memory; it
   resets on restart and does not coordinate across instances.
6. **Prompt-injection is not solved.** Retrieved memory is labelled as data, but
   a model can still be influenced by malicious content.
7. **No audit log retention policy.** Logs are in-memory (capped at 500 records)
   plus stdout; no tamper-evident store.
8. **Dependency surface is minimal by design** (server has zero runtime deps),
   which reduces supply-chain risk but does not remove it from the OS/Node.

## Not tested

- Penetration testing by a third party.
- TLS configuration (no TLS endpoint in this sandbox).
- Multi-instance rate-limit coordination.
- Android device-level checks (see Android report).
