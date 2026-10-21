# PhoneKey — problem, solution, and requirements

This document explains **why** PhoneKey exists, **what** it must do, and **which design choices** were made (and which were rejected). It is the product-level companion to the technical documents:

- [`protocol.md`](protocol.md) — the exact wire protocol (v1)
- [`architecture.md`](architecture.md) — trust boundaries and production shape
- [`building-a-client.md`](building-a-client.md) — how to add PhoneKey to your own TV app
- [`demo.md`](demo.md) — screenshot walkthrough of the working prototype

---

## 1. The problem

Typing on a Smart TV or game console is slow and frustrating. Entering an email address, a Wi-Fi password, or a search term with a remote means moving a cursor letter by letter across an on-screen keyboard. Long or complicated passwords are the worst case.

People already hold a phone with a fast keyboard, but there is no simple, universal way for a TV app to borrow it. Existing options usually require installing a companion app, pairing devices, or creating an account — so most TV apps skip them and leave users stuck with the remote.

## 2. The solution

A **free, open web service** that lets any TV app hand off text entry to the user's phone — with **no app install, no sign-up, and no developer registration**.

1. When the TV app needs a value, it asks the PhoneKey relay for a **one-time request** and shows a **QR code** next to the field.
2. The QR code holds a link with the request ID, the field title (for example "Wi-Fi password"), and a flag that says whether the field is **private** (hidden while typing and encrypted).
3. The user scans the code with the phone camera. A simple web form opens in the phone browser.
4. The user types and taps **Send to TV**.
5. The TV app, which keeps a live **WebSocket** connection to the relay, receives the value the moment it is submitted. The request is then deleted.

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

![The three-step handoff](images/flow.png)

## 3. Requirements

### 3.1 Original requirements

| # | Requirement | How v0.1 meets it |
|---|---|---|
| 1 | Must **not** require installing a new app | The phone side is a normal web page opened from the camera's QR scanner. The TV side is a few lines of code in the app the user already has. |
| 2 | Must **not** require the user to create an account | There are no accounts at all — not for users and not for developers. A request is authorized only by random one-time secrets. |
| 3 | Must show a **label**, an **edit box**, and a **submit button** | The phone form (`app/enter/page.tsx`) shows the label sent by the TV, one input (masked for private fields, with Show/Hide), a character counter, and **Send to TV**. |
| 4 | Must be **open source** | Apache License 2.0. The protocol is public so anyone can write a client or run their own relay. |
| 5 | Must include **one sample web application** that uses the service | The landing page contains a live sample TV (`components/sample-tv.tsx`). Two more stand-alone examples live in [`examples/`](../examples). |
| 6 | Must **not store** any user information | The relay keeps sessions only in memory for at most 5 minutes and stores only SHA-256 hashes of the secrets. The typed value passes through and is never written anywhere. No cookies, local storage, analytics, or logs of values. |

### 3.2 Constraints added while building

- **Text only for the first release.** One request carries one text value.
- **One-time and short-lived.** Default lifetime 180 s (allowed 30–300 s). A used, cancelled, or expired request cannot be reused.
- **Separate capabilities.** The QR code carries only the *submit* secret. The *receive* secret never leaves the TV. Someone who photographs the QR code cannot read what the user types.
- **End-to-end encryption for private fields.** The phone encrypts with a key only the TV can derive (P-256 ECDH → HKDF-SHA-256 → AES-256-GCM). The relay sees only ciphertext. Requires a secure context (HTTPS) on the phone.
- **The QR link is sensitive.** Request details live after `#` in the URL, which browsers never send to servers.
- **Advertising is deferred.** If added later, ads may run only *after* successful delivery, on a separate page, so ad code can never see the label, the link, or the typed text.
- **Future input types** (pointer, remote buttons, gestures, gamepad) must use their own versioned protocols and rate limits — never silently bolted onto the text envelope.

### 3.3 Non-goals (for v0.1)

- No pairing that survives beyond one request.
- No user history, favourites, or saved values.
- No native SDKs yet (the protocol is simple enough to call from any language — see [`building-a-client.md`](building-a-client.md)).

## 4. Edge cases and how they are handled

| Situation | Behaviour |
|---|---|
| QR code is scanned twice / link is reused | The relay deletes the request after the first acknowledged delivery. A second submit gets *"This code has expired or was already used."* |
| Someone photographs the QR code | They hold only the submit secret. They could race the user to submit a value, but cannot read the user's text. Requests are short-lived; the TV shows the received value so the user can notice a wrong one. |
| User takes too long | The request expires (default 3 minutes). The TV shows "expired" and can create a new code. |
| TV app closes or loses connection | The phone gets *"The TV is not ready yet"* and keeps the typed text so the user can retry. |
| TV does not confirm receipt within 5 s | The phone keeps the text and offers a retry; the request is not consumed. |
| Value too long | The phone enforces the TV's `max` length; the TV checks again. Hard limit 4,096 characters. |
| Private field on plain HTTP | Encryption is refused (browsers disable Web Crypto there); the form explains that HTTPS is needed. |
| Relay restarts | All requests disappear (nothing is stored). TVs simply create a new code. |
| Unknown protocol version or malformed link | Fails closed with a clear error on the phone. |

