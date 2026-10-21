import QRCode from "qrcode";
import { createTvKeyPair, decryptFromPhone } from "./crypto";
import {
  encodePhonePayload,
  PhoneKeyError,
  PROTOCOL_VERSION,
  type RequestOptions,
  type SessionResponse,
  type SubmissionEnvelope,
} from "./protocol";

export type PhoneKeyRequest = {
  qrDataUrl: string;
  phoneUrl: string;
  expiresAt: Date;
  result: Promise<string>;
  cancel: () => Promise<void>;
  onStatus: (listener: (status: string) => void) => () => void;
};

export class PhoneKeyClient {
  constructor(
    private relayUrl = process.env.NEXT_PUBLIC_PHONEKEY_RELAY_URL,
    private phoneBaseUrl?: string,
  ) {}

  async requestText(options: RequestOptions): Promise<PhoneKeyRequest> {
    const relayUrl = this.relayUrl || `${location.protocol}//${location.hostname}:8787`;
    const label = options.label.trim();
    if (!label || label.length > 80) throw new PhoneKeyError("invalid_label", "Label must contain 1 to 80 characters.");
    const maxLength = options.maxLength ?? 256;
    if (!Number.isInteger(maxLength) || maxLength < 1 || maxLength > 4096) throw new PhoneKeyError("invalid_length", "Maximum length must be 1 to 4096.");

    const response = await fetch(`${relayUrl}/v1/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ttlSeconds: options.ttlSeconds ?? 180 }),
    });
    if (!response.ok) throw new PhoneKeyError("create_failed", "Could not create a PhoneKey request.");
    const session = await response.json() as SessionResponse;
    const key = options.private ? await createTvKeyPair() : null;
    const configuredSite = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
    const baseUrl = this.phoneBaseUrl || (configuredSite ? `${configuredSite}/enter` : `${location.origin}/enter`);
    const fragment = encodePhonePayload({
      v: "1",
      sid: session.sessionId,
      st: session.submitSecret,
      label,
      private: options.private ? "1" : "0",
      max: String(maxLength),
      ...(key ? { pk: key.publicKey } : {}),
    });
    const phoneUrl = `${baseUrl}#${fragment}`;
    const qrDataUrl = await QRCode.toDataURL(phoneUrl, { width: 560, margin: 4, errorCorrectionLevel: "M", color: { dark: "#10231c", light: "#ffffff" } });
    const listeners = new Set<(status: string) => void>();
    const notify = (status: string) => listeners.forEach((listener) => listener(status));
    const socketUrl = relayUrl.replace(/^http/, "ws") + "/v1/events";
    const socket = new WebSocket(socketUrl);

    let resolveResult!: (value: string) => void;
    let rejectResult!: (error: Error) => void;
    const result = new Promise<string>((resolve, reject) => { resolveResult = resolve; rejectResult = reject; });
    const expiryTimer = window.setTimeout(() => {
      socket.close();
      rejectResult(new PhoneKeyError("expired", "This PhoneKey request expired."));
      notify("expired");
    }, Math.max(0, new Date(session.expiresAt).getTime() - Date.now()));

    socket.addEventListener("open", () => socket.send(JSON.stringify({
      type: "authenticate",
      protocolVersion: PROTOCOL_VERSION,
      sessionId: session.sessionId,
      receiveSecret: session.receiveSecret,
    })));
    socket.addEventListener("message", async ({ data }) => {
      const event = JSON.parse(String(data));
      if (event.type === "ready" || event.type === "phone_opened") return notify(event.type);
      if (event.type === "submission") {
        try {
          const envelope = event.envelope as SubmissionEnvelope;
          const value = envelope.mode === "encrypted"
            ? await decryptFromPhone(envelope, key!.pair.privateKey, session.sessionId)
            : envelope.value;
          if (new TextEncoder().encode(value).length > 4096 || value.length > maxLength) throw new Error("Value exceeded request limits");
          socket.send(JSON.stringify({ type: "acknowledge", submissionId: event.submissionId }));
          clearTimeout(expiryTimer);
          notify("completed");
          resolveResult(value);
        } catch {
          rejectResult(new PhoneKeyError("decryption_failed", "The submitted value could not be verified."));
          socket.close();
        }
      }
      if (["expired", "cancelled", "server_closing"].includes(event.type)) {
        clearTimeout(expiryTimer);
        rejectResult(new PhoneKeyError(event.type, `PhoneKey request ${event.type}.`));
        notify(event.type);
      }
    });
    socket.addEventListener("error", () => notify("connection_error"));

    return {
      qrDataUrl,
      phoneUrl,
      expiresAt: new Date(session.expiresAt),
      result,
      onStatus(listener) { listeners.add(listener); return () => listeners.delete(listener); },
      cancel: async () => {
        clearTimeout(expiryTimer);
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "cancel" }));
        await fetch(`${relayUrl}/v1/sessions/${session.sessionId}`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ receiveSecret: session.receiveSecret }),
        }).catch(() => undefined);
        socket.close();
      },
    };
  }
}
