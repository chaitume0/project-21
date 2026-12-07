"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { browserClient } from "@/lib/supabase/browser";
import { usernameToEmail } from "@/lib/username";

function RailEmblem() {
  return (
    <span className="rail-emblem" aria-hidden="true">
      <svg viewBox="0 0 48 48" fill="none">
        <circle cx="24" cy="24" r="21" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="24" cy="24" r="15" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" />
        <path d="M15 31V19a9 9 0 0 1 18 0v12M12 31h24M18 31l-2 5m14-5 2 5M19 18h10M18 23h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <circle cx="24" cy="14" r="2" fill="currentColor" />
      </svg>
    </span>
  );
}

function TrainIllustration() {
  return (
    <svg className="hero-train" viewBox="0 0 760 410" role="img" aria-label="Illustration of a modern Indian railway locomotive">
      <defs>
        <linearGradient id="trainBody" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ff9b36"/><stop offset=".55" stopColor="#f36a18"/><stop offset="1" stopColor="#d94b12"/></linearGradient>
        <linearGradient id="trainGlass" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#183c56"/><stop offset="1" stopColor="#071c2d"/></linearGradient>
        <linearGradient id="trainLight" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fff"/><stop offset="1" stopColor="#b9d7e8"/></linearGradient>
      </defs>
      <ellipse cx="386" cy="350" rx="330" ry="24" fill="#19334a" opacity=".15"/>
      <path d="M90 264 128 183q13-27 47-34l354-23q68-4 104 50l62 89q19 27 8 53-8 19-34 19H111q-37 0-32-35z" fill="url(#trainBody)" stroke="#c94d13" strokeWidth="4"/>
      <path d="m160 174 344-25q46-3 73 34l32 44-463 8z" fill="#e9f1f5"/>
      <path d="m178 174 125-9-1 62-153 3zM319 163l105-8 23 69-128 3zM437 153l60-4q30-1 49 26l28 39-111 6z" fill="url(#trainGlass)" stroke="#a9bac5" strokeWidth="5"/>
      <path d="M545 155q35 9 54 43l34 45-75 4-36-88z" fill="#183448"/>
      <path d="M86 271h611l-12 32H98z" fill="#293d4c"/>
      <path d="M108 303h567" stroke="#f8f9fa" strokeWidth="5" opacity=".75"/>
      <path d="M130 313h530" stroke="#9eabb5" strokeWidth="5" strokeDasharray="20 14"/>
      <g fill="#152b3a" stroke="#71818b" strokeWidth="5"><circle cx="184" cy="316" r="28"/><circle cx="306" cy="316" r="28"/><circle cx="502" cy="316" r="28"/><circle cx="624" cy="316" r="28"/></g>
      <g fill="#d9e1e6"><circle cx="184" cy="316" r="9"/><circle cx="306" cy="316" r="9"/><circle cx="502" cy="316" r="9"/><circle cx="624" cy="316" r="9"/></g>
      <path d="M82 275q-5-30 18-62l23-30-15 83z" fill="#f8a34a"/>
      <path d="M608 251h52" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".8"/>
      <circle cx="647" cy="268" r="8" fill="url(#trainLight)"/>
      <circle cx="673" cy="268" r="8" fill="url(#trainLight)"/>
      <path d="M226 238h72" stroke="#fff" strokeWidth="4" opacity=".65"/>
      <text x="365" y="278" fontSize="19" fontWeight="700" fill="#fff" letterSpacing="2">LOCO TRIALS</text>
      <path d="M106 348h570" stroke="#9baab4" strokeWidth="3" strokeLinecap="round"/>
      <path d="M130 363h520" stroke="#b7c3cb" strokeWidth="2" strokeDasharray="12 12"/>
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
    <main className="suraksha-login">
      <div className="login-network login-network-left" aria-hidden="true" />
      <div className="login-network login-network-right" aria-hidden="true" />
      <header className="login-brandbar">
        <RailEmblem />
        <div>
          <p className="login-brand-title">LOCO TRIAL TOOLS</p>
          <p className="login-brand-subtitle">Railway Operations & Trial Management</p>
        </div>
      </header>

      <div className="login-stage">
        <section className="login-panel">
          <div className="login-panel-accent" />
          <RailEmblem />
          <p className="login-eyebrow">SECURE ACCESS</p>
          <h1 className="login-panel-title">Welcome back</h1>
          <p className="login-panel-copy">Sign in with the username and password provided by your administrator.</p>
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
            <button className="login-submit" disabled={busy}>{busy ? "Signing in…" : "Sign in securely"}<span aria-hidden="true">→</span></button>
          </form>
          <p className="login-footnote"><span className="login-status-dot" /> Protected railway operations workspace</p>
        </section>

        <section className="login-hero">
          <div className="hero-orbit hero-orbit-one" />
          <div className="hero-orbit hero-orbit-two" />
          <p className="hero-kicker">ONE WORKSPACE. CLEARER OPERATIONS.</p>
          <h2>Keep every<br /><strong>loco trial</strong><br />on track.</h2>
          <p className="hero-description">A unified workspace for daily loco trails, RadTx NMS updates and fleet records — designed to keep railway trial operations organized.</p>
          <TrainIllustration />
          <div className="hero-features">
            <div className="hero-feature"><span className="feature-symbol feature-blue">◎</span><strong>Track</strong><small>Daily loco trails</small></div>
            <div className="hero-feature"><span className="feature-symbol feature-orange">▥</span><strong>Analyze</strong><small>RadTx summaries</small></div>
            <div className="hero-feature"><span className="feature-symbol feature-green">✓</span><strong>Manage</strong><small>Fleet records</small></div>
          </div>
        </section>
      </div>
      <footer className="login-footer">LOCO TRIAL TOOLS <span>•</span> RAILWAY OPERATIONS WORKSPACE</footer>
    </main>
  );
}
