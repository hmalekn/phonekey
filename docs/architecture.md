# PhoneKey architecture

## Version 0.1

```text
TV / console app                 Phone browser
┌──────────────────┐             ┌─────────────────────┐
│ PhoneKey client  │── QR link ─▶│ /enter form         │
│ + ephemeral key  │             │ + ephemeral key     │
└────────┬─────────┘             └──────────┬──────────┘
         │ WSS receive capability          │ HTTPS submit capability
         └──────────────┬──────────────────┘
                        ▼
              ┌───────────────────┐
              │ In-memory relay   │
              │ No accounts or DB │
              └───────────────────┘
```

The web application supplies the landing page, interactive TV sample, phone form, and reusable browser client. The relay keeps only transient session metadata and capability hashes. A private field is encrypted between the two browsers; the relay handles only ciphertext.

## Trust boundaries

- A QR code is a bearer invitation. Anyone who can scan or photograph it can submit until the request expires.
- The receive secret must remain in receiver memory and must never appear in the QR URL.
- TLS is required outside local development to protect capabilities and ordinary, non-private fields in transit.
- The relay is trusted for availability and routing, but private-field confidentiality does not depend on it.
- Advertising, if introduced, must run only after successful delivery and must be isolated from the entry page so ad scripts cannot observe labels, fragments, or typed values.

## Production shape

The current relay is deliberately single-process and in-memory. A production service should preserve the same public protocol while adding a bounded ephemeral store, horizontal pub/sub, per-IP/session rate limits, abuse controls, health checks, and content-free logs. It must not add account identifiers, persistent request history, analytics on `/enter`, or payload logging.

## Future inputs

PhoneKey can grow beyond typing by negotiating explicit capabilities such as `pointer/v1`, `buttons/v1`, or `gamepad/v1`. Continuous input requires stricter connection authorization, sequence numbers, backpressure, event-rate limits, and immediate revocation. Those channels should not reuse the one-shot text submission endpoint.
