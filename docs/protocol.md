# PhoneKey protocol v1

PhoneKey v1 transfers one text value from a phone browser to a requesting screen. The receiver creates a short-lived session, places the phone capability in a QR URL fragment, listens for one submission, acknowledges it, and then the relay destroys the session.

## Roles

- **Receiver:** the TV, console, or sample web application requesting text.
- **Phone:** the browser opened by the QR code or direct link.
- **Relay:** an untrusted, short-lived message broker. It never receives the field label or private plaintext.

## Session creation

`POST /v1/sessions`

```json
{ "ttlSeconds": 180 }
```

The relay returns a random session identifier and two independent bearer capabilities:

```json
{
  "protocolVersion": 1,
  "sessionId": "…",
  "submitSecret": "…",
  "receiveSecret": "…",
  "expiresAt": "2026-10-20T20:00:00.000Z"
}
```

Only SHA-256 digests of the two secrets are retained by the relay.

## QR payload

The receiver encodes request data after the URL fragment marker so browsers do not send it in HTTP requests:

```text
https://phonekey.example/enter#v=1&sid=…&st=…&label=Search&private=0&max=256
```

Fields are `v` (version), `sid` (session ID), `st` (submit capability), `label`, `private`, `max`, and—when private—`pk` (the receiver's ephemeral P-256 public key). The fragment is sensitive and must not be logged or copied into analytics.

## Receiver connection

The receiver opens `/v1/events` over WSS and sends:

```json
{ "type": "authenticate", "sessionId": "…", "receiveSecret": "…" }
```

The relay answers with `ready`. Submissions are delivered as `{ "type": "submission", "submissionId": "…", "envelope": { … } }`. After validating or decrypting the envelope, the receiver sends `{ "type": "acknowledge", "submissionId": "…" }`. A successful acknowledgement completes and deletes the session.

## Submission

The phone may report that its form opened with `POST /v1/sessions/:id/opened`. It submits exactly once with `POST /v1/sessions/:id/submission`:

```json
{ "submitSecret": "…", "envelope": { "mode": "plain", "value": "hello" } }
```

Private requests use an encrypted envelope containing `clientPublicKey`, `salt`, `iv`, and `ciphertext`. The browser derives an AES-256-GCM key using ephemeral P-256 ECDH and HKDF-SHA-256. Associated data binds the ciphertext to the protocol version, session, and encrypted mode.

## Limits and lifecycle

- Session lifetime: 30–300 seconds; default 180 seconds.
- Label: at most 80 characters.
- Text: at most 4,096 characters, with a smaller receiver-selected maximum allowed.
- Encoded envelope: at most 8 KiB.
- Delivery acknowledgement timeout: 5 seconds.
- Sessions end on acknowledgement, cancellation, expiry, relay shutdown, or explicit deletion.

Unknown versions and malformed fields must fail closed. Future pointer, button, gesture, and gamepad channels should use separately versioned schemas and rate limits rather than extending the text envelope implicitly.
