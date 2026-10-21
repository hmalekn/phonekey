# PhoneKey project handoff for AI agents

Updated: October 21, 2026

PhoneKey is a working local prototype for transferring text from a phone browser to a TV, console, or other big-screen application. The user wants a free, open service that requires no installed companion application, user account, pairing ceremony, or developer registration. The current vertical slice implements the QR-to-phone-to-screen path and is intentionally small enough to test on a Mac and iPhone connected to the same Wi-Fi.

The prototype works locally. It is not deployed or production hardened. It is published as an open-source Git repository.

# Product context

## Problem

Typing on Smart TVs and game consoles is slow because users move a remote-controlled cursor across an on-screen keyboard. Email addresses, Wi-Fi passwords, searches, and complex passwords are especially painful. Users already have a phone with a fast keyboard, but existing handoff methods often require a companion application, an account, device pairing, or a platform-specific SDK.

## Product direction

When a TV or console needs text, it creates a short-lived PhoneKey request and displays a QR code. The QR code opens a focused form in the phone browser. The user types and submits, and the requesting screen receives the value immediately through a live WebSocket connection. The request then disappears.

The project was initially discussed under the name TypeCast. PhoneKey was selected because the long-term vision extends beyond text entry to phone-based pointer, remote-control, gesture, and gamepad input for TVs and consoles.

## Original requirements

1. No new application installation.
2. No user account.
3. Show a field label, text input, and submit button.
4. Be open source.
5. Include a sample web application using the service.
6. Do not store user information.

## Additional product constraints established during implementation

- The first release is text-only.
- Sessions are one-time and expire quickly.
- Private fields use end-to-end encryption when the pages run in secure browser contexts.
- The QR invitation and its fragment are bearer credentials and must be treated as sensitive.
- Advertising is deferred. If added later, ads must run only after successful delivery and must be isolated from the entry page so third-party code cannot see the label, URL fragment, or typed value.
- Pointer, button, gesture, and gamepad input must use separately versioned, rate-limited protocols. They must not be added casually to the one-shot text envelope.

# Chosen solution and rationale

The chosen MVP architecture is a browser form plus a short-lived relay:

```text
TV or console web client          Phone browser
┌──────────────────────┐          ┌─────────────────────┐
│ Create session       │── QR ───▶│ Open /enter         │
│ Render QR locally    │          │ Type and submit     │
│ Listen over WebSocket│◀─────────│ HTTPS POST          │
└──────────┬───────────┘          └──────────┬──────────┘
           └──────────────┬─────────────────┘
                          ▼
                In-memory relay service
```

This design was selected because it satisfies the no-install and no-account requirements while remaining universal across platforms with a camera and browser. A relay is more dependable for the MVP than direct peer-to-peer discovery and avoids requiring the TV and phone to negotiate local networking protocols.

Alternatives considered but intentionally not selected for the first release include WebRTC data channels, mDNS or local-network discovery, Bluetooth, platform-specific companion applications, AirPlay or Google Cast integrations, SMS or email links, cloud clipboard products, and vendor remote-control APIs. Those options add pairing, permissions, platform dependencies, infrastructure, or reliability edge cases that conflict with the simple universal handoff goal.

# Repository and runtime

## Location

The repository root (clone it anywhere).

## Current technology choices

- Node.js 22 or newer
- TypeScript
- React 19
- Next.js 16 application conventions
- Vinext and Vite for Cloudflare Worker-compatible local/build output
- `ws` for the relay WebSocket server
- `qrcode` for local QR generation
- Browser Web Crypto for P-256 ECDH, HKDF-SHA-256, and AES-256-GCM
- Node's built-in test runner
- ESLint
- Apache License 2.0

The current package version is `0.1.0`. The implementation uses Next `^16.4.2`, React `19.2.6`, and Vinext `0.0.50` at the time of this handoff.

## Local network demo

`npm run demo` prints URLs such as:

```text
Web application:    http://<wifi-address>:3000/
Demo section:       http://<wifi-address>:3000/#demo
Relay health:       http://<wifi-address>:8787/health
```

## Start commands

The easiest Mac-to-iPhone workflow is:

```bash
npm install
npm run demo
```

