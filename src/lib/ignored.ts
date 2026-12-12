import { adminClient } from "./supabase/admin";
import { normalizeLocoId } from "./unique/normalize";

/** Same id format everywhere: text, no ".0", upper case. */
export const locoKey = (v: unknown): string => normalizeLocoId(v) ?? String(v ?? "").trim().toUpperCase();

/** The loco ids the admin has chosen to ignore. Applies to every user, admins included. */
export async function loadIgnoredLocos(): Promise<Set<string>> {
  const { data, error } = await adminClient().from("ignored_locos").select("loco_id");
  if (error) {
    throw new Error(/ignored_locos/.test(error.message) ? "The ignore list table is missing. Run sql/05_ignored_locos.sql in the app's Supabase project." : error.message);
  }
  return new Set((data ?? []).map((r) => r.loco_id as string));
}

/** Splits a list into what stays and what is ignored. Returns the kept items and the distinct ignored ids found. */
export function dropIgnored<T>(items: T[], idOf: (t: T) => string, ignore: Set<string>): { kept: T[]; ignoredIds: string[]; ignoredCount: number } {
  if (ignore.size === 0) return { kept: items, ignoredIds: [], ignoredCount: 0 };
  const found = new Set<string>();
  let count = 0;
  const kept = items.filter((it) => {
    const id = locoKey(idOf(it));
    if (!ignore.has(id)) return true;
    found.add(id);
    count++;
    return false;
  });
  return { kept, ignoredIds: [...found].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), ignoredCount: count };
}

export function ignoredWarning(ids: string[], rows: number): string {
  const shown = ids.slice(0, 15).join(", ") + (ids.length > 15 ? ` and ${ids.length - 15} more` : "");
  return `${ids.length} loco${ids.length === 1 ? " is" : "s are"} on the admin ignore list and ${ids.length === 1 ? "was" : "were"} skipped (${rows} row${rows === 1 ? "" : "s"}): ${shown}`;
}
