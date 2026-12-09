# JARVIS AI — Stage 2 (Core Intelligence Engine)

The Stage 1 interface is preserved. Stage 2 adds the actual engine behind it:
a secure Node backend with real provider integration, command authority,
context, memory, a tool registry and honest connection status.

## Quick start

```bash
cd jarvis-ai
cp .env.example .env          # then add at least one provider key
node server/server.js         # http://127.0.0.1:4100
```

Open `http://127.0.0.1:4100`. The app is served by the same server, so the
browser calls `/api/*` on the same origin and no key ever reaches the page.

No keys? The app still runs: local commands work, and AI questions return an
honest "no provider" error. The header stays **Not Connected**.

```bash
node test/run.js              # 299 assertions: units, server, e2e, UI
node test/live.probe.js       # REAL vendor calls (needs keys; else NOT CONFIGURED)
```

## Validation status

- 299/299 automated assertions pass, including a real-socket end-to-end suite
  that spawns the server process.
- Live vendor calls: **not performed** — no credentials in this environment.
  `test/live.probe.js` runs them when keys are present.
- Android device testing: **not performed**; layout checked in jsdom only.

## What is real now

- Chat answers come from a real provider call, or fail honestly.
- Gemini, OpenRouter, Grok and [OI]-compatible adapters; multiple keys;
  priority, fallback, retry, health tests.
- Command execution for a fixed allow-list (task, note, memory, research,
  navigation, search) — one action per request, nothing extra.
- Conversation context and user-approved memory retrieval.
- Persistent server memory store requiring explicit approval.
- Bearer auth, rate limiting, input validation, secret redaction, CSP.
- `Connected` only after a provider returns a real test response.

## What is not real (by design)

- Live web research, automation, third-party integrations — registry says
  `pending`; no fake data is produced.
- Voice uses browser APIs only; support varies.
- No database, no streaming, no multi-tenant isolation.

## Files

```
index.html style.css script.js assets/   Stage 1 UI (preserved)
engine/                                   browser engine modules
server/                                   Node backend (no dependencies)
  server.js  lib/  security/  ai/  engine/  tools/
test/                                     engine, server, UI suites
docs/ARCHITECTURE.md                      design and data flow
docs/TRACEABILITY.md                      requirement status
docs/TEST_REPORT.md                       actual results
docs/LIVE_TEST_REPORT.md                  end-to-end + live validation
docs/SECURITY_AUDIT.md                    live security probe transcript
docs/ANDROID_DEPLOYMENT.md                deployment + Android report
docs/STAGE1-*.md                          earlier stage records
```

## Deployment

```bash
# LAN (phone on same Wi-Fi)
HOST=0.0.0.0 PORT=4100 node server/server.js

# Public (behind HTTPS)
PORT=8080 HOST=0.0.0.0 JARVIS_API_TOKEN=<random> node server/server.js
```

Voice on Android needs HTTPS (secure context); use a TLS tunnel or deploy.
Details: `docs/ANDROID_DEPLOYMENT.md`.

## Configuration

All configuration is environment based; see `.env.example`. Provider keys are
read from `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `GROK_API_KEY`,
`OPENAI_API_KEY` (or the `*_API_KEYS` plural form for rotation). Set
`JARVIS_API_TOKEN` before exposing the server beyond localhost.

## Status legend used in docs

`COMPLETE AND TESTED` · `IMPLEMENTED — NOT TESTED` · `PARTIALLY IMPLEMENTED` ·
`NOT IMPLEMENTED` · `BLOCKED — REQUIRES USER INPUT` · `NOT CONFIGURED`
