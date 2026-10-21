# Contributing to PhoneKey

Thanks for helping! PhoneKey is small on purpose, so the most valuable contributions keep it simple, private, and easy to integrate.

## Good first contributions

- Test the demo on a real TV browser, console browser, or phone and report what happens.
- Write a receiver example for another platform (Kotlin/Android TV, Swift/tvOS, C#/Unity, Tizen, webOS…) in `examples/`.
- Improve docs or fix unclear wording.
- Add tests — especially a relay integration test (create → authenticate → submit → acknowledge → session deleted).

## Set up

```bash
npm install
npm run relay   # terminal 1
npm run dev     # terminal 2
```

Use `npm run demo` to test with a phone on the same Wi-Fi.

## Before opening a pull request

Run all checks:

```bash
npm run lint
npx tsc --noEmit
npm run test:full
```

Keep pull requests focused, explain *why* in the description, and update the docs in `docs/` when behaviour or the protocol changes.

## Rules that must not be broken

These are the project's core promises. Pull requests that weaken them will not be merged without an explicit, documented product decision:

- No companion app requirement.
- No user or developer accounts.
- No persistent storage of submitted values or user information.
- One-time, short-lived requests.
- Separate submit and receive secrets; the receive secret never appears in a QR code.
- End-to-end encryption for private fields.
- No analytics, ads, or third-party scripts on the phone entry page (`/enter`).
- Never log secrets, QR links/fragments, or submitted values.
- New input types (pointer, buttons, gestures, gamepad) get their own versioned protocol — don't extend the text envelope.

## Protocol changes

The wire protocol is public and other people build clients against it. Changes to [`docs/protocol.md`](docs/protocol.md) need a version bump or must be strictly backward compatible. Unknown versions and malformed fields must fail closed.

## Security issues

Please don't open public issues for vulnerabilities. Follow [SECURITY.md](SECURITY.md).

## License

By contributing you agree that your contributions are licensed under the [Apache License 2.0](LICENSE).
