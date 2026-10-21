# PhoneKey

**Type on your phone. Send it to the TV.**

PhoneKey is a free, open-source service that lets any Smart TV, console, or big-screen app borrow the keyboard on the user's phone — with **no app to install, no account, and no pairing**.

The TV shows a QR code. The user scans it, types into a simple web form on their phone, and taps **Send**. The TV receives the text instantly over a live connection, and the one-time request disappears.

![TV shows a QR code → phone types → TV receives the text](docs/images/flow.png)

> **Status:** v0.1 working prototype. Runs locally end to end (including on a real iPhone over Wi-Fi). Not yet deployed or production-hardened — see [Roadmap](docs/requirements.md#7-status-and-roadmap).

---

## Why

Typing an email address, a Wi-Fi password, or a search with a TV remote means moving a cursor letter by letter across an on-screen keyboard. Everyone already has a phone with a fast keyboard in their hand, but existing ways to use it need a companion app, an account, or device pairing — so most TV apps don't offer one.

## Highlights

- 📱 **No app install** — the phone side is a normal web page opened from the camera.
- 🙅 **No accounts** — not for users, not for developers. No API keys.
- 🗑️ **Stores nothing** — sessions live only in memory for a few minutes; typed text is never written to disk or logs.
- 🔒 **End-to-end encryption for private fields** — passwords are encrypted on the phone and can only be decrypted by the TV that asked (P-256 ECDH + HKDF-SHA-256 + AES-256-GCM).
- ⏱️ **One-time, short-lived codes** — a used, cancelled, or expired code can't be reused.
- 🔑 **Split secrets** — the QR code can only *submit*; only the TV can *receive*.
- 🌐 **Open protocol** — plain HTTPS + one WebSocket, so any language or platform can be a client.

## Screenshots

| TV shows a code | Phone form | Private field | TV receives |
|---|---|---|---|
| ![](docs/images/tv-qr.png) | ![](docs/images/phone-typed.png) | ![](docs/images/phone-private.png) | ![](docs/images/tv-received.png) |

More in the **[demo walkthrough](docs/demo.md)**.

## Quick start

Requires **Node.js 22.13+**.

```bash
git clone https://github.com/hmalekn/phonekey.git
cd phonekey
npm install

npm run relay   # terminal 1 — in-memory relay on http://localhost:8787
npm run dev     # terminal 2 — web app + phone page on http://localhost:3000
```

Open <http://localhost:3000/#demo>, press **Create PhoneKey request**, then use **"Open on this Mac instead"** to try the phone form in another tab.

### Test with a real phone (same Wi-Fi)

```bash
npm run demo
```

This detects your computer's Wi-Fi address, starts both services on your local network, and prints one URL for the computer and one for the phone. Open the computer URL, create a request, and scan the code with your phone camera. (Private fields are disabled in this mode because phones only allow encryption over HTTPS.)

## Add PhoneKey to your own app

Your app (the **receiver**) needs about five steps: create a session, show a QR code, open a WebSocket, receive the value, acknowledge it.

```ts
const phoneKey = new PhoneKeyClient("https://relay.example.com", "https://phonekey.example.com/enter");

const request = await phoneKey.requestText({ label: "Wi-Fi password", private: true, maxLength: 128 });
showQr(request.qrDataUrl);

const value = await request.result; // arrives the moment the user taps Send
```

👉 **[Building a client](docs/building-a-client.md)** — full guide with three options:

| | Option | Example |
|---|---|---|
| A | TypeScript client for web TV apps | [`lib/phonekey-client.ts`](lib/phonekey-client.ts) |
| B | One HTML file, no build step (Tizen, webOS, WebViews) | [`examples/minimal-html-receiver`](examples/minimal-html-receiver/index.html) |
| C | Raw protocol from any language | [`examples/python-receiver`](examples/python-receiver/receiver.py) |

## Documentation

| Document | What's inside |
|---|---|
| [Requirements & design](docs/requirements.md) | Problem, solution, requirements, edge cases, ranked alternatives, tech choices, roadmap |
| [Building a client](docs/building-a-client.md) | Step-by-step integration for any platform, error codes, checklist, self-hosting |
| [Protocol v1](docs/protocol.md) | Exact wire format |
| [Architecture](docs/architecture.md) | Trust boundaries and production shape |
| [Demo walkthrough](docs/demo.md) | Screenshots of every step |
| [Security policy](SECURITY.md) | Reporting vulnerabilities and deployment rules |
| [Contributing](CONTRIBUTING.md) | How to set up, test, and send changes |
| [AI handoff](AI_HANDOFF.md) / [AGENTS.md](AGENTS.md) | Full project context for AI coding agents |

## How it works

```text
 TV / console app                          Phone browser
┌────────────────────────┐   QR code    ┌──────────────────────┐
│ 1. create request       │ ──────────▶ │ 3. open /enter form   │
│ 2. draw QR locally      │             │ 4. type + submit      │
│ 5. receive on WebSocket │ ◀────┐      └──────────┬───────────┘
└───────────┬────────────┘      │                  │ HTTPS POST
            │ WSS               │                  │
            ▼                   │                  ▼
        ┌──────────────────────────────────────────────┐
        │ PhoneKey relay — in memory only, no database │
        └──────────────────────────────────────────────┘
```

1. The TV calls `POST /v1/sessions` and gets a session ID plus two separate secrets: one to **submit**, one to **receive**.
2. The TV draws a QR code for `https://…/enter#v=1&sid=…&st=…&label=…&private=…&max=…`. Everything after `#` stays in the phone browser and is never sent to a server.
3. The TV connects to `/v1/events` over WebSocket with its **receive** secret.
4. The phone posts the value with the **submit** secret (encrypted first if the field is private).
5. The relay forwards it to the TV, the TV acknowledges, and the relay deletes the session.

## Repository layout

```text
app/                 Web app: landing page (page.tsx) and phone form (enter/page.tsx)
components/          Sample TV used on the landing page
lib/                 Reusable browser client, protocol types, encryption
relay/               In-memory relay server (HTTP + WebSocket)
examples/            Stand-alone client examples (HTML, Python)
scripts/demo-lan.mjs Same-Wi-Fi phone demo launcher
tests/               Node test runner tests
docs/                Requirements, protocol, architecture, client guide, screenshots
```

`db/`, `drizzle/`, `examples/d1/`, `worker/`, `build/`, and `app/chatgpt-auth.ts` come from the hosting starter template. PhoneKey does not use a database; these may be removed in a later cleanup.

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Start the web app |
| `npm run relay` | Start the in-memory relay on port 8787 |
| `npm run demo` | Start both on your Wi-Fi address for phone testing |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Type-check |
| `npm test` | Run tests (needs a build first for the page tests) |
| `npm run build` | Production build |
| `npm run test:full` | Build, then run all tests |

## Configuration

| Variable | Used by | Default |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Web app — base URL used in phone links | current origin |
| `NEXT_PUBLIC_PHONEKEY_RELAY_URL` | Web app — relay URL (`ws`/`wss` derived from it) | `<host>:8787` |
| `PHONEKEY_RELAY_PORT` | Relay | `8787` |
| `PHONEKEY_ALLOWED_ORIGINS` | Relay — comma-separated browser origins allowed | `http://localhost:3000,http://127.0.0.1:3000` |
| `PHONEKEY_LAN_HOST` | `npm run demo` — override the detected Wi-Fi address | auto |

See [`.env.example`](.env.example).

## Privacy promises

- No accounts, cookies, local storage, analytics, or third-party scripts on the phone form.
- The relay keeps only short-lived session data in memory and only **hashes** of the secrets.
- Labels and QR parameters stay in the URL fragment and are never sent to the relay.
- Completion, cancellation, expiry, or a restart wipes everything.

Production deployments must also use HTTPS/WSS, strict origin lists, connection limits, and logs that never contain URLs, secrets, or values. See [SECURITY.md](SECURITY.md).

## Roadmap

- Deploy a free public relay with HTTPS/WSS, rate limits, and abuse protection
- Publish the client as a small npm package
- Short-code entry (type a code instead of scanning)
- HTTP polling fallback for TV platforms without WebSocket
- Separately versioned **pointer**, **remote button**, and **gamepad** channels

## Contributing

Contributions are welcome — bug reports, client libraries for other platforms, docs, and testing on real TVs are especially helpful. Please read [CONTRIBUTING.md](CONTRIBUTING.md). Report security issues privately as described in [SECURITY.md](SECURITY.md).

## License

[Apache License 2.0](LICENSE)
