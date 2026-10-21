import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const encode = (bytes) => bytes.toString("base64url");
const digest = (value) => createHash("sha256").update(value).digest();

export class SessionStore {
  constructor({ defaultTtlSeconds = 180, minTtlSeconds = 30, maxTtlSeconds = 300 } = {}) {
    this.sessions = new Map();
    this.defaultTtlSeconds = defaultTtlSeconds;
    this.minTtlSeconds = minTtlSeconds;
    this.maxTtlSeconds = maxTtlSeconds;
  }

  create(ttlSeconds = this.defaultTtlSeconds) {
    if (!Number.isInteger(ttlSeconds) || ttlSeconds < this.minTtlSeconds || ttlSeconds > this.maxTtlSeconds) {
      throw new RangeError(`ttlSeconds must be between ${this.minTtlSeconds} and ${this.maxTtlSeconds}`);
    }

    const sessionId = encode(randomBytes(18));
    const submitSecret = encode(randomBytes(24));
    const receiveSecret = encode(randomBytes(24));
    const expiresAt = Date.now() + ttlSeconds * 1000;

    this.sessions.set(sessionId, {
      sessionId,
      submitHash: digest(submitSecret),
      receiveHash: digest(receiveSecret),
      expiresAt,
      socket: null,
      ready: false,
      delivering: false,
      pending: null,
    });

    return {
      protocolVersion: 1,
      sessionId,
      submitSecret,
      receiveSecret,
      expiresAt: new Date(expiresAt).toISOString(),
    };
  }

  get(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    if (session.expiresAt <= Date.now()) {
      this.remove(sessionId, "expired");
      return null;
    }
    return session;
  }

  authorize(session, secret, kind) {
    if (!session || typeof secret !== "string") return false;
    const actual = digest(secret);
    const expected = kind === "submit" ? session.submitHash : session.receiveHash;
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }

  attachReceiver(session, socket) {
    if (session.socket && session.socket !== socket) session.socket.close(4001, "Receiver replaced");
    session.socket = socket;
    session.ready = true;
  }

  detachReceiver(session, socket) {
    if (session.socket === socket) {
      session.socket = null;
      session.ready = false;
    }
  }

  complete(sessionId) {
    this.remove(sessionId, "completed");
  }

  remove(sessionId, reason = "cancelled") {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    this.sessions.delete(sessionId);
    if (session.pending) session.pending.reject(new Error(reason));
    if (session.socket?.readyState === 1) {
      session.socket.send(JSON.stringify({ type: reason }));
      session.socket.close(1000, reason);
    }
    session.submitHash.fill(0);
    session.receiveHash.fill(0);
  }

  sweep() {
    for (const [id, session] of this.sessions) {
      if (session.expiresAt <= Date.now()) this.remove(id, "expired");
    }
  }

  close() {
    for (const id of [...this.sessions.keys()]) this.remove(id, "server_closing");
  }
}
