"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { browserClient } from "@/lib/supabase/browser";
import { usernameToEmail } from "@/lib/username";

function TrainMark() {
  return (
    <svg viewBox="0 0 96 96" aria-hidden="true" className="project21-train-mark">
      <circle cx="48" cy="48" r="43" fill="#f4f8ff" stroke="#c9ddfa" strokeWidth="2" />
      <path d="M31 23h34c6 0 10 5 10 11v29c0 5-3 9-8 11l7 7H22l7-7c-5-2-8-6-8-11V34c0-6 4-11 10-11Z" fill="#0b438f"/>
      <path d="M31 31h34v26H31z" fill="#fff"/>
      <path d="M35 35h12v9H35zm16 0h11v9H51z" fill="#7eb9ef"/>
      <path d="M35 48h26v6H35z" fill="#dcecff"/>
      <circle cx="36" cy="64" r="4" fill="#fff"/><circle cx="60" cy="64" r="4" fill="#fff"/>
      <path d="M27 75h42M33 80h30" stroke="#0b438f" strokeWidth="4" strokeLinecap="round"/>
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const reason = q.get("reason");
    if (!reason) return;
    const detail = q.get("detail") ?? "";
    const messages: Record<string, string> = {
      no_profile: "You signed in, but this account has no profile in the app. Ask an admin to add it.",
      inactive: "You signed in, but this account is deactivated. Ask an admin to reactivate it.",
      lookup_error: "You signed in, but the app could not read the profile table.",
    };
    setError(`${messages[reason] ?? "You signed in, but the app could not load this account."} ${detail}`.trim());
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
    <main className="suraksha-login project21-login">
      <div className="login-network login-network-left" aria-hidden="true" />
      <div className="login-network login-network-right" aria-hidden="true" />
      <header className="project21-heading">
        <h1>System for Unified Reporting &amp; Analysis for Kavach Safety &amp; Health Assessment</h1>
        <div className="project21-heading-rule"><span /></div>
      </header>

      <div className="login-stage project21-stage">
        <section className="login-panel project21-panel">
          <div className="login-panel-accent" />
          <div className="project21-brand"><TrainMark /></div>
          <p className="login-eyebrow">SIGN IN TO</p>
          <h2 className="login-panel-title project21-panel-title">PROJECT 21</h2>
          <div className="project21-panel-divider"><span /></div>
          <form onSubmit={submit} className="login-form">
            <label className="login-label">
              Username
              <input className="login-input" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required autoFocus placeholder="Enter your username" />
            </label>
            <label className="login-label">
              Password
              <span className="password-wrap">
                <input className="login-input" type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required placeholder="Enter your password" />
                <button className="password-toggle" type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? "Hide" : "Show"}</button>
              </span>
            </label>
            {error && <p role="alert" className="login-error">{error}</p>}
            <button className="login-submit" disabled={busy}>{busy ? "Signing in…" : "Sign In"}<span aria-hidden="true">→</span></button>
          </form>
          <p className="login-footnote"><span className="login-status-dot" /> Secure &amp; Encrypted Access</p>
        </section>

        <section className="login-hero project21-hero" aria-label="Project 21 welcome">
          <div className="project21-photo-frame" aria-hidden="true" />
          <img className="hero-train project21-train-photo" src="/images/vande-bharat.jpg" alt="White and blue Vande Bharat Express at a railway station" width="1200" height="800" loading="eager" fetchPriority="high" decoding="async" />
          <div className="hero-copy project21-hero-copy">
            <p className="hero-kicker">Welcome to</p>
            <h2><strong>PROJECT 21</strong></h2>
            <div className="hero-divider"><span /></div>
          </div>
        </section>
      </div>
      <footer className="login-footer project21-footer">PROJECT 21 <span>•</span> RAILWAY OPERATIONS WORKSPACE</footer>
    </main>
  );
}
