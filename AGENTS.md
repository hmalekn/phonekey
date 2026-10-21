# PhoneKey agent instructions

Read `AI_HANDOFF.md` before making changes. It contains the product history, architecture, protocol, runtime state, verification results, limitations, and recommended next work.

Preserve these non-negotiable properties:

- no companion application requirement;
- no user or developer account requirement;
- no persistent storage of submitted values or user information;
- one-time, short-lived requests;
- separate submit and receive capabilities;
- end-to-end encryption for private fields in secure browser contexts;
- no analytics, ads, or third-party scripts on the phone entry route; and
- separately versioned protocols for any future pointer, button, gesture, or gamepad input.

Before editing, inspect `git status`. Use `npm run demo` for Mac-to-iPhone testing. The command detects the current Wi-Fi address, so do not hardcode an IP address. Run lint, TypeScript, tests, and the production build before handing off code changes.
