"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { browserClient } from "@/lib/supabase/browser";
import { usernameToEmail } from "@/lib/username";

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
       

      <div className="login-stage">
        <section className="login-panel">
          <div className="login-panel-accent" />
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
          <div className="hero-copy">
            <p className="hero-kicker">WELCOME TO</p>
            <h2><strong>PROJECT 21</strong></h2>
            <div className="hero-divider"><span /></div>
          </div>
          <img className="hero-train" src="/images/vande-bharat.jpg" alt="White and blue Vande Bharat Express at a railway station" width="1200" height="800" loading="eager" fetchPriority="high" decoding="async" onError={(event) => { const image = event.currentTarget; if (!image.dataset.fallback) { image.dataset.fallback = "1"; image.src = "/vande-bharat.jpg"; } }} />
        </section>
      </div>
      <footer className="login-footer">LOCO TRIAL TOOLS <span>•</span> RAILWAY OPERATIONS WORKSPACE</footer>
    </main>
  );
}
