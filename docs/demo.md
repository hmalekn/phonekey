# Demo walkthrough

These screenshots were captured from the working v0.1 prototype (`npm run relay` + `npm run dev`), with the TV side in a desktop browser and the phone side in an iPhone-sized browser. Every value shown was really sent through the relay.

## The product page

![PhoneKey landing page](images/landing.png)

The landing page explains the idea and contains a **live sample TV** that uses the real service.

## Standard field — "Email address"

**1. The TV app creates a one-time request and shows a QR code.** The countdown shows how long the code stays valid (180 s by default).

![Sample TV showing a QR code](images/tv-qr.png)

**2. The user scans the code. A simple form opens in the phone browser** — no app, no sign-in. The label comes from the TV.

| Form opens | User types |
|---|---|
| ![Phone form, empty](images/phone-form.png) | ![Phone form with an email typed](images/phone-typed.png) |

As soon as the form opens, the TV shows **"Phone connected — ready for input"**:

![Sample TV after the phone opened the form](images/tv-phone-opened.png)

**3. The user taps "Send to TV".** The TV receives the value instantly, and the request is closed.

| Phone | TV |
|---|---|
| ![Phone showing Sent to your TV](images/phone-sent.png) | ![TV showing the received value](images/tv-received.png) |

**4. The code can't be used again.** Opening the same link and submitting again is refused:

![Phone showing the code was already used](images/phone-reuse-blocked.png)

## Private field — "Wi-Fi password"

When the TV marks the field as **private**, the phone masks the input (with a Show/Hide button) and **encrypts the value in the browser** before sending. Only the requesting TV holds the key; the relay sees only ciphertext.

| Phone (private field) | TV (value received, kept masked on screen) |
|---|---|
| ![Phone with a masked, encrypted password field](images/phone-private.png) | ![TV after receiving the private value](images/tv-received-private.png) |

> Private fields need a secure context (HTTPS, or `localhost`). On the same-Wi-Fi demo (`npm run demo`, plain HTTP over the LAN) the private toggle is disabled on purpose.

## The whole flow

![TV QR → phone form → TV receives](images/flow.png)

## Try it yourself

```bash
npm install
npm run demo      # prints a URL for your computer and one for your phone (same Wi-Fi)
```

Open the computer URL, press **Create PhoneKey request**, and scan the code with your phone camera.
