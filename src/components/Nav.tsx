import Link from "next/link";
import { getMe } from "@/lib/auth";
import { NavLinks } from "./NavLinks";
import { SignOut } from "./SignOut";

/** A small signal head: the green lamp is lit. */
function SignalMark() {
  return (
    <svg width="18" height="26" viewBox="0 0 18 26" aria-hidden="true">
      <rect x="1" y="1" width="16" height="24" rx="8" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.35)" />
      <circle cx="9" cy="7" r="2.6" fill="#ff8a7c" opacity="0.35" />
      <circle cx="9" cy="13" r="2.6" fill="#ffb84d" opacity="0.35" />
      <circle cx="9" cy="19" r="2.6" fill="#3ddc97" />
    </svg>
  );
}

export async function Nav() {
  const me = await getMe().catch(() => null);
  if (!me) return null;
  const links = [
    { href: "/", label: "Dashboard" },
    { href: "/daily-loco-trails", label: "Daily Loco Trails" },
    { href: "/radtx", label: "RadTx NMS" },
    { href: "/unique-locos", label: "Unique Locos" },
    { href: "/history", label: "History" },
    ...(me.role === "admin" ? [{ href: "/admin", label: "Admin" }] : []),
  ];
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link href="/" className="brand"><SignalMark />Loco Trial Tools</Link>
        <NavLinks links={links} />
        <span className="nav-user">{me.username}</span>
        <SignOut />
      </div>
    </header>
  );
}
