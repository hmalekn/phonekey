# Building a PhoneKey client

This guide shows how to make **your own TV, console, kiosk, or desktop app** ask the user's phone for text using PhoneKey. In PhoneKey terms your app is the **receiver**.

You do **not** need an account, an API key, or any registration. You need:

1. a running **relay** (yours, or a public one when available), and
2. a URL for the **phone entry page** (`/enter`) that matches that relay.

There are three ways to integrate, from easiest to most flexible:

| Option | Use it when | Example |
|---|---|---|
| A. TypeScript client (`PhoneKeyClient`) | Your TV app is a web app with a bundler (React, Vue, plain TS…) | [`lib/phonekey-client.ts`](../lib/phonekey-client.ts), used by [`components/sample-tv.tsx`](../components/sample-tv.tsx) |
| B. Plain HTML + JavaScript, no build | Your TV app is a simple web page or WebView (Tizen, webOS, Android TV) | [`examples/minimal-html-receiver/index.html`](../examples/minimal-html-receiver/index.html) |
| C. Raw protocol from any language | Native apps, game engines, set-top boxes, servers | [`examples/python-receiver/receiver.py`](../examples/python-receiver/receiver.py) |

All three speak the same public protocol: [`protocol.md`](protocol.md).

---

## How it works in one picture

```text
Your TV app (receiver)                 Relay                    Phone browser
─────────────────────                 ─────                    ─────────────
1. POST /v1/sessions  ───────────────▶
   ◀── sessionId, submitSecret, receiveSecret, expiresAt
2. (private only) make a P-256 key pair
3. build link: ENTRY_URL#v=1&sid=…&st=…&label=…&private=…&max=…[&pk=…]
4. draw QR code of that link on screen ─────────────────────────▶ user scans
5. open WebSocket /v1/events
   send {type:"authenticate", sessionId, receiveSecret}
   ◀── {type:"ready"}
                                       ◀── POST /opened ───────── form opens
   ◀── {type:"phone_opened"}
                                       ◀── POST /submission ───── user taps Send
   ◀── {type:"submission", submissionId, envelope}
6. read value (decrypt if private)
7. send {type:"acknowledge", submissionId} ─▶ relay deletes session ─▶ phone shows "Sent"
```

---

## Before you start: run PhoneKey locally

```bash
git clone https://github.com/hmalekn/phonekey.git
cd phonekey
npm install
npm run relay      # terminal 1 — relay on http://localhost:8787
npm run dev        # terminal 2 — web app + phone page on http://localhost:3000
```

To test with a real phone on the same Wi-Fi, run `npm run demo` instead; it prints the LAN address to use.

**Allow your app's origin.** If your receiver runs in a browser, the relay only accepts it when its origin is listed:

```bash
PHONEKEY_ALLOWED_ORIGINS=http://localhost:3000,http://localhost:5500 npm run relay
```

