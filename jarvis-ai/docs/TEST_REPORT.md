# Test Report — Stage 2

## Summary

| Suite | File | Assertions | Result |
|---|---|---|---|
| Engine units | `test/engine.test.js` | 95 | pass |
| HTTP integration (in-process) | `test/server.test.js` | 54 | pass |
| **End-to-end over real sockets** | `test/e2e.live.test.js` | 60 | pass |
| UI + frontend/backend contract | `test/ui.test.js` | 90 | pass |
| **Total** | | **299** | **299 pass / 0 fail** |

```
$ cd jarvis-ai && node test/run.js
ENGINE RESULT pass=95 fail=0
SERVER RESULT pass=54 fail=0
E2E RESULT pass=60 fail=0
RESULT pass=90 fail=0
ALL SUITES PASSED
```

## What each suite covers

### `engine.test.js` (95)
Env parsing, secret redaction/masking, bearer auth, rate limit, payload
validation, command router (EN/Hinglish/Hindi) with client↔server parity over 13
phrases, executor allow-list, context/memory retrieval, memory persistence,
provider success/fallback/retry/multi-key/failure, provider test logic, AI
controller, tool registry honesty, frontend secret scan.

### `server.test.js` (54)
Real HTTP against an in-process server with a mocked provider transport: static
serving, security headers, path traversal, dotfiles, health, status honesty,
validation (empty/over-length/malformed), command parsing, provider answers,
provider test endpoint, tools, memory API, auth 401, rate limit 429.

### `e2e.live.test.js` (60)
Spawns the **actual server process** and drives it with real HTTP over real
sockets. The vendor endpoints are a local stub implementing each vendor's
documented contract. Covers: initial honesty, full round trip, context actually
transmitted, key in query, auth failure, quota fallback, retry, timeout,
empty/non-JSON bodies, multi-key rotation, provider test, unreachable endpoint,
static serving, no key leakage.

### `ui.test.js` (90)
All Stage 1 UI behaviour plus Stage 2 contract: request shape, history and
memory payload, pending button/indicator states, provider/model labels, network
failure, timeout, provider 503, verified status → `Connected`.

## Live vendor validation

**NOT PERFORMED — no credentials in this environment.** See
`docs/LIVE_TEST_REPORT.md`. `node test/live.probe.js` performs real vendor calls
once keys exist and prints `NOT CONFIGURED` otherwise.

## Security

Live probe transcript in `docs/SECURITY_AUDIT.md` (401/429/413/400/404/405,
traversal, dotfiles, CORS, headers, secret scan).

## Not tested

- Real Gemini / OpenRouter / Grok / [OI] responses.
- Real quota exhaustion (simulated 429).
- Real Android device (layout verified in jsdom only).
- Real speech-to-text / text-to-speech.
- TLS termination and third-party penetration testing.
