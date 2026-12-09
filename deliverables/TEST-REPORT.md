# JARVIS AI — Stage 1 Test Report

Version: Stage 1 frontend + additive API Manager / Integrations / Permissions /
Notifications (additive feature round)
Artifact: `public/jarvis/index.html` (single-file build, 768,600 bytes,
md5 `22d3002ed77d075477f7607dbd5d2f59`)
Date: 2026-12-07
Environment: Linux sandbox, headless Google Chrome, viewports
360×900, 390×900, 414×900, 720×900. No physical Android device was available.

## Method

The exact delivered file was copied to a test copy with a read-only assertion
harness appended (the harness is **not** part of the deliverable). The harness
drives the app's own global functions (`NAV`, `go`, `save`, `load`, `refresh`,
`dlg`, `send`, `S`) and the real DOM. The page was rendered four times
(headless Chrome, `--virtual-time-budget=5000`), and results were read back from
the rendered DOM. Nothing was mocked.

## Results — 22 checks × 4 viewports = 88 assertions, 88 pass, 0 fail

| # | Check | 360 | 390 | 414 | 720 |
|---|-------|-----|-----|-----|-----|
| 1 | 11 navigation sections defined | PASS | PASS | PASS | PASS |
| 2 | 11 navigation buttons rendered | PASS | PASS | PASS | PASS |
| 3 | All 11 screens render (>200 chars of content) | PASS | PASS | PASS | PASS |
| 4 | Active state follows navigation on every screen | PASS | PASS | PASS | PASS |
| 5 | Dashboard shows identity hero | PASS | PASS | PASS | PASS |
| 6 | Dashboard shows Quick Actions | PASS | PASS | PASS | PASS |
| 7 | Dashboard shows Voice Assistant card | PASS | PASS | PASS | PASS |
| 8 | Dashboard shows System status card | PASS | PASS | PASS | PASS |
| 9 | AI Status label readable | PASS | PASS | PASS | PASS |
| 10 | Premium label readable | PASS | PASS | PASS | PASS |
| 11 | Task can be added and rendered | PASS | PASS | PASS | PASS |
| 12 | Task can be completed via its real button handler | PASS | PASS | PASS | PASS |
| 13 | Save/load round-trip keeps data (localStorage) | PASS | PASS | PASS | PASS |
| 14 | HTML in a task title is escaped (no injected image, no script run) | PASS | PASS | PASS | PASS |
| 15 | Confirmation dialog opens | PASS | PASS | PASS | PASS |
| 16 | Chat accepts input and shows the message | PASS | PASS | PASS | PASS |
| 17 | No horizontal overflow (`scrollWidth ≤ innerWidth`) | PASS | PASS | PASS | PASS |
| 18 | No API-key pattern in rendered DOM | PASS | PASS | PASS | PASS |
| 19 | No API-key pattern in localStorage | PASS | PASS | PASS | PASS |
| 20 | No external resource requests (all `data:` or same-origin) | PASS | PASS | PASS | PASS |
| 21 | Voice capability surface present (SpeechRecognition / speechSynthesis) | PASS | PASS | PASS | PASS |
| 22 | Global state binding intact (`S.tasks` is an array) | PASS | PASS | PASS | PASS |

Observed label text (recorded verbatim, check 9–10), after the owner-approved
two-label correction:
`AI Status Not Connected All Systems Go` and `Premium Demo`.
These now agree with the System status card (`AI providers: Not connected`) and
the spec's "no fake provider status" rule.

## Delivery checks

| Check | Result |
|-------|--------|
| File opens without syntax errors | PASS — page boots, `load()`/`build()`/`go('home')` run clean |
| Root `/` serves the app | PASS — HTTP 200, 747,299 bytes |
| `/jarvis` and `/jarvis/index.html` serve the app | PASS — HTTP 200 |
| Every image embedded (works offline) | PASS — 40 `data:image` URIs, 0 external URLs |
| Only external string in source is the SVG namespace | PASS |

## Additive feature round — Gemini API manager, integrations, permissions, notifications

Tested with headless Chrome driven over the Chrome DevTools Protocol (real
timers, real network, real DOM; nothing mocked). Harnesses kept outside the
shipped `public/` folder under `tests/jarvis/`.

### Feature suite — 34/34 PASS (`tests/jarvis/test-features.html`)

- Permanent `+ Add API Key` control present on Providers.
- Add-key form exposes name, model, key fields.
- Three keys saved; keys are not overwritten (count = 3).
- Only masked keys (`AIza••••••••0000`) ever shown; full key never rendered.
- Three key cards render with per-key Test / Edit / Delete.
- Real Gemini test call returns Google's genuine `Invalid API Key` (HTTP 400) —
  never a fake "Connected".
- Edit key name/model works; delete goes through the confirmation dialog.
- Five integration cards (Google, YouTube, Instagram, Drive, Push); none shows a
  fake "Connected" state.
- Connecting an unconfigured integration names the exact missing env var
  (`GOOGLE_OAUTH_CLIENT_ID`).
- Five device-permission cards render; geolocation reports "Not required" where
  the app does not use it; notification toggle present.

### Permission-granted suite — 9/9 PASS (`tests/jarvis/test-perms.html`)

With `GRANT=audioCapture,videoCapture,notifications` and fake media devices:
microphone Granted, notifications Granted, `notify()` returns true, the
`data-s="notify"` checkbox reflects Granted.

### Permission-denied suite — 8/8 PASS (`tests/jarvis/test-deny.html`)

With no grants and no device: permission status stays "Not requested", the
message is honest ("No matching device was found…"), `notify()` returns false,
and nothing is shown as connected.

### Regression — 88/88 PASS

The original 22-check × 4-viewport suite was rerun after all additive edits:
88/88 pass, dashboard visually unchanged apart from the two approved labels.

### API endpoint checks (over HTTP)

| Endpoint | Result |
|----------|--------|
| `GET /api/gemini/keys` | PASS — returns masked keys + model list; after cleanup returns `count: 0` |
| `POST /api/gemini/test` (invalid key) | PASS — real Google 400 → `Invalid API Key`; no key echoed |
| `GET /api/integrations` | PASS — all integrations `configuration_required`, `connected: false` |
| Key-leak scan of `/` and JSON | PASS — full key never present in HTML or responses |

## Not tested / blocked

- **Physical Android device** — not available; layout verified only at emulated
  phone widths. Real touch, real speech engine and real `file://` behaviour
  remain NOT TESTED.
- **Microphone capture end-to-end** — headless Chrome has no audio input. The
  capability-detection path runs; actual recognition is NOT TESTED.
- **Clipboard copy button** — requires a secure context and user gesture;
  NOT TESTED headlessly.
- **Screen reader / TalkBack pass** — NOT TESTED.

## Known deviation — RESOLVED

The dashboard's stat tiles previously stated `AI Status: Connected / All Systems
Go` and `Premium: Active / Lifetime` while nothing was connected. The owner
approved a two-word correction: the tiles now read `Not Connected` and `Demo`,
matching the System status card and the spec. Status: **WORKING — VERIFIED**.
No other dashboard design, layout, colour or animation was changed.

## Honesty note

This report covers only the checks listed above, on the artifact named at the
top. It does not claim the app is defect-free, and it does not claim Android
device testing.
