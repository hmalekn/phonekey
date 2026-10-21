import { SampleTv } from "@/components/sample-tv";

export default function Home() {
  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#top" aria-label="PhoneKey home">
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <span>PhoneKey</span>
        </a>
        <nav aria-label="Main navigation">
          <a href="#how">How it works</a>
          <a href="#developers">Developers</a>
          <a href="https://github.com/hmalekn/phonekey" target="_blank" rel="noreferrer">Open source ↗</a>
        </nav>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow"><span /> PHONE INPUT FOR BIG SCREENS</p>
          <h1>Skip the on-screen keyboard.</h1>
          <p className="hero-lede">Scan once. Type naturally on your phone. Your TV or console receives the text the moment you submit it.</p>
          <div className="hero-actions">
            <a className="button primary" href="#demo">Try the live demo <span>→</span></a>
            <a className="button secondary" href="#developers">View integration</a>
          </div>
          <ul className="trust-list" aria-label="Product benefits">
            <li><span>✓</span>No app</li>
            <li><span>✓</span>No account</li>
            <li><span>✓</span>No stored text</li>
          </ul>
        </div>

        <div className="hero-visual" aria-label="PhoneKey interaction preview">
          <div className="signal-line one" /><div className="signal-line two" />
          <div className="tv-frame">
            <div className="tv-screen">
              <div className="screen-top"><span className="mini-logo">P</span><span>Connect your phone</span></div>
              <div className="mock-qr" aria-hidden="true">
                {Array.from({ length: 49 }).map((_, index) => <i key={index} className={[0,1,2,7,9,14,15,16,18,20,21,23,24,25,27,28,30,32,33,34,36,40,42,46,47,48].includes(index) ? "on" : ""} />)}
              </div>
              <p>Scan to type on your phone</p>
            </div>
            <div className="tv-stand" />
          </div>
          <div className="phone-frame">
            <div className="phone-speaker" />
            <span className="secure-pill">● SECURE</span>
            <p className="phone-label">Wi-Fi password</p>
            <div className="phone-input">••••••••••••</div>
            <div className="phone-button">Send to TV <span>→</span></div>
            <small>Encrypted end to end</small>
          </div>
          <div className="float-note"><span>✓</span><div><b>Delivered</b><small>Just now</small></div></div>
        </div>
      </section>

      <section className="demo-section" id="demo">
        <div className="section-heading">
          <p className="eyebrow"><span /> WORKING VERTICAL SLICE</p>
          <h2>See the handoff happen.</h2>
          <p>Keep this page open on your Mac, create a request, then scan the code with an iPhone on the same Wi-Fi.</p>
        </div>
        <SampleTv />
      </section>

      <section className="steps-section" id="how">
        <div className="section-heading compact">
          <p className="eyebrow"><span /> HOW IT WORKS</p>
          <h2>Three steps. No pairing ritual.</h2>
        </div>
        <div className="steps-grid">
          <article><span className="step-number">01</span><div className="step-icon qr-icon" /><h3>Show a QR code</h3><p>The TV creates a short-lived, one-time request and renders the QR locally.</p></article>
          <article><span className="step-number">02</span><div className="step-icon phone-icon" /><h3>Type on the phone</h3><p>A focused web form opens instantly—no application or account required.</p></article>
          <article><span className="step-number">03</span><div className="step-icon send-icon">→</div><h3>Receive on the TV</h3><p>The value arrives over a live connection, then the request disappears.</p></article>
        </div>
      </section>

      <section className="developer-section" id="developers">
        <div>
          <p className="eyebrow light"><span /> BUILT FOR DEVELOPERS</p>
          <h2>One request in.<br />One value back.</h2>
          <p>A small TypeScript client handles session creation, QR generation, WebSocket delivery, acknowledgments, expiration, and private-field encryption.</p>
          <div className="developer-points"><span>Open protocol</span><span>Self-hostable</span><span>Framework independent</span></div>
        </div>
        <pre aria-label="PhoneKey code example"><code><span className="code-dim">{"// Ask for text from the user's phone"}</span>{`\n`}<span className="code-purple">const</span> request = <span className="code-purple">await</span> phoneKey.<span className="code-green">requestText</span>({`{`}{`\n`}  label: <span className="code-orange">&quot;Wi-Fi password&quot;</span>,{`\n`}  private: <span className="code-purple">true</span>,{`\n`}  maxLength: <span className="code-blue">128</span>{`\n`}{`}`});{`\n\n`}showQr(request.qrDataUrl);{`\n`}<span className="code-purple">const</span> value = <span className="code-purple">await</span> request.result;</code></pre>
      </section>

      <footer><a className="brand" href="#top"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span><span>PhoneKey</span></a><p>Use your phone. Control the big screen.</p><span>Open source · Privacy first</span></footer>
    </main>
  );
}