`npm run demo` starts both the relay and web application, prints the Mac and iPhone URLs, binds the website to the current LAN address, and permits that origin at the relay.

The services can also be run separately:

```bash
npm run relay
npm run dev
```

Other commands:

```bash
npm run lint
npx tsc --noEmit
npm test
npm run build
npm run test:full
```

# Implemented user experience

## Product and sample page

`app/page.tsx` is the PhoneKey product page. It contains:

- the PhoneKey brand and product positioning;
- a visual TV-to-phone handoff illustration;
- an interactive live TV sample;
- a three-step explanation;
- a small developer integration example; and
- privacy-first, open-source positioning.

The visual system uses warm cream, dark forest green, and lime accents. Styling lives in `app/globals.css`. The page is responsive for desktop and phone viewports.

## Interactive TV sample

`components/sample-tv.tsx` creates a real request using `PhoneKeyClient`. The user can set a label, create a one-time request, scan a real QR code, watch connection status, cancel, and see the delivered value.

The sample includes explicit same-Wi-Fi iPhone instructions. Standard text mode is the default for the LAN demo. Private mode is disabled when the configured phone URL is plain HTTP because iOS does not expose Web Crypto to an ordinary LAN HTTP origin.

## Phone form

`app/enter/page.tsx` parses request parameters from the URL fragment, reports that the phone opened the request, displays the label and input, optionally masks private input, encrypts private input when a secure context is available, submits once, handles retryable errors, clears the value and URL fragment after success, and presents a completion state.

It does not use cookies, local storage, IndexedDB, service workers, analytics, or third-party scripts.

# Protocol and security design

The canonical protocol description is in `docs/protocol.md`. The trust-boundary summary is in `docs/architecture.md`. Security expectations are in `SECURITY.md`.

## Session creation

The receiver calls:

```text
POST /v1/sessions
```

The relay returns a protocol version, session ID, submission secret, receiving secret, and expiration time. The submission and receiving capabilities are separate random values. The relay keeps only SHA-256 digests of the capabilities.

Sessions live only in process memory and default to 180 seconds. The accepted lifetime range is 30 to 300 seconds.

## QR link

The receiving client renders a URL similar to:

```text
https://host.example/enter#v=1&sid=...&st=...&label=Search&private=0&max=256
```

The field label, submit capability, privacy flag, maximum length, and optional receiver public key stay after the fragment marker. Browsers do not send fragments in HTTP requests. The receive capability is never placed in the QR code.

## Live delivery

The receiver connects to `/v1/events` over WebSocket, authenticates using the receive capability, and waits for a single submission. The phone submits over HTTP using the submit capability. The relay forwards the envelope to the receiver and waits up to five seconds for an acknowledgement. Successful acknowledgement completes and deletes the session.

## Private fields

Private fields use ephemeral P-256 ECDH keys. The phone derives an AES-256-GCM key using HKDF-SHA-256, then encrypts the value in the browser. Associated data binds the ciphertext to protocol version 1, the session ID, and encrypted mode. The relay sees only the encrypted envelope.

Local Wi-Fi testing currently uses HTTP, which is not a secure browser context on iPhone. Therefore the local LAN demo supports standard text requests but deliberately disables private-field testing. Use an HTTPS deployment or trusted local certificate setup to test private mode on a physical phone.

## Limits and cleanup

- Label: 1 to 80 characters.
- Requested text limit: 1 to 4,096 characters.
- Encoded submission envelope: at most 8 KiB.
- Relay request body: at most 12 KB.
- WebSocket payload: at most 12 KB.
- Delivery acknowledgement timeout: five seconds.
- WebSocket authentication timeout: five seconds.
- Text WebSocket frames only.
- Completion, cancellation, expiration, and relay shutdown remove session state.

# File map

## Application

- `app/layout.tsx` — global metadata, Open Graph metadata, fonts, and layout.
- `app/page.tsx` — landing page and sample screen.
- `app/enter/page.tsx` — phone entry and submission flow.
- `app/globals.css` — all application styling and responsive rules.
- `components/sample-tv.tsx` — interactive TV-side demonstration.
- `public/og.png` — generated PhoneKey social-sharing artwork.
- `public/favicon.svg` — current favicon asset.

