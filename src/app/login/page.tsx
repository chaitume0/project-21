"use client";
import "./login.css";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { browserClient } from "@/lib/supabase/browser";
import { usernameToEmail } from "@/lib/username";
import { ShieldMark } from "@/components/ShieldMark";


function Rule() {
  return <div className="lg-rule" aria-hidden="true"><span /><i /><span /></div>;
}

/** Faint network graphic in the page corners. */
function Network({ className }: { className: string }) {
  const nodes: [number, number][] = [[20, 30], [90, 80], [170, 40], [60, 150], [140, 130], [220, 110], [100, 230], [190, 210], [260, 190], [30, 270]];
  const edges: [number, number][] = [[0, 1], [1, 2], [1, 3], [1, 4], [2, 5], [4, 5], [3, 6], [4, 6], [4, 7], [5, 8], [7, 8], [6, 7], [3, 9], [6, 9]];
  return (
    <svg className={`lg-net ${className}`} viewBox="0 0 300 300" aria-hidden="true">
      {edges.map(([a, b], i) => <line key={i} x1={nodes[a][0]} y1={nodes[a][1]} x2={nodes[b][0]} y2={nodes[b][1]} stroke="#6ea0ee" strokeWidth="1" opacity=".5" />)}
      {nodes.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 4.5 : 3} fill="#5b9bf5" opacity=".6" />)}
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const reason = q.get("reason");
    if (!reason) return;
    const detail = q.get("detail") ?? "";
    const text: Record<string, string> = {
      no_profile: "You signed in, but this account has no profile in the app. Ask an admin to add it.",
      inactive: "You signed in, but this account is deactivated. Ask an admin to reactivate it.",
      lookup_error: "You signed in, but the app could not read the profile table.",
    };
    setError(`${text[reason] ?? "You signed in, but the app could not load this account."} ${detail}`.trim());
    browserClient().auth.signOut().catch(() => undefined);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { error } = await browserClient().auth.signInWithPassword({ email: usernameToEmail(username), password });
      if (error) {
        const wrong = error.code === "invalid_credentials" || /invalid login credentials/i.test(error.message);
        setError(wrong ? "Wrong username or password." : `Sign-in problem: ${error.message}`);
        setBusy(false);
        return;
      }
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(`Sign-in problem: ${err instanceof Error ? err.message : "unknown error"}`);
      setBusy(false);
    }
  }

  return (
    <div className="lg-scene">
            <div className="lg-stage">
        <Network className="lg-net-tl" />

        <header className="lg-top">
          <p className="lg-system">System for Unified Reporting &amp; Analysis for Kavach Safety &amp; Health Assessment</p>
          <Rule />
        </header>

        <picture className="lg-art" aria-hidden="true">
          <source media="(min-width: 1100px)" srcSet="/login-art.webp" width={1306} height={1370} />
          <img src="/login-train.webp" alt="" width={790} height={700} fetchPriority="high" decoding="async" />
        </picture>

        <section className="lg-card" aria-labelledby="lg-title">
          <ShieldMark className="lg-mark" uid="lg-shield" />
          <p className="lg-pill">Sign in to</p>
          <h1 id="lg-title" className="lg-title">PROJECT 21</h1>
          <Rule />
          <form onSubmit={submit} className="lg-form">
            <label className="lg-label" htmlFor="lg-user">Username</label>
            <div className="lg-input">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4.2" /><path d="M3.8 21c0-4.4 3.6-7.4 8.2-7.4s8.2 3 8.2 7.4z" /></svg>
              <input id="lg-user" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Enter your username" autoComplete="username" required autoFocus />
            </div>

            <label className="lg-label" htmlFor="lg-pass">Password</label>
            <div className="lg-input">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10.5" rx="2.6" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" strokeWidth="2.4" /></svg>
              <input id="lg-pass" type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password" required />
              <button type="button" className="lg-show" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-controls="lg-pass">{show ? "Hide" : "Show"}</button>
            </div>

            {error && <p role="alert" className="lg-error">{error}</p>}

            <button type="submit" className="lg-submit" disabled={busy}>
              {busy ? "Signing in…" : "Sign In"}
              {!busy && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            </button>
          </form>
          <p className="lg-secure">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l8 3v6.2c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10V5.5z" fill="#10a36b" /><path d="M8.2 12.2l2.8 2.8 5-5.4" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Secure &amp; Encrypted Access
          </p>
        </section>

        <aside className="lg-welcome">
          <p className="lg-welcome-lead">Welcome to</p>
          <p className="lg-welcome-name">PROJECT 21</p>
          <Rule />
        </aside>

        
      </div>
    </div>
  );
}
