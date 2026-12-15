import { cache } from "react";
import { redirect } from "next/navigation";
import { adminClient } from "./supabase/admin";
import { serverClient } from "./supabase/server";

export interface Me {
  id: string;
  username: string;
  role: "admin" | "user" | "viewer";
}

export { usernameToEmail } from "./username";

export type Access =
  | { me: Me }
  | { me: null; reason: "no_session" | "lookup_error" | "no_profile" | "inactive"; detail?: string };

/** What can be said about the server key without revealing it: its type and which project it belongs to. */
export function keyHint(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const urlRef = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/^https?:\/\//, "").split(".")[0];
  if (!key) return " SUPABASE_SERVICE_ROLE_KEY is not set.";
  if (key.startsWith("sb_publishable_")) return " SUPABASE_SERVICE_ROLE_KEY holds a publishable key; it needs the service_role or secret key.";
  if (key.startsWith("sb_secret_")) return " The server key is a new-style secret key; if lookups keep failing, use the legacy service_role key.";
  try {
    const payload = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString("utf8")) as { role?: string; ref?: string };
    if (payload.role !== "service_role") return ` SUPABASE_SERVICE_ROLE_KEY has the role "${payload.role}", not service_role.`;
    if (payload.ref && urlRef && payload.ref !== urlRef) return ` SUPABASE_SERVICE_ROLE_KEY belongs to project "${payload.ref}" but the URL is project "${urlRef}".`;
  } catch {
    return " SUPABASE_SERVICE_ROLE_KEY does not look like a valid key.";
  }
  return "";
}

/** Cached per request: the layout's nav and the page both ask, but the sign-in check and profile lookup run once. */
export const getAccess = cache(async (): Promise<Access> => {
  const { data } = await (await serverClient()).auth.getUser();
  if (!data.user) return { me: null, reason: "no_session" };
  const { data: p, error } = await adminClient().from("profiles").select("id, username, role, active").eq("id", data.user.id).maybeSingle();
  if (error) return { me: null, reason: "lookup_error", detail: `${error.message}.${keyHint()}` };
  if (!p) return { me: null, reason: "no_profile", detail: `Signed-in user id ${data.user.id}.${keyHint()}` };
  if (!p.active) return { me: null, reason: "inactive" };
  return { me: { id: p.id, username: p.username, role: p.role } };
});

export async function getMe(): Promise<Me | null> {
  return (await getAccess()).me;
}

/** For pages: returns the user, or sends the visitor to the login page with the reason. */
export async function pageMe(): Promise<Me> {
  const a = await getAccess();
  if (a.me) return a.me;
  redirect(a.reason === "no_session" ? "/login" : `/login?reason=${a.reason}${a.detail ? `&detail=${encodeURIComponent(a.detail.slice(0, 400))}` : ""}`);
}

export { HttpError } from "./http-error";
import { HttpError } from "./http-error";

export async function requireMe(): Promise<Me> {
  const me = await getMe();
  if (!me) throw new HttpError(401, "Not signed in");
  return me;
}

/** Signed in and allowed to run tools and change data: everyone except view-only accounts. */
export async function requireRunner(): Promise<Me> {
  const me = await requireMe();
  if (me.role === "viewer") throw new HttpError(403, "This is a view-only account. You can look at results, but not run tools or change anything.");
  return me;
}

export async function requireAdmin(): Promise<Me> {
  const me = await requireMe();
  if (me.role !== "admin") throw new HttpError(403, "Admin only");
  return me;
}
