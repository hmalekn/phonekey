import type { EncryptedEnvelope } from "./protocol";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const asBuffer = (bytes: Uint8Array) => bytes.slice().buffer as ArrayBuffer;

function toBase64Url(bytes: ArrayBuffer | Uint8Array) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (const value of view) binary += String.fromCharCode(value);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromBase64Url(value: string) {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function deriveKey(privateKey: CryptoKey, publicKey: CryptoKey, salt: Uint8Array, sessionId: string) {
  const shared = await crypto.subtle.deriveBits({ name: "ECDH", public: publicKey }, privateKey, 256);
  const material = await crypto.subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: asBuffer(salt), info: asBuffer(encoder.encode(`PhoneKey:v1:${sessionId}`)) },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function createTvKeyPair() {
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const raw = await crypto.subtle.exportKey("raw", pair.publicKey);
  return { pair, publicKey: toBase64Url(raw) };
}

export async function encryptForTv(value: string, tvPublicKey: string, sessionId: string): Promise<EncryptedEnvelope> {
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const tvKey = await crypto.subtle.importKey("raw", asBuffer(fromBase64Url(tvPublicKey)), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pair.privateKey, tvKey, salt, sessionId);
  const aad = encoder.encode(`PhoneKey:v1:${sessionId}:encrypted`);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv: asBuffer(iv), additionalData: asBuffer(aad) }, key, asBuffer(encoder.encode(value)));
  const clientPublicKey = await crypto.subtle.exportKey("raw", pair.publicKey);
  return {
    mode: "encrypted",
    algorithm: "P256-HKDF-SHA256-A256GCM",
    clientPublicKey: toBase64Url(clientPublicKey),
    salt: toBase64Url(salt),
    iv: toBase64Url(iv),
    ciphertext: toBase64Url(ciphertext),
  };
}

export async function decryptFromPhone(envelope: EncryptedEnvelope, tvPrivateKey: CryptoKey, sessionId: string) {
  if (envelope.algorithm !== "P256-HKDF-SHA256-A256GCM") throw new Error("Unsupported encryption algorithm");
  const phoneKey = await crypto.subtle.importKey("raw", asBuffer(fromBase64Url(envelope.clientPublicKey)), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const key = await deriveKey(tvPrivateKey, phoneKey, fromBase64Url(envelope.salt), sessionId);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: asBuffer(fromBase64Url(envelope.iv)), additionalData: asBuffer(encoder.encode(`PhoneKey:v1:${sessionId}:encrypted`)) },
    key,
    asBuffer(fromBase64Url(envelope.ciphertext)),
  );
  return decoder.decode(plaintext);
}