Native clients (Python, C#, Kotlin, …) don't send an `Origin` header, so they are accepted without this.

---

## Option A — TypeScript client

```ts
import { PhoneKeyClient } from "./lib/phonekey-client";

const phoneKey = new PhoneKeyClient(
  "https://relay.example.com",          // relay URL
  "https://phonekey.example.com/enter", // phone entry page
);

const request = await phoneKey.requestText({
  label: "Wi-Fi password",  // shown on the phone, 1–80 characters
  private: true,            // mask + end-to-end encrypt
  maxLength: 128,           // 1–4096, default 256
  ttlSeconds: 180,          // 30–300, default 180
});

qrImage.src = request.qrDataUrl;              // a PNG data URL — show it next to your field
request.onStatus((s) => console.log(s));      // "ready", "phone_opened", "completed", "expired", …

try {
  const value = await request.result;         // resolves when the user taps Send
  passwordField.value = value;
} catch (error) {
  // error.code: "expired" | "cancelled" | "server_closing" | "decryption_failed" | "create_failed"
}

// If the user leaves the screen:
await request.cancel();
```

The client already handles session creation, QR drawing, WebSocket login, decryption, acknowledgement, and expiry. See [`components/sample-tv.tsx`](../components/sample-tv.tsx) for a full React screen.

---

## Option B — one HTML file, no build

[`examples/minimal-html-receiver/index.html`](../examples/minimal-html-receiver/index.html) is a complete receiver in one file, with comments for each step. Try it:

```bash
npm run relay   # with PHONEKEY_ALLOWED_ORIGINS including http://localhost:5500
npm run dev
python3 -m http.server 5500 -d examples   # any static file server works
# then open http://localhost:5500/minimal-html-receiver/
```

Use `?relay=…&entry=…` in its URL to point it at other servers.

| Waiting for the phone | Value received |
|---|---|
| ![HTML receiver showing a QR code](images/html-receiver-qr.png) | ![HTML receiver showing the received value](images/html-receiver-received.png) |

---

## Option C — any language (raw protocol)

Every step is plain HTTPS + JSON and one WebSocket. Below, `RELAY` is your relay URL and `ENTRY` is the phone page.

### Step 1 — create a session

```http
POST {RELAY}/v1/sessions
Content-Type: application/json

{ "ttlSeconds": 180 }
```

Response `201`:

```json
{
  "protocolVersion": 1,
  "sessionId": "dK0DBcIWl0YBXi8GqJwz47qm",
  "submitSecret": "ix1cslHqUbccN7W1Z_0Mx1oMNZU0w_0T",
  "receiveSecret": "…keep this in memory only…",
  "expiresAt": "2026-10-21T05:10:00.000Z"
}
```

Try it with curl: `curl -X POST localhost:8787/v1/sessions -H 'Content-Type: application/json' -d '{"ttlSeconds":180}'`

### Step 2 — (private fields only) make a key pair

Generate a fresh **P-256 (secp256r1)** ECDH key pair for this one request. Export the public key as the **65-byte uncompressed point** (`0x04 || X || Y`) and encode it as **base64url without padding**. Keep the private key in memory.

### Step 3 — build the phone link

Put these fields **after `#`**, URL-encoded as a query string:

| Field | Value |
|---|---|
| `v` | `1` |
| `sid` | `sessionId` |
| `st` | `submitSecret` — **never** put `receiveSecret` here |
| `label` | text shown on the phone, 1–80 characters |
| `private` | `1` for masked + encrypted, otherwise `0` |
| `max` | maximum characters, 1–4096 |
| `pk` | your public key from step 2 (only when `private=1`) |

```text
https://phonekey.example.com/enter#v=1&sid=dK0D…&st=ix1c…&label=Wi-Fi+password&private=1&max=128&pk=BGx…
```

### Step 4 — show a QR code

Draw the QR code **inside your app** with any QR library (error-correction level M works well). Don't send the link to an online QR service — it contains a secret.

### Step 5 — connect and authenticate

Open `ws(s)://{RELAY}/v1/events` (same host, `http`→`ws`, `https`→`wss`) and send, within 5 seconds:

```json
{ "type": "authenticate", "protocolVersion": 1, "sessionId": "…", "receiveSecret": "…" }
```

### Step 6 — handle events

| Event from relay | Meaning | What to do |
|---|---|---|
| `{"type":"ready","expiresAt":"…"}` | You are the receiver for this session | Show "Scan with your phone" |
| `{"type":"phone_opened"}` | The phone opened the form | Optional: show "Phone connected" |
| `{"type":"submission","submissionId":"…","envelope":{…}}` | The user tapped Send | Read the value, then **acknowledge** (step 7) |
| `{"type":"expired"}` / `{"type":"cancelled"}` / `{"type":"server_closing"}` | Session is gone | Hide the QR; offer a new code |

The `envelope` is either:

```json
{ "mode": "plain", "value": "alex@example.com" }
```

or, for private fields:

```json
{
  "mode": "encrypted",
  "algorithm": "P256-HKDF-SHA256-A256GCM",
  "clientPublicKey": "<base64url uncompressed P-256 point>",
  "salt": "<base64url, 16 bytes>",
  "iv": "<base64url, 12 bytes>",
  "ciphertext": "<base64url, AES-GCM output incl. 16-byte tag>"
}
```

**Decrypting a private value:**

1. `shared = ECDH(yourPrivateKey, clientPublicKey)` → 32 bytes
2. `key = HKDF-SHA-256(ikm = shared, salt = salt, info = "PhoneKey:v1:" + sessionId, length = 32)`
3. `plaintext = AES-256-GCM-Decrypt(key, iv, ciphertext, aad = "PhoneKey:v1:" + sessionId + ":encrypted")`
4. Decode as UTF-8. Reject it if it's longer than your `max`.

If decryption fails, **don't acknowledge** — close the socket and show an error.

### Step 7 — acknowledge

```json
{ "type": "acknowledge", "submissionId": "…" }
```

Send this within **5 seconds** of the submission. The relay then tells the phone "Sent", and deletes the session. If you don't acknowledge, the phone keeps the text and lets the user retry.

### Cancelling

When the user leaves the screen, send `{"type":"cancel"}` on the socket, or:

```http
DELETE {RELAY}/v1/sessions/{sessionId}
Content-Type: application/json

{ "receiveSecret": "…" }
```

### Python example

[`examples/python-receiver/receiver.py`](../examples/python-receiver/receiver.py) implements steps 1–7, including private-field decryption, using `websockets` and `cryptography`:

```bash
cd examples/python-receiver
pip install -r requirements.txt
python receiver.py --label "Wi-Fi password" --private
```

It prints a QR code in the terminal; scan it, type, and the value is printed on stdout.

### Mapping to other platforms

| Platform | HTTP | WebSocket | Crypto for private fields |
|---|---|---|---|
| Samsung Tizen / LG webOS / browser TVs | `fetch` | `WebSocket` | Web Crypto (`crypto.subtle`) — needs HTTPS app origin |
| Android TV (Kotlin) | OkHttp / Ktor | OkHttp `WebSocket` | `KeyPairGenerator("EC")` + `KeyAgreement("ECDH")`, HKDF (Tink or BouncyCastle), `Cipher("AES/GCM/NoPadding")` |
| Apple tvOS (Swift) | `URLSession` | `URLSessionWebSocketTask` | CryptoKit: `P256.KeyAgreement`, `HKDF<SHA256>`, `AES.GCM` |
| Unity / C# | `UnityWebRequest` / `HttpClient` | `ClientWebSocket` | `ECDiffieHellman`, `HKDF.DeriveKey`, `AesGcm` (.NET 5+) |
| Roku (BrightScript) | `roUrlTransfer` | no native WebSocket | Use standard (non-private) mode via a small proxy, or wait for the planned HTTP polling fallback |

---

## Error codes

HTTP errors from the relay are JSON: `{ "error": "<code>" }`.

| Code | HTTP | Meaning |
|---|---|---|
| `origin_not_allowed` | 403 | Your browser origin is not in `PHONEKEY_ALLOWED_ORIGINS` |
| `unavailable` | 404 | Session expired, used, or never existed |
| `invalid_capability` | 401 | Wrong submit or receive secret |
| `not_ready` | 409 | No receiver connected yet, or a delivery is in progress |
| `too_large` | 413 | Body over 12 KB or envelope over 8 KiB |
| `delivery_failed` | 503 | Receiver didn't acknowledge within 5 seconds |
| `invalid_request` / other | 400 | Malformed JSON or invalid `ttlSeconds` |

WebSocket close codes: `4003` authentication failed or timed out, `4001` replaced by a newer receiver for the same session, `1003` binary frames are not allowed, `1007` invalid JSON.

---

## Checklist for a good integration

- [ ] Show the QR code **next to the field** it fills, with a short hint ("Scan to type on your phone").
- [ ] Keep the on-screen keyboard available too — PhoneKey is a shortcut, not a replacement.
- [ ] Use `private: true` for passwords, PINs, and anything secret.
- [ ] Keep `receiveSecret` and your private key **in memory only**. Never log them, the QR link, or the value.
- [ ] Show a countdown or create a new code when the old one expires.
- [ ] Cancel the request when the user leaves the screen.
- [ ] In production use **HTTPS + WSS** for both the relay and the entry page.
- [ ] Don't add analytics or third-party scripts to the phone entry page if you host your own.

## Self-hosting the relay

The relay is one file with one dependency (`ws`) and no database:

```bash
PHONEKEY_RELAY_PORT=8787 \
PHONEKEY_ALLOWED_ORIGINS=https://tv-app.example.com \
node relay/server.mjs
```

Put it behind a TLS-terminating proxy (Caddy, nginx, a cloud load balancer) that supports WebSockets, and disable request/URL logging. Host the web app's `/enter` page with `NEXT_PUBLIC_PHONEKEY_RELAY_URL` pointing at your relay. See [`architecture.md`](architecture.md) and [`../SECURITY.md`](../SECURITY.md) for production requirements.
