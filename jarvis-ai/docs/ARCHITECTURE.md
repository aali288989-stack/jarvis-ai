# JARVIS AI — Stage 2 Core Engine Architecture

## Shape

```
Browser (existing Stage 1 UI, unchanged design)
  engine/errors.js      error normalisation
  engine/api.js         fetch client (no keys, same-origin)
  engine/router.js      command intent parser (EN / Hinglish / Hindi)
  engine/executor.js    allow-listed local action executor
  engine/context.js     conversation window builder
  engine/memory.js      approved-memory bridge
  engine/tools.js       tool registry view
  engine/controller.js  orchestration: command authority, chat, status
  script.js             UI; calls ENGINE.handle()

        │  HTTP (JSON, same origin)
        ▼

Node server (server/, zero runtime dependencies)
  server.js                     HTTP + routing + static + security headers
  lib/env.js                    .env loading, multi-key splitting
  lib/logger.js                 structured log + secret redaction
  lib/errors.js                 typed errors
  security/securityManager.js   bearer auth, rate limit, input validation
  ai/providerManager.js         priority, multi-key, fallback, retry, health
  ai/http.js                    timeouts, status classification
  ai/adapters/{gemini,openrouter,grok,openai}.js
  engine/commandRouter.js       server-side intent parsing (authority check)
  engine/executor.js            action allow-list validation
  engine/contextManager.js      persona, memory retrieval, history budget
  engine/memoryManager.js       explicit-approval persistent memory store
  engine/controller.js          chat orchestration
  tools/registry.js             capability + honest status
```

## Data flow

1. User sends a message.
2. `engine/router.js` classifies it:
   - **command** → validated against the allow-list and executed **locally** by
     `engine/executor.js`. Only the requested action runs.
   - **question** → sent to `POST /api/chat` with recent history and
     user-approved memory facts.
3. The server re-parses the message (authority), then either returns a validated
   action or calls the provider manager.
4. Provider manager tries providers in `AI_PROVIDER_PRIORITY`, rotating keys,
   retrying transient failures, falling back on quota/auth failure.
5. On success it returns the real provider text plus provider/model metadata.
   On total failure it returns `NO_PROVIDER` — the UI shows an error, never a
   fabricated answer.
6. `GET /api/status` is polled; `Connected` is shown only when a provider has
   passed a real test response (`verified: true`).

## Security model

- Keys exist only in server environment variables; the browser has no key
  field and receives only masked keys (`AIza…0000`).
- Optional bearer token (`JARVIS_API_TOKEN`) compared with `timingSafeEqual`.
- Per-IP sliding-window rate limit.
- Body size cap (64 KB), JSON-only, field length caps, role whitelist.
- Action allow-list on both client and server; unknown actions rejected.
- Static file serving blocks dotfiles, `server/`, and path traversal.
- CSP, `nosniff`, `no-referrer`, `SAMEORIGIN`.
- Logs redact `sk-`, `AIza`, `xai-` and bearer tokens.
- Honest limitation: this is not claimed to be unbreakable; no WAF, no
  multi-tenant isolation, no encrypted-at-rest store.

## Status semantics

| Layer | Value | Meaning |
|---|---|---|
| server | `disconnected` | no provider verified |
| server | `failed` | every configured provider failed its last attempt |
| server | `connected` | at least one provider verified within 10 min |
| UI header | Not Connected / Connecting… / Connected / Connection Failed | mirrors server, `Connected` requires `verified` |

## Extension points

- Add a provider: implement `buildRequest`/`parseResponse`, register in
  `providerManager.ADAPTERS`, add env keys.
- Add a command: add to both routers, add an allow-list entry in both
  executors, add a host function in `script.js`.
- Add a tool: register in `server/tools/registry.js` with honest status.

## Known limitations

- Live web research, automation and third-party integrations are **not
  implemented** (registry says `pending`).
- Voice relies on browser APIs; availability varies.
- Server memory is a single-tenant JSON file (no database, no encryption).
- No streaming responses yet.
