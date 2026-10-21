# Security policy

## Reporting a vulnerability

Please do not open a public issue for a suspected vulnerability. Until a dedicated security address is configured, contact the repository owner privately and include affected versions, reproduction steps, impact, and any suggested mitigation.

## Security properties

PhoneKey is designed to:

- avoid accounts, cookies, persistent identifiers, and stored user input;
- keep session state in memory for no longer than five minutes;
- separate submit and receive capabilities;
- keep labels and QR parameters in the browser fragment;
- encrypt private-field values end to end; and
- remove session material after completion, cancellation, expiry, or shutdown.

Deployments must use HTTPS/WSS, restrict allowed origins, disable request-body logging, redact URLs and headers, bound connections and payloads, and keep the entry route free of analytics and third-party scripts. The local development configuration is not production hardened.
