import Link from "next/link";
import { getMe } from "@/lib/auth";
import { NavLinks } from "./NavLinks";
import { ShieldMark } from "./ShieldMark";
import { SignOut } from "./SignOut";

export async function Nav() {
  const me = await getMe().catch(() => null);
  if (!me) return null;
  const links = [
    { href: "/", label: "Dashboard" },
    { href: "/daily-loco-trails", label: "Daily Loco Trails" },
    { href: "/radtx", label: "RadTx NMS" },
    { href: "/unique-locos", label: "Unique Locos" },
    { href: "/search", label: "Loco Search" },
    { href: "/history", label: "History" },
    ...(me.role === "admin" ? [{ href: "/admin", label: "Admin" }] : []),
  ];
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link href="/" className="brand"><ShieldMark className="brand-mark" uid="nav-shield" />PROJECT 21</Link>
        <NavLinks links={links} />
        <span className="nav-user">{me.username}</span>
        <SignOut />
      </div>
    </header>
  );
}
