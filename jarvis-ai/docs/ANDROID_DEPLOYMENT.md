# Deployment & Android Compatibility — Stage 2

## 1. How the app is served

The Node server serves **both** the UI and the API from the same origin:

```
http://<host>:<port>/            -> index.html, script.js, engine/*, assets/*
http://<host>:<port>/api/*       -> JSON API
```

Same-origin is deliberate: it removes CORS, avoids mixed-content blocking, and
means the browser never needs a provider key.

## 2. Local (desktop)

```bash
cd jarvis-ai
cp .env.example .env          # add provider keys
node server/server.js         # http://127.0.0.1:4100
```

## 3. Phone on the same Wi-Fi (LAN)

```bash
HOST=0.0.0.0 PORT=4100 node server/server.js
# find your PC address
hostname -I        # Linux
ipconfig           # Windows
```

On the phone open `http://<PC-LAN-IP>:4100`.

Requirements and limits:

| Item | Detail |
|---|---|
| Firewall | allow inbound TCP 4100 on the PC |
| Same network | phone and PC must be on the same Wi-Fi/VLAN; guest networks often block client-to-client traffic |
| `127.0.0.1` | **does not work on the phone** — that is the phone itself |
| Microphone / speech | **Android Chrome treats `http://<LAN-IP>` as an insecure origin and blocks SpeechRecognition/getUserMedia.** Voice needs HTTPS. |
| Mixed content | if the page were HTTPS and the API HTTP, the browser blocks the API. Serving both from one origin avoids this. |

### Voice on Android without deploying

Use a temporary HTTPS tunnel in front of the same server:

```bash
node server/server.js &
cloudflared tunnel --url http://127.0.0.1:4100
# open the printed https://….trycloudflare.com URL on the phone
```

(Any equivalent tunnel or reverse proxy with TLS works. Do not expose the
server publicly without `JARVIS_API_TOKEN` and/or proxy-level auth.)

## 4. Public deployment

Any host that runs Node 18+ and gives you HTTPS:

```bash
PORT=8080 HOST=0.0.0.0 JARVIS_API_TOKEN=<long-random> node server/server.js
```

Checklist:

- [ ] TLS terminated by the platform or a reverse proxy (Caddy/nginx).
- [ ] Provider keys set as platform secrets, never in the repo or the page.
- [ ] `JARVIS_API_TOKEN` set **only** if the page is private/trusted, or protect
      the origin with proxy auth instead. A token embedded in a public page is
      public — see `docs/SECURITY_AUDIT.md`, residual risk 1.
- [ ] `server/.data/` on persistent storage if you want server memory to survive.
- [ ] `TRUST_PROXY=true` behind a proxy so rate limiting sees the real client IP.
- [ ] `CORS_ORIGIN` left empty when UI and API share an origin.
- [ ] Health check: `GET /api/health`.

## 5. Sandbox preview note

This workspace's preview maps port **4000**. To preview the JARVIS app here:

```bash
PORT=4000 HOST=0.0.0.0 node server/server.js
```

That is optional and does not change the app; the default port stays 4100.

## 6. Android compatibility report

| Area | Status | Notes |
|---|---|---|
| Responsive layout | COMPLETE AND TESTED (emulated) | Stage 1 phone-first layout, 390 px viewport asserted in jsdom |
| Mobile drawer + scrim | COMPLETE AND TESTED (emulated) | open/close asserted |
| Viewport / safe area | IMPLEMENTED | `viewport-fit=cover`, `100dvh` |
| Touch targets | IMPLEMENTED | button sizing from Stage 1 design |
| HTTP API from device | IMPLEMENTED — NOT TESTED on device | needs LAN IP or HTTPS |
| Speech-to-text on Android | PARTIALLY IMPLEMENTED — NOT TESTED | requires HTTPS secure context |
| Text-to-speech on Android | PARTIALLY IMPLEMENTED — NOT TESTED | browser `speechSynthesis` |
| Native APK / Capacitor wrapper | NOT IMPLEMENTED | not requested; web app only |
| Real device rendering | NOT TESTED | no Android device in this environment |

I did not run the app on an Android device. Everything in the "emulated" rows
was verified with jsdom, not a real browser engine.

## 7. Known deployment limitations

- Single process, single set of keys, single memory file.
- In-memory rate limiting resets on restart and is not shared across instances.
- No streaming; long answers arrive as one JSON response.
- No background jobs; a provider call holds the HTTP request until it finishes
  or times out (`AI_TIMEOUT_MS`, default 30 s).