## Client and protocol

- `lib/phonekey-client.ts` — reusable browser receiver client, QR generation, WebSocket lifecycle, acknowledgement, cancellation, and result promise.
- `lib/protocol.ts` — protocol types, fragment encoding and validation, and error type.
- `lib/crypto.ts` — P-256 ECDH, HKDF-SHA-256, AES-GCM, base64url handling, encryption, and decryption.

## Relay

- `relay/server.mjs` — HTTP endpoints, CORS, WebSocket upgrade and authentication, delivery, acknowledgement, limits, and graceful shutdown.
- `relay/session-store.mjs` — in-memory session lifecycle, capability hashing and constant-time checks, socket attachment, expiry sweeping, and secret cleanup.

## Local iPhone testing

- `scripts/demo-lan.mjs` — detects the Wi-Fi address and launches both services with LAN-reachable URLs and the correct origin allowlist.
- `.env.example` — documented application and relay environment variables, including optional `PHONEKEY_LAN_HOST` override.

## Examples

- `examples/minimal-html-receiver/index.html` — framework-free, single-file receiver (standard and private fields).
- `examples/python-receiver/receiver.py` — raw-protocol receiver in Python, including private-field decryption.

## Documentation and policy

- `README.md` — overview, screenshots, quick start, commands, privacy defaults, and scope.
- `docs/requirements.md` — problem, solution, requirements traceability, edge cases, ranked alternatives, technology choices, roadmap.
- `docs/building-a-client.md` — integration guide for third-party receivers in any language, error codes, checklist, self-hosting.
- `docs/demo.md` and `docs/images/` — screenshot walkthrough of the prototype.
- `CONTRIBUTING.md` — setup, checks, and non-negotiable rules for contributors.
- `.github/workflows/ci.yml` — lint, type-check, build, tests, production dependency audit.
- `docs/protocol.md` — public protocol v1.
- `docs/architecture.md` — trust boundaries, production shape, and future channel guidance.
- `SECURITY.md` — vulnerability reporting and deployment requirements.
- `LICENSE` — Apache License 2.0.

## Tests

- `tests/session-store.test.mjs` — capability separation, lifetime bounds, cleanup, and expiration.
- `tests/rendered-html.test.mjs` — product and entry-route rendering smoke tests.

## Scaffold files not used by the PhoneKey MVP

The Sites/Vinext starter includes `db/`, `drizzle/`, `examples/d1/`, `app/chatgpt-auth.ts`, and related configuration. PhoneKey currently has no database and does not use those examples. A future cleanup may remove them after confirming they are not required by the build or intended hosting workflow.

# Environment variables

```text
NEXT_PUBLIC_SITE_URL
```

Public base URL used to generate phone links and metadata.

```text
NEXT_PUBLIC_PHONEKEY_RELAY_URL
```

Browser-visible HTTP or HTTPS relay base URL. The WebSocket URL is derived by changing the scheme to `ws` or `wss`.

```text
PHONEKEY_RELAY_PORT
```

Relay listening port. Defaults to `8787`.

```text
PHONEKEY_ALLOWED_ORIGINS
```

Comma-separated browser origins permitted by relay HTTP and WebSocket requests.

```text
PHONEKEY_LAN_HOST
```

Optional override for `npm run demo` when automatic Wi-Fi detection selects the wrong interface.

# Verification status

The following checks passed after the LAN demo changes:

- ESLint
- TypeScript `--noEmit`
- Six Node tests
- Vinext production build
- Local web response through the current LAN address
- Relay health response through the current LAN address
- Relay CORS response for the LAN web origin

The most recent production dependency audit reported zero production vulnerabilities. A full audit still reported transitive development-tool findings in the Vinext, Vite, Cloudflare, Wrangler, and related toolchain. Do not run `npm audit fix --force` blindly; it proposes breaking version changes. Reassess these packages before production release.

# Git state

The initial commit contains the prototype source, documentation, screenshots, and examples. Generated output (`dist/`, `.wrangler/`, `.vinext/`, `node_modules/`, `tsconfig.tsbuildinfo`) is ignored.

