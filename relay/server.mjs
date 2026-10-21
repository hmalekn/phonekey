import http from "node:http";
import { WebSocketServer } from "ws";
import { SessionStore } from "./session-store.mjs";

const port = Number(process.env.PHONEKEY_RELAY_PORT || 8787);
const allowedOrigins = new Set(
  (process.env.PHONEKEY_ALLOWED_ORIGINS || "http://localhost:3000,http://127.0.0.1:3000")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
);
const store = new SessionStore();

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": allowedOrigins.has(origin) ? origin : "null",
    "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  };
}

function send(res, status, body, origin = "") {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...cors(origin) });
  res.end(JSON.stringify(body));
}

async function readJson(req, maxBytes = 12_000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw Object.assign(new Error("too_large"), { status: 413 });
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    throw Object.assign(new Error("invalid_request"), { status: 400 });
  }
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || "";
  if (req.method === "OPTIONS") {
    res.writeHead(204, cors(origin));
    return res.end();
  }
  if (origin && !allowedOrigins.has(origin)) return send(res, 403, { error: "origin_not_allowed" }, origin);

  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const parts = url.pathname.split("/").filter(Boolean);

  try {
    if (req.method === "GET" && url.pathname === "/health") {
      return send(res, 200, { status: "ok" }, origin);
    }

    if (req.method === "POST" && url.pathname === "/v1/sessions") {
      const body = await readJson(req);
      return send(res, 201, store.create(body.ttlSeconds), origin);
    }

    if (parts[0] === "v1" && parts[1] === "sessions" && parts[2]) {
      const session = store.get(parts[2]);
      if (!session) return send(res, 404, { error: "unavailable" }, origin);

      if (req.method === "POST" && parts[3] === "opened") {
        const body = await readJson(req);
        if (!store.authorize(session, body.submitSecret, "submit")) return send(res, 401, { error: "invalid_capability" }, origin);
        if (session.socket?.readyState === 1) session.socket.send(JSON.stringify({ type: "phone_opened" }));
        return send(res, 204, {}, origin);
      }

      if (req.method === "POST" && parts[3] === "submission") {
        const body = await readJson(req);
        if (!store.authorize(session, body.submitSecret, "submit")) return send(res, 401, { error: "invalid_capability" }, origin);
        if (!session.ready || session.socket?.readyState !== 1) return send(res, 409, { error: "not_ready" }, origin);
        if (session.delivering) return send(res, 409, { error: "not_ready" }, origin);

        const encodedSize = Buffer.byteLength(JSON.stringify(body.envelope || {}));
        if (!body.envelope || encodedSize > 8_192) return send(res, 413, { error: "too_large" }, origin);

        session.delivering = true;
        const submissionId = crypto.randomUUID();
        const ack = new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("delivery_failed")), 5_000);
          session.pending = {
            submissionId,
            resolve: () => { clearTimeout(timer); resolve(); },
            reject: (error) => { clearTimeout(timer); reject(error); },
          };
        });

        session.socket.send(JSON.stringify({ type: "submission", submissionId, envelope: body.envelope }));
        try {
          await ack;
          session.pending = null;
          store.complete(session.sessionId);
          return send(res, 200, { status: "completed" }, origin);
        } catch {
          session.pending = null;
          session.delivering = false;
          return send(res, 503, { error: "delivery_failed" }, origin);
        }
      }

      if (req.method === "DELETE") {
        const body = await readJson(req);
        if (!store.authorize(session, body.receiveSecret, "receive")) return send(res, 401, { error: "invalid_capability" }, origin);
        store.remove(session.sessionId, "cancelled");
        return send(res, 204, {}, origin);
      }
    }

    return send(res, 404, { error: "not_found" }, origin);
  } catch (error) {
    return send(res, error.status || 400, { error: error.message || "invalid_request" }, origin);
  }
});

const sockets = new WebSocketServer({ noServer: true, maxPayload: 12_000 });
server.on("upgrade", (req, socket, head) => {
  const origin = req.headers.origin || "";
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  if ((origin && !allowedOrigins.has(origin)) || url.pathname !== "/v1/events") {
    socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
    return socket.destroy();
  }
  sockets.handleUpgrade(req, socket, head, (ws) => sockets.emit("connection", ws));
});

sockets.on("connection", (socket) => {
  const timer = setTimeout(() => socket.close(4003, "Authentication timeout"), 5_000);
  let active = null;
  socket.on("message", (raw, isBinary) => {
    if (isBinary) return socket.close(1003, "Text frames only");
    let message;
    try { message = JSON.parse(raw.toString()); } catch { return socket.close(1007, "Invalid JSON"); }

    if (!active) {
      if (message.type !== "authenticate") return socket.close(4003, "Authenticate first");
      const session = store.get(message.sessionId);
      if (!session || !store.authorize(session, message.receiveSecret, "receive")) return socket.close(4003, "Invalid capability");
      clearTimeout(timer);
      active = session;
      store.attachReceiver(session, socket);
      socket.send(JSON.stringify({ type: "ready", expiresAt: new Date(session.expiresAt).toISOString() }));
      return;
    }

    if (message.type === "acknowledge" && active.pending?.submissionId === message.submissionId) {
      active.pending.resolve();
    } else if (message.type === "cancel") {
      store.remove(active.sessionId, "cancelled");
    }
  });
  socket.on("close", () => active && store.detachReceiver(active, socket));
});

const sweepTimer = setInterval(() => store.sweep(), 10_000);
server.listen(port, "0.0.0.0", () => console.log(`PhoneKey relay ready at http://localhost:${port}`));

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    clearInterval(sweepTimer);
    store.close();
    server.close(() => process.exit(0));
  });
}
