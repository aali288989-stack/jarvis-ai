# Live Validation Report — Stage 2 Final

Date: 2026-12-07 · Environment: Linux sandbox, Node 22, no vendor credentials.

## Verdict up front

| Item | Result |
|---|---|
| Automated suites | **299 / 299 assertions pass** |
| End-to-end over real HTTP sockets | **60 / 60 pass** (vendor endpoints replaced by a contract stub) |
| Live calls to Gemini / OpenRouter / Grok / [OI] | **NOT TESTED — BLOCKED: no API keys in this environment** |
| Claimed "Connected" without real verification | **Never** — enforced in code and asserted in tests |

I did not and cannot call the real vendor APIs here. Anything below labelled
"live" means a real server process, real sockets and real JSON over HTTP; the
far end is a local stub that implements each vendor's documented contract.
It is not a vendor result.

## What was actually executed

```
$ node test/run.js
ENGINE RESULT pass=95 fail=0
SERVER RESULT pass=54 fail=0
E2E RESULT pass=60 fail=0
RESULT pass=90 fail=0
ALL SUITES PASSED
```

### End-to-end suite (`test/e2e.live.test.js`)

A real `node server/server.js` child process is started on a real port and
driven with real HTTP requests. The stub listens on another real port and is
reached through `*_BASE_URL` overrides.

Verified end to end:

1. `GET /api/health` from a freshly spawned process.
2. Initial status `disconnected`, `verified:false`, four providers listed.
3. Full chat round trip: request → provider call → parsed text → JSON response.
4. Provider/model/usage surfaced to the client.
5. Status flips to `connected` + `verified:true` only after the real response.
6. Request body actually carried history (3 turns) and the system persona.
7. Gemini key travelled as the `key` query parameter; no key in the response.
8. All providers returning `401` → HTTP 503 `NO_PROVIDER`, no answer text,
   status never connected.
9. Gemini `429` → automatic fallback to OpenRouter, failed attempt recorded,
   quota not retried.
10. Gemini `503` once → one retry → success on the second attempt.
11. Slow provider (9 s) with 4 s timeout → `timeout`, aborted early, honest error.
12. Empty `candidates` → `empty_response`, no fabricated text.
13. HTML instead of JSON → `invalid_response`.
14. Two Gemini keys (`bad-key,good-key`) → second key answers, `keyIndex: 1`.
15. `/api/providers/test` → Gemini ok, OpenRouter reported failed with a reason.
16. Unreachable endpoint (`127.0.0.1:1`) → `network` failure, `NO_PROVIDER`.
17. Static app served: `index.html`, engine modules, `script.js`, `style.css`, assets.
18. `.env`, `/server/*` and traversal paths → 404.
19. No key string appears in any served page or API response.

### Frontend ↔ backend contract (`test/ui.test.js`, 90 assertions)

- Requests go to `/api/chat` with JSON content type.
- `message`, `history` (role/text) and approved `memory` are in the body.
- No `authorization` header is sent when no token is configured.
- While pending: send button disabled, label "Waiting…", typing indicator shown.
- On resolve: answer stored, `via Google Gemini · gemini-2.0-flash` label rendered,
  button re-enabled, indicator hidden.
- Network rejection → "Engine error: Network request failed." (no fake answer).
- Abort → "took too long to respond".
- Second message carries the first exchange as history.
- Provider failure (503) → honest error, header never `Connected`.

## How to run the real live validation (requires your keys)

```bash
cd jarvis-ai
export GEMINI_API_KEY=...          # and/or OPENROUTER_API_KEY / GROK_API_KEY / OPENAI_API_KEY
node test/live.probe.js            # real calls, per-provider PASS/FAIL
```

`test/live.probe.js` makes genuine HTTPS calls. With no keys it prints
`NOT CONFIGURED` and exits without claiming anything. Expected output shape:

```
[CONFIGURED] Google Gemini (gemini) · keys: 1 · model: gemini-2.0-flash
testing gemini ... PASS · model=gemini-2.0-flash · reply="OK"
aggregate status: connected · verified=true · healthy=1/1
LIVE RESULT pass=1 fail=0
```

Then, with the server running, open the app and use **AI Providers → Test
providers**. `Connected` appears only if a provider returns a real response.

## Not tested (and why)

| Item | Status | Reason |
|---|---|---|
| Real Gemini response | NOT TESTED | no credential |
| Real OpenRouter response | NOT TESTED | no credential |
| Real Grok response | NOT TESTED | no credential |
| Real [OI] response | NOT TESTED | no credential |
| Real quota exhaustion | SIMULATED | stub returns HTTP 429 |
| Real invalid-key rejection | SIMULATED | stub returns HTTP 401 |
| Real network loss | SIMULATED | stub delay / closed port |
| Real Android device | NOT TESTED | no device attached |

No live provider call was made, and no test result above is presented as one.
