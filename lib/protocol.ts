export const PROTOCOL_VERSION = 1;

export type SessionResponse = {
  protocolVersion: 1;
  sessionId: string;
  submitSecret: string;
  receiveSecret: string;
  expiresAt: string;
};

export type PlainEnvelope = { mode: "plain"; value: string };
export type EncryptedEnvelope = {
  mode: "encrypted";
  algorithm: "P256-HKDF-SHA256-A256GCM";
  clientPublicKey: string;
  salt: string;
  iv: string;
  ciphertext: string;
};
export type SubmissionEnvelope = PlainEnvelope | EncryptedEnvelope;

export type RequestOptions = {
  label: string;
  private?: boolean;
  maxLength?: number;
  ttlSeconds?: number;
};

export type PhonePayload = {
  v: "1";
  sid: string;
  st: string;
  label: string;
  private: "0" | "1";
  max: string;
  pk?: string;
};

export class PhoneKeyError extends Error {
  constructor(public code: string, message: string) {
    super(message);
    this.name = "PhoneKeyError";
  }
}

export function encodePhonePayload(payload: PhonePayload) {
  return new URLSearchParams(payload as unknown as Record<string, string>).toString();
}

export function parsePhonePayload(fragment: string): PhonePayload {
  const values = new URLSearchParams(fragment.replace(/^#/, ""));
  const payload = Object.fromEntries(values) as Partial<PhonePayload>;
  if (payload.v !== "1" || !payload.sid || !payload.st || !payload.label || !payload.max) {
    throw new PhoneKeyError("invalid_link", "This PhoneKey link is incomplete or unsupported.");
  }
  if (payload.private !== "0" && payload.private !== "1") {
    throw new PhoneKeyError("invalid_link", "This PhoneKey link has an invalid privacy mode.");
  }
  const max = Number(payload.max);
  if (!Number.isInteger(max) || max < 1 || max > 4096 || payload.label.length > 80) {
    throw new PhoneKeyError("invalid_link", "This PhoneKey link contains invalid field settings.");
  }
  if (payload.private === "1" && !payload.pk) {
    throw new PhoneKeyError("invalid_link", "This private request is missing its encryption key.");
  }
  return payload as PhonePayload;
}
