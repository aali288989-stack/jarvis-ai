# JARVIS AI — Stage 1 Frontend (Final Delivery)

A phone-first, standalone personal-assistant prototype. Itachi-inspired dark
identity (near-black / charcoal / deep red / white), calm and strategic tone,
Hindi/Hinglish by default.

Everything runs locally in the browser. In this build the frontend is still a
single self-contained file; the **Gemini API key manager** additionally uses
small additive server routes (`/api/gemini/*`, `/api/integrations`) that store
keys encrypted on the server — they never touch `localStorage`. There is still
no database, no real AI reply engine change, no login system and no cloud sync.
Data you create in the app stays in this browser's `localStorage`.

---

## 1. What is in this ZIP

```
JARVIS-AI-Stage1/
├── index.html          complete app (HTML + CSS + JS + images inlined)
├── README.md           this file
├── TEST-REPORT.md      tests actually run, with real results
└── MILESTONE-REPORT.md Stage 1 milestone report (V4 template)
```

`index.html` is deliberately self-contained: all styles, scripts and images are
inlined as data URIs, so there is nothing to break and nothing to upload. Total
size ≈ 750 KB, which is comfortable for a modest Android phone.

> **Note on the new features:** the ZIP is a static snapshot of `index.html`.
> The Gemini key manager, integrations and permission manager call the app's own
> `/api/*` routes, so they only work when the app is served by the Next.js
> server (the live preview), not from a bare `file://` page. On `file://` those
> panels will show honest "unavailable" states rather than fake data.

---

## 2. How to open it on Android (no laptop needed)

**Method A — from the preview (recommended)**
1. Open the preview link in Chrome.
2. The app opens on the Dashboard. Everything works inside the preview.

**Method B — from the downloaded ZIP**
1. Download `JARVIS-AI-Stage1.zip` (tap the link, or use Chrome's
   ⋮ → Downloads).
2. Open **Files** → **Downloads** on the phone.
3. Tap the ZIP → **Extract** (Android's built-in Files app can do this).
4. Open the extracted folder → tap `index.html` → choose **Chrome**.
5. If Chrome shows a plain text page instead of the app: open Chrome, type
   `file:///sdcard/Download/JARVIS-AI-Stage1/index.html` in the address bar
   and press Enter.

**Why the file:// warning appears**
Chrome blocks some browser features on `file://` pages (for example the
microphone and clipboard). The app detects this and shows honest status text
instead of pretending. If you need the microphone, use Method A (the preview),
which is served over HTTPS.

---

## 3. Screens (11)

| # | Screen | What works locally |
|---|--------|--------------------|
| 1 | Dashboard | Greeting, date/time, identity hero, quick command, quick actions, productivity + voice cards, system status |
| 2 | Chat | Conversation list, new chat, search, multiline composer, edit/resend, delete with confirmation, demo reply clearly labelled |
| 3 | Voice | Mic start/stop, listening / processing / speaking / stopped states, browser-capability check, transcript, text fallback |
| 4 | Productivity | Tasks (add / complete / edit / delete / search), priorities, due dates, notes, calendar month view, daily agenda, goals |
| 5 | Research | Topic input, source placeholders, saved research, bookmarks, notes |
| 6 | Files | Local file picker, file metadata, preview affordance, "not uploaded" notice |
| 7 | Market | Watchlist, instrument search, chart placeholder, risk/reward calculator, journal, demo labels |
| 8 | Content Studio | Ideas, scripts, titles, descriptions, hashtags, saved drafts |
| 9 | Memory & History | Demo memory facts (pin / edit / delete), history search, clear |
| 10 | AI Providers | Gemini multi-key manager (add / test / edit / delete, keys masked) plus provider cards for OpenRouter, Grok, [OI] — configuration UI only |
| 11 | Settings | Language, theme, voice preferences, **Integrations** (Google / YouTube / Instagram / Drive / Push), **Device Permissions** manager, **Notifications** opt-in, privacy, data controls (export / import / wipe), version |

Global: side drawer + bottom navigation, global search, settings shortcut,
toast messages, confirmation dialogs for destructive actions.

---

## 4. Honest status vocabulary

**Working locally (verified)** — navigation and active states, all 11 screens
render, tasks add/complete/persist, notes, research, goals, memory, content,
journal, risk/reward calculator, chat with demo replies, search, dialogs,
export/import, theme + language preference, reduced-motion respect, the Gemini
key manager (add/test/edit/delete with masked keys), the permission manager, and
the notification opt-in.

**Requires external configuration (honest `configuration_required` state)** —
Google / YouTube / Instagram / Drive integrations need OAuth app credentials
(`GOOGLE_OAUTH_CLIENT_ID/SECRET/REDIRECT_URI` or `META_APP_ID/SECRET/REDIRECT_URI`)
plus provider review. Background push needs VAPID keys and a push server.

**Demo / simulated** — every AI reply (labelled "demo"), all market numbers
(labelled sample), all research sources (placeholders), voice transcription.

**Future integration (planned, not built)** — cloud memory, live market data,
broker execution, device control, publishing, APK packaging.

**Not supported in a browser** — reading other apps, SMS, calls, contacts,
always-on background listening.

---

## 5. Persistence

- Saved in `localStorage` under the key `jarvis.proto` (plus `jarvis.view` for
  the last screen). Refreshing or reopening keeps your tasks, notes, chats,
  research, memory and preferences.
- Clearing browser data, using a different browser, or private mode starts
  fresh. This is **not** a cloud backup.
- Never stored: passwords, API keys, tokens, payment details. The app has no
  field that accepts them.

---

## 6. Known issues and deviations (disclosed, not hidden)

1. **Dashboard status tiles — fixed.** The tiles now read `AI Status: Not
   Connected` and `Premium: Demo`, matching the System status card and the
   "no fake provider status" rule. No other dashboard design was changed.
2. **Gemini keys.** A key only shows `Connected` after a real successful Gemini
   response. The value supplied earlier (`Gemini`) is not a valid key — Google
   returns `API key not valid` — so add a real key via **+ Add API Key → Test**.
   Keys are stored server-side, encrypted (AES-256-GCM), and only masked forms
   are ever shown.
3. Microphone and clipboard are restricted on `file://`; use the HTTPS preview.
4. Voice recognition quality depends entirely on the browser's own engine; the
   app only reports what the browser supports.
5. Tested with headless Chrome at 360 / 390 / 414 / 720 px widths. **Not tested
   on physical Android hardware** (no device available in this environment).
6. Light theme is not implemented; dark and graphite themes are.

---

## 7. Privacy

No analytics, no telemetry. The frontend loads only itself (every image is a
data URI). The only network calls are the explicit ones you trigger from the
Gemini key manager, which go to your own `/api/gemini/*` routes and then to
Google's Gemini endpoint using the key you entered. Keys are encrypted at rest
on the server and only masked forms are returned to the browser.
