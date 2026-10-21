"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { PhoneKeyClient, type PhoneKeyRequest } from "@/lib/phonekey-client";

type Status = "idle" | "creating" | "ready" | "phone_opened" | "completed" | "error";

export function SampleTv() {
  const client = useMemo(() => new PhoneKeyClient(), []);
  const privateAvailable = !process.env.NEXT_PUBLIC_SITE_URL?.startsWith("http://");
  const [label, setLabel] = useState("Wi-Fi password");
  const [privateField, setPrivateField] = useState(false);
  const [request, setRequest] = useState<PhoneKeyRequest | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (!request) return;
    const update = () => setRemaining(Math.max(0, Math.ceil((request.expiresAt.getTime() - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [request]);

  async function start() {
    if (request) await request.cancel();
    setStatus("creating"); setError(""); setValue("");
    try {
      const next = await client.requestText({ label, private: privateField, maxLength: 128 });
      setRequest(next); setStatus("ready");
      next.onStatus((nextStatus) => {
        if (nextStatus === "phone_opened") setStatus("phone_opened");
        if (nextStatus === "completed") setStatus("completed");
      });
      next.result.then((result) => { setValue(result); setStatus("completed"); }).catch((cause) => {
        if (cause.code !== "cancelled") { setError(cause.message); setStatus("error"); }
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create request.");
      setStatus("error");
    }
  }

  async function cancel() {
    await request?.cancel();
    setRequest(null); setStatus("idle"); setRemaining(0);
  }

  const statusCopy = {
    idle: "Ready to create a request",
    creating: "Creating a secure request…",
    ready: "Waiting for your phone",
    phone_opened: "Phone connected — ready for input",
    completed: "Text delivered",
    error: "Connection needs attention",
  }[status];

  return (
    <div className="demo-card">
      <div className="demo-controls">
        <div><label htmlFor="field-label">Field label</label><input id="field-label" value={label} maxLength={80} onChange={(event) => setLabel(event.target.value)} /></div>
        <label className={`switch-row ${privateAvailable ? "" : "disabled"}`}><span><b>Private field</b><small>{privateAvailable ? "Mask and encrypt the value" : "Available when the demo uses HTTPS"}</small></span><input type="checkbox" checked={privateField} disabled={!privateAvailable} onChange={(event) => setPrivateField(event.target.checked)} /><i /></label>
        <button className="button primary wide" onClick={start} disabled={status === "creating"}>{request ? "Create a new code" : "Create PhoneKey request"}<span>→</span></button>
        {request && <button className="text-button" onClick={cancel}>Cancel request</button>}
        <div className="lan-checklist" aria-label="iPhone testing instructions">
          <b>Test with your iPhone</b>
          <ol><li>Keep this page open on your Mac.</li><li>Use the iPhone Camera to scan the code.</li><li>Type, submit, and watch the value arrive here.</li></ol>
        </div>
        <p className="local-note"><span>i</span> Both devices must stay on the same Wi-Fi. Standard text mode is used because local HTTP cannot provide private-field encryption.</p>
      </div>
      <div className="demo-screen">
        <div className="demo-screen-header"><span className={`status-dot ${status}`} /><b>{statusCopy}</b>{remaining > 0 && status !== "completed" && <span>{remaining}s</span>}</div>
        <div className="demo-screen-body">
          {request && status !== "completed" ? <>
            <Image className="real-qr" src={request.qrDataUrl} width={220} height={220} unoptimized alt="QR code to open this PhoneKey request" />
            <div><span className="iphone-ready">● iPHONE READY</span><h3>Scan with your phone</h3><p>Open Camera on your iPhone and point it at the code. Keep this Mac tab open while you submit.</p><small className="phone-host">Opens {new URL(request.phoneUrl).host}</small><a className="phone-link" href={request.phoneUrl} target="_blank" rel="noreferrer">Open on this Mac instead ↗</a></div>
          </> : status === "completed" ? <div className="result-panel"><span>✓</span><div><small>VALUE RECEIVED</small><h3>{privateField ? "••••••••••••" : value}</h3><p>{value.length} characters delivered and the one-time request is closed.</p></div></div> : <div className="empty-demo"><div className="empty-icon"><i /><i /><i /></div><h3>Your QR code will appear here</h3><p>Create a request to try the complete handoff.</p></div>}
        </div>
        {error && <p className="demo-error" role="alert">{error} Start the relay with <code>npm run relay</code>.</p>}
      </div>
    </div>
  );
}