## 5. Alternatives considered (ranked)

We compared ten ways to get text from a phone to a TV against the requirements above. Rank 1 is the chosen design.

| Rank | Approach | No install | No account | Universal | Simple | Verdict |
|---|---|:-:|:-:|:-:|:-:|---|
| **1** | **QR code → web form → relay over WebSocket** (PhoneKey) | ✅ | ✅ | ✅ | ✅ | **Chosen.** Works on any TV with a screen and any phone with a camera and browser. |
| 2 | QR code → web form → TV polls the relay over HTTP | ✅ | ✅ | ✅ | ✅ | Good fallback for TV runtimes without WebSocket; slower and chattier. Kept as a possible future option. |
| 3 | QR code → WebRTC data channel (phone ↔ TV directly) | ✅ | ✅ | ⚠️ | ❌ | Still needs a signalling server, plus STUN/TURN for many networks. More moving parts for one string. |
| 4 | Short code typed on a website (like `example.com/link` + `ABCD`) | ✅ | ✅ | ✅ | ✅ | Great for phones without a QR scanner; can be added on top of option 1 later. |
| 5 | Local network discovery (mDNS / LAN web server on the TV) | ✅ | ✅ | ❌ | ❌ | Fails on guest/isolated Wi-Fi, needs TV permissions, and HTTPS on a LAN is hard. |
| 6 | Platform casting (AirPlay, Google Cast, DIAL) | ⚠️ | ✅ | ❌ | ❌ | Tied to one ecosystem; not built for sending text into a field. |
| 7 | Vendor remote apps (Samsung SmartThings, LG ThinQ, Roku app…) | ❌ | ⚠️ | ❌ | ⚠️ | Requires an install and only works for one TV brand. |
| 8 | Bluetooth keyboard pairing (phone as HID keyboard) | ⚠️ | ✅ | ❌ | ❌ | Pairing ritual, OS support varies, needs an app on most phones. |
| 9 | Send via SMS / email link | ✅ | ❌ | ⚠️ | ❌ | Needs the user's phone number or email — conflicts with "store nothing". |
| 10 | Cloud clipboard / "sign in on your phone" (account-based) | ❌ | ❌ | ⚠️ | ⚠️ | The exact friction PhoneKey is meant to remove. |

## 6. Technology choices

| Area | Choice | Why |
|---|---|---|
| Language | TypeScript (web), plain JavaScript (relay) | One language across browser and server; easy for contributors. |
| Web app | React 19 + Next.js 16 conventions, built with Vinext + Vite | Fast pages; output runs on Cloudflare Workers or Node. |
| Relay | Node.js 22 `http` + [`ws`](https://github.com/websockets/ws) | Tiny, dependency-light, easy to audit and self-host. |
| Live delivery | WebSocket (`wss://` in production) | TV gets the value instantly without polling. |
| QR codes | [`qrcode`](https://github.com/soldair/node-qrcode), drawn **on the TV** | The link (which contains a secret) is never sent to a third-party QR service. |
| Encryption | Browser Web Crypto: P-256 ECDH, HKDF-SHA-256, AES-256-GCM | Built into every modern browser; no extra crypto libraries on the phone. |
| Storage | None — in-memory `Map` with expiry | Meets "store no user information" by design. |
| Tests | Node built-in test runner, ESLint, `tsc` | Zero-config and fast. |
| License | Apache 2.0 | Permissive, with an explicit patent grant. |

## 7. Status and roadmap

**v0.1 (this repository)** — working local prototype: phone form, sample TV, reusable browser client, in-memory relay, private-field encryption, tests, and examples. Not yet deployed or production-hardened.

**Before a public alpha**

1. Deploy the entry page and relay behind HTTPS/WSS and test private fields on real iOS and Android devices.
2. Add per-IP and per-session rate limits and connection quotas.
3. Add CI (lint, type-check, tests, build, dependency audit).
4. Publish a small framework-independent client package.
5. Add relay integration tests and documented error codes.

**Later**

- Short-code entry as an alternative to scanning.
- HTTP long-polling fallback for TV runtimes without WebSocket.
- Separately versioned `pointer/v1`, `buttons/v1`, `gamepad/v1` channels.
- Optional, isolated post-submit advertising to fund the free hosted service.

See [`AI_HANDOFF.md`](../AI_HANDOFF.md) for the full list of known limitations and production requirements.
