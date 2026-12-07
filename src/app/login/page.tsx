"use client";
import "./login.css";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { browserClient } from "@/lib/supabase/browser";
import { usernameToEmail } from "@/lib/username";

const WAVE_CLIP = "M0,0 L0.9367,0.0000 C0.9300,0.0214 0.9055,0.0905 0.8962,0.1286 C0.8869,0.1667 0.8819,0.1952 0.8810,0.2286 C0.8802,0.2619 0.8838,0.2952 0.8911,0.3286 C0.8985,0.3619 0.9139,0.3952 0.9253,0.4286 C0.9367,0.4619 0.9504,0.4952 0.9595,0.5286 C0.9686,0.5619 0.9759,0.5976 0.9797,0.6286 C0.9835,0.6595 0.9850,0.6833 0.9823,0.7143 C0.9795,0.7452 0.9759,0.7833 0.9633,0.8143 C0.9506,0.8452 0.9327,0.8762 0.9063,0.9000 C0.8800,0.9238 0.8473,0.9429 0.8051,0.9571 C0.7629,0.9714 0.6785,0.9810 0.6532,0.9857 L0.3797,0.9857 L0,0.9857 Z";
const WAVE_STROKE = "M775,-60 C769,-50 751,-25 740,0 C729,25 715,63 708,90 C701,117 697,137 696,160 C695,183 698,207 704,230 C710,253 722,277 731,300 C740,323 751,347 758,370 C765,393 771,418 774,440 C777,462 778,478 776,500 C774,522 771,548 761,570 C751,592 737,613 716,630 C695,647 669,660 636,670 C603,680 536,687 516,690";
const WAVE_TAIL = "M516,690 C430,704 300,744 140,812 C60,846 -60,880 -200,930";

/** Logo: a Kavach shield with the train front and a health pulse line. */
function ShieldMark() {
  const shield = "M60 4 L112 22 V62 C112 94 90 116 60 128 C30 116 8 94 8 62 V22 Z";
  return (
    <svg className="lg-mark" viewBox="0 0 120 132" role="img" aria-label="Project 21 logo">
      <defs>
        <linearGradient id="lg-shield-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2b72f0" /><stop offset="1" stopColor="#0a2f86" /></linearGradient>
        <clipPath id="lg-shield-clip"><path d={shield} /></clipPath>
      </defs>
      <path d={shield} fill="url(#lg-shield-fill)" />
      <path d="M60 11 L105 26 V61 C105 89 86 109 60 120 C34 109 15 89 15 61 V26 Z" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="1.6" />
      <g clipPath="url(#lg-shield-clip)">
        <path d="M35 76 V47 C35 36 44 29 60 29 C76 29 85 36 85 47 V76 Z" fill="#fff" />
        <path d="M41 48 C41 42 48 38.5 60 38.5 C72 38.5 79 42 79 48 L77 58 H43 Z" fill="#0b2f86" />
        <path d="M60 38.5 V58" stroke="#2b72f0" strokeWidth="1.6" />
        <rect x="35" y="62" width="50" height="4.2" fill="#1d58d6" />
        <circle cx="43.5" cy="70.5" r="3" fill="#ffc968" /><circle cx="76.5" cy="70.5" r="3" fill="#ffc968" />
        <path d="M10 98 H38 L44 88 L52 109 L60 84 L67 98 H110" fill="none" stroke="#3ddc97" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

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

const SKYLINE: [number, number, number, number][] = [[0, 34, 12, 0], [14, 58, 16, 1], [32, 40, 12, 0], [46, 84, 18, 1], [66, 52, 14, 0], [82, 98, 20, 1], [104, 60, 14, 0], [120, 76, 22, 0], [144, 46, 12, 1], [158, 88, 18, 0], [178, 56, 16, 1], [196, 70, 14, 0], [212, 38, 20, 0], [234, 66, 14, 1], [250, 48, 16, 0], [268, 30, 12, 0]];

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
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
        <defs>
          <clipPath id="lg-wave" clipPathUnits="objectBoundingBox"><path d={WAVE_CLIP} /></clipPath>
          <linearGradient id="lg-blue" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#0a3fb8" /><stop offset="1" stopColor="#3f93ff" /></linearGradient>
          <linearGradient id="lg-tail" gradientUnits="userSpaceOnUse" x1="516" y1="0" x2="-120" y2="0"><stop offset="0" stopColor="#2f7bf5" /><stop offset="1" stopColor="#2f7bf5" stopOpacity="0" /></linearGradient>
        </defs>
      </svg>

      <div className="lg-stage">
        <Network className="lg-net-tl" />
        <Network className="lg-net-br" />

        <header className="lg-top">
          <p className="lg-system">System for Unified Reporting &amp; Analysis for Kavach Safety &amp; Health Assessment</p>
          <Rule />
        </header>

        <div className="lg-photo" aria-hidden="true">
          <img src="/login-train.webp" alt="" width={790} height={700} fetchPriority="high" decoding="async" />
          <svg className="lg-wave-art" viewBox="0 0 790 700" preserveAspectRatio="none">
            <path d={WAVE_STROKE} fill="none" stroke="#7fb0ff" strokeOpacity=".28" strokeWidth="38" strokeLinecap="round" />
            <path d={WAVE_TAIL} fill="none" stroke="url(#lg-tail)" strokeOpacity=".3" strokeWidth="38" strokeLinecap="round" />
            <path d={WAVE_STROKE} fill="none" stroke="url(#lg-blue)" strokeWidth="14" strokeLinecap="round" />
            <path d={WAVE_TAIL} fill="none" stroke="url(#lg-tail)" strokeWidth="14" strokeLinecap="round" />
          </svg>
        </div>

        <section className="lg-card" aria-labelledby="lg-title">
          <ShieldMark />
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

        <svg className="lg-skyline" viewBox="0 0 280 110" preserveAspectRatio="none" aria-hidden="true">
          {SKYLINE.map(([x, h, w, antenna], i) => (
            <g key={i} fill="#8fb4ee" opacity={0.3 + (i % 4) * 0.08}>
              <rect x={x} y={110 - h} width={w} height={h} />
              {antenna ? <rect x={x + w / 2 - 0.8} y={110 - h - 12} width="1.6" height="12" /> : null}
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
