#!/usr/bin/env python3
"""PhoneKey receiver in Python — shows the protocol works from any language.

This is what a native TV app, a set-top box service, a kiosk, or a game would do
when it is NOT a web page: talk to the relay directly over HTTP + WebSocket.

    pip install -r requirements.txt
    python receiver.py --label "Wi-Fi password" --private

Options:
    --relay  URL of the PhoneKey relay        (default http://localhost:8787)
    --entry  URL of the phone entry page      (default http://localhost:3000/enter)
    --label  Text shown above the phone field (default "Search")
    --private  Mask the field and encrypt it end to end
    --max    Maximum number of characters     (default 256)

See docs/building-a-client.md for the step-by-step explanation.
"""

import argparse
import asyncio
import base64
import json
import sys
import urllib.parse
import urllib.request

import websockets  # pip install websockets

try:
    import qrcode  # optional: prints the QR code in the terminal
except ImportError:  # pragma: no cover
    qrcode = None


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def unb64url(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def create_session(relay: str, ttl: int = 180) -> dict:
    """Step 1: ask the relay for a one-time session."""
    request = urllib.request.Request(
        f"{relay}/v1/sessions",
        data=json.dumps({"ttlSeconds": ttl}).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(request) as response:
        return json.load(response)


class PrivateKey:
    """Step 2 (private fields only): a throwaway P-256 key pair for this one request."""

    def __init__(self):
        from cryptography.hazmat.primitives.asymmetric import ec
        from cryptography.hazmat.primitives import serialization

        self._ec = ec
        self.key = ec.generate_private_key(ec.SECP256R1())
        raw = self.key.public_key().public_bytes(
            serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
        )
        self.public_b64 = b64url(raw)

    def decrypt(self, envelope: dict, session_id: str) -> str:
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.ciphers.aead import AESGCM
        from cryptography.hazmat.primitives.kdf.hkdf import HKDF

        if envelope.get("algorithm") != "P256-HKDF-SHA256-A256GCM":
            raise ValueError("unsupported algorithm")
        phone_key = self._ec.EllipticCurvePublicKey.from_encoded_point(
            self._ec.SECP256R1(), unb64url(envelope["clientPublicKey"])
        )
        shared = self.key.exchange(self._ec.ECDH(), phone_key)
        aes_key = HKDF(
            algorithm=hashes.SHA256(),
            length=32,
            salt=unb64url(envelope["salt"]),
            info=f"PhoneKey:v1:{session_id}".encode(),
        ).derive(shared)
        aad = f"PhoneKey:v1:{session_id}:encrypted".encode()
        plain = AESGCM(aes_key).decrypt(unb64url(envelope["iv"]), unb64url(envelope["ciphertext"]), aad)
        return plain.decode()


def phone_link(entry: str, session: dict, label: str, max_len: int, key: "PrivateKey | None") -> str:
    """Step 3: build the QR link. Secrets go after '#', so they never reach a web server."""
    fields = {
        "v": "1",
        "sid": session["sessionId"],
        "st": session["submitSecret"],  # submit capability only — never the receive secret
        "label": label,
        "private": "1" if key else "0",
        "max": str(max_len),
    }
    if key:
        fields["pk"] = key.public_b64
    return f"{entry}#{urllib.parse.urlencode(fields)}"


async def receive(relay: str, session: dict, max_len: int, key: "PrivateKey | None") -> str:
    """Steps 5–7: listen on the WebSocket, decode the value, acknowledge it."""
    ws_url = relay.replace("http", "ws", 1) + "/v1/events"
    async with websockets.connect(ws_url) as ws:
        await ws.send(json.dumps({
            "type": "authenticate",
            "protocolVersion": 1,
            "sessionId": session["sessionId"],
            "receiveSecret": session["receiveSecret"],
        }))
        async for raw in ws:
            event = json.loads(raw)
            kind = event.get("type")
            if kind == "ready":
                print("Waiting for the phone…", file=sys.stderr)
            elif kind == "phone_opened":
                print("Phone opened the form.", file=sys.stderr)
            elif kind == "submission":
                envelope = event["envelope"]
                value = key.decrypt(envelope, session["sessionId"]) if envelope["mode"] == "encrypted" else envelope["value"]
                if len(value) > max_len:
                    raise ValueError("value longer than requested")
                await ws.send(json.dumps({"type": "acknowledge", "submissionId": event["submissionId"]}))
                return value
            elif kind in ("expired", "cancelled", "server_closing"):
                raise RuntimeError(f"request {kind}")
    raise RuntimeError("connection closed before a value arrived")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--relay", default="http://localhost:8787")
    parser.add_argument("--entry", default="http://localhost:3000/enter")
    parser.add_argument("--label", default="Search")
    parser.add_argument("--private", action="store_true")
    parser.add_argument("--max", type=int, default=256)
    parser.add_argument("--link-file", help="also write the phone link to this file (useful for tests)")
    args = parser.parse_args()

    session = create_session(args.relay)
    key = PrivateKey() if args.private else None
    link = phone_link(args.entry, session, args.label, args.max, key)

    # Step 4: show the QR code (drawn locally, never sent to a QR web service).
    if qrcode:
        qr = qrcode.QRCode(border=2)
        qr.add_data(link)
        qr.print_ascii(out=sys.stderr, invert=True)
    print(f"Or open on the phone: {link}", file=sys.stderr)
    if args.link_file:
        with open(args.link_file, "w") as handle:
            handle.write(link)

    value = asyncio.run(receive(args.relay, session, args.max, key))
    print(value)


if __name__ == "__main__":
    main()
