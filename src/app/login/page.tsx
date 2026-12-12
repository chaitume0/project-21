"use client";
import "./login.css";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { browserClient } from "@/lib/supabase/browser";
import { usernameToEmail } from "@/lib/username";
import { ShieldMark } from "@/components/ShieldMark";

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
      <link rel="preload" as="image" href="/login-bg.webp" />
      <div className="lg-stage">
        <header className="lg-head">
          <div className="lg-brand"><ShieldMark className="lg-brand-mark" uid="lg-brand" />PROJECT 21</div>
          <p className="lg-tag">Kavach safety &amp; health assessment</p>
        </header>

        <main className="lg-main">
          <section className="lg-card" aria-labelledby="lg-title">
            <h1 id="lg-title" className="lg-title">Sign in</h1>
            <p className="lg-sub">Welcome back. Pick up where you left off.</p>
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
                <span>{busy ? "Signing in…" : "Sign In"}</span>
                {!busy && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>}
              </button>
            </form>
            <p className="lg-secure">Secure &amp; encrypted access</p>
          </section>
        </main>

        <footer className="lg-foot">
          <div>
            <p className="lg-headline">Every loco.<br />Every trial.</p>
            <p className="lg-system">System for Unified Reporting &amp; Analysis for Kavach Safety &amp; Health Assessment</p>
          </div>
          <ul className="lg-badges">
            <li><b>Encrypted</b>sign-in</li>
            <li><b>Role-based</b>access</li>
          </ul>
        </footer>
      </div>
    </div>
  );
}