# Known limitations

1. The relay is a single Node process with in-memory state. Restarting it invalidates all requests.
2. The implementation has no horizontal coordination or shared ephemeral store.
3. Rate limiting, abuse detection, IP reputation controls, and connection quotas are not implemented.
4. Production TLS termination and deployment are not configured.
5. Private mode cannot be exercised on an iPhone through the plain HTTP LAN demo.
6. The WebSocket client has basic error notification but no automatic reconnect strategy.
7. Accessibility received semantic and responsive consideration but has not had a formal screen-reader or keyboard audit.
8. The demo has not been validated across TV browser engines, console browsers, Safari versions, network isolation modes, captive portals, or IPv6-only networks.
9. Advertising is not implemented.
10. The future pointer, remote-button, gesture, and gamepad channels are architectural direction only.
11. There is no published package, SDK distribution, public domain, production relay, or hosted documentation. A basic CI workflow exists but has not yet run on GitHub.

# Production requirements before launch

- Deploy the entry page and relay behind trusted HTTPS and WSS.
- Keep the `/enter` route free of analytics, advertising scripts, and other third-party code.
- Configure explicit allowed origins and reject missing or unexpected production origins according to the intended client model.
- Disable request-body logging and redact URLs, fragments, headers, and capabilities from infrastructure logs.
- Add bounded per-IP and per-session request, connection, and submission limits.
- Add abuse monitoring that records only operational metadata required for defense and does not retain submitted values.
- Decide whether the relay remains completely memory-only or uses an expiring distributed store for horizontal scaling.
- Add a deployment-level content security policy, HSTS, Permissions Policy, and tested security headers.
- Add protocol conformance and end-to-end browser tests.
- Test request expiration, receiver disconnects, duplicate submissions, slow acknowledgements, malformed ciphertext, QR photography, and replay attempts.
- Define service availability targets and an incident process.
- Publish a real repository URL, contribution guide, and private vulnerability-reporting address.

# Recommended next work

## Immediate

1. Perform the physical iPhone test using `npm run demo` and document any Safari or local-network permission issue.
2. Add an automated relay integration test that creates a session, authenticates a WebSocket receiver, submits a value, acknowledges it, and verifies session deletion.
3. Improve client cleanup so event listeners, timers, and sockets settle exactly once on every path.
4. Remove or clearly separate unused starter database examples.
5. Add a proper PhoneKey favicon.

## Before public alpha

1. Select and implement the production deployment topology.
2. Add HTTPS/WSS and test private fields on real iOS and Android devices.
3. Add rate limiting and connection quotas.
4. Add CI for lint, type-check, tests, build, and production dependency audit.
5. Publish a small framework-independent client package and a minimal integration example.
6. Add protocol compatibility tests and document error codes.

## Later expansion

Define separately versioned capabilities such as `pointer/v1`, `buttons/v1`, or `gamepad/v1`. Continuous-input channels need sequence numbers, backpressure, rate limits, immediate revocation, focus and visibility handling, and a stronger authorization model than the one-shot text endpoint.

# Acceptance criteria for the current prototype

The current prototype is successful when:

1. A Mac and iPhone are on the same Wi-Fi.
2. `npm run demo` prints a reachable LAN URL.
3. The Mac opens the LAN demo and creates a standard text request.
4. The iPhone Camera scans the displayed QR code.
5. Safari opens the labeled entry form without installation or sign-in.
6. The user submits text.
7. The Mac receives and displays the value immediately.
8. A second submission cannot reuse the completed request.
9. No submitted text survives relay completion or restart.

# Instructions for the next AI agent

Start by reading this file, `README.md`, `docs/protocol.md`, `docs/architecture.md`, and `SECURITY.md`. Then inspect `git status` before editing. Preserve the no-account, no-install, no-persistent-data constraints. Do not weaken private-field encryption, add third-party scripts to the entry page, log capabilities or values, or broaden the protocol without an explicit product decision.

If the user's IP address changed, do not edit source files. Stop the current demo process and run `npm run demo`; the script recalculates the LAN address automatically. If automatic selection is wrong, run it with `PHONEKEY_LAN_HOST` set to the correct IPv4 address.
