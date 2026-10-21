"use client";

import { useEffect, useState } from "react";
import { encryptForTv } from "@/lib/crypto";
import { parsePhonePayload, type PhonePayload, type SubmissionEnvelope } from "@/lib/protocol";

function getRelayUrl() {
  return process.env.NEXT_PUBLIC_PHONEKEY_RELAY_URL || `${location.protocol}//${location.hostname}:8787`;
}

export default function EnterPage() {
  const [payload, setPayload] = useState<PhonePayload | null>(null);
  const [value, setValue] = useState("");
  const [show, setShow] = useState(false);
  const [state, setState] = useState<"loading" | "entry" | "submitting" | "complete" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function openRequest() {
      try {
        const parsed = parsePhonePayload(location.hash);
        await fetch(`${getRelayUrl()}/v1/sessions/${parsed.sid}/opened`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ submitSecret: parsed.st }) }).catch(() => undefined);
        if (active) { setPayload(parsed); setState("entry"); }
      } catch (error) {
        if (active) { setMessage(error instanceof Error ? error.message : "This PhoneKey link is invalid."); setState("error"); }
      }
    }
    void openRequest();
    return () => { active = false; };
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!payload || !value || value.length > Number(payload.max)) return;
    setState("submitting"); setMessage("");
    try {
      if (payload.private === "1" && !window.isSecureContext) {
        throw new Error("Private-field encryption needs HTTPS. Create a standard text request for this local Wi-Fi demo.");
      }
      const envelope: SubmissionEnvelope = payload.private === "1"
        ? await encryptForTv(value, payload.pk!, payload.sid)
        : { mode: "plain", value };
      const response = await fetch(`${getRelayUrl()}/v1/sessions/${payload.sid}/submission`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ protocolVersion: 1, submitSecret: payload.st, envelope }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error === "not_ready" ? "The TV is not ready yet. Please try again." : body.error === "unavailable" ? "This code has expired or was already used." : "The TV did not confirm receipt. Your text is still here so you can retry.");
      setValue(""); location.hash = ""; setPayload(null); setState("complete");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Delivery failed. Please try again."); setState("error");
    }
  }

  if (state === "loading") return <main className="entry-shell"><div className="entry-card centered"><div className="entry-spinner" /><p>Opening secure request…</p></div></main>;
  if (state === "complete") return <main className="entry-shell"><div className="entry-card centered"><div className="success-mark">✓</div><p className="eyebrow centered-label"><span /> DELIVERED</p><h1>Sent to your TV</h1><p>You can close this page. The one-time request has been cleared.</p></div></main>;
  if (!payload) return <main className="entry-shell"><div className="entry-card centered"><div className="error-mark">!</div><h1>Request unavailable</h1><p>{message}</p><p className="entry-help">Ask the TV to create a new PhoneKey code.</p></div></main>;

  return <main className="entry-shell">
    <div className="entry-brand"><span className="brand-mark"><i /><i /><i /></span><b>PhoneKey</b><span className="secure-pill">● SECURE REQUEST</span></div>
    <form className="entry-card" onSubmit={submit}>
      <p className="entry-kicker">TYPE ON THIS PHONE</p>
      <h1>{payload.label}</h1>
      <p>{payload.private === "1" ? "Your text is encrypted here and can only be read by the requesting TV." : "Enter the text you want to send to the TV."}</p>
      <label htmlFor="phone-value">{payload.label}</label>
      <div className="entry-input-wrap">
        <input id="phone-value" autoFocus autoComplete="off" type={payload.private === "1" && !show ? "password" : "text"} value={value} maxLength={Number(payload.max)} onChange={(event) => setValue(event.target.value)} aria-describedby="entry-count" />
        {payload.private === "1" && <button type="button" onClick={() => setShow((current) => !current)} aria-label={show ? "Hide value" : "Show value"}>{show ? "Hide" : "Show"}</button>}
      </div>
      <div id="entry-count" className="entry-meta"><span>{payload.private === "1" ? "End-to-end encrypted" : "Secure connection"}</span><span>{value.length} / {payload.max}</span></div>
      {message && <p className="entry-error" role="alert">{message}</p>}
      <button className="button primary wide entry-submit" disabled={!value || state === "submitting"}>{state === "submitting" ? "Sending…" : "Send to TV"}<span>→</span></button>
    </form>
    <p className="entry-footer">No account · No application · No stored text</p>
  </main>;
}
