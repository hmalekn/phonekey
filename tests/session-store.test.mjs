import assert from "node:assert/strict";
import test from "node:test";
import { SessionStore } from "../relay/session-store.mjs";

test("creates distinct, separately authorized capabilities", () => {
  const store = new SessionStore();
  const created = store.create(180);
  const session = store.get(created.sessionId);
  assert.ok(session);
  assert.notEqual(created.submitSecret, created.receiveSecret);
  assert.equal(store.authorize(session, created.submitSecret, "submit"), true);
  assert.equal(store.authorize(session, created.submitSecret, "receive"), false);
  assert.equal(store.authorize(session, created.receiveSecret, "receive"), true);
  assert.equal(store.authorize(session, "wrong", "submit"), false);
  store.close();
});

test("enforces configured lifetime boundaries", () => {
  const store = new SessionStore();
  assert.throws(() => store.create(29), RangeError);
  assert.throws(() => store.create(301), RangeError);
  assert.doesNotThrow(() => store.create(30));
  assert.doesNotThrow(() => store.create(300));
  store.close();
});

test("completion removes session state and invalidates capabilities", () => {
  const store = new SessionStore();
  const created = store.create();
  store.complete(created.sessionId);
  assert.equal(store.get(created.sessionId), null);
});

test("expired sessions are unavailable", () => {
  const store = new SessionStore({ defaultTtlSeconds: 0, minTtlSeconds: 0, maxTtlSeconds: 1 });
  const created = store.create(0);
  assert.equal(store.get(created.sessionId), null);
});
