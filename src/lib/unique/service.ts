import { adminClient } from "../supabase/admin";
import { loadIgnoredLocos } from "../ignored";

/** All loco ids in the unique list. */
export async function allLocoIds(): Promise<string[]> {
  const db = adminClient();
  const out: string[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("unique_locos").select("loco_id").order("loco_id").range(from, from + 999);
    if (error) throw new Error(tableHint(error.message));
    out.push(...(data ?? []).map((r) => r.loco_id));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export const tableHint = (msg: string) =>
  /unique_locos/.test(msg) ? "The unique list table is missing. Run sql/04_unique_locos.sql in the app's Supabase project." : msg;

/** Splits ids into ones already in the list and new ones. */
export async function splitNew(allIds: string[]): Promise<{ fresh: string[]; known: string[]; ignored: string[] }> {
  const db = adminClient();
  // Locos on the admin ignore list can never be added to the unique list.
  const ignore = await loadIgnoredLocos();
  const ids = allIds.filter((i) => !ignore.has(i));
  const ignored = allIds.filter((i) => ignore.has(i));
  const have = new Set<string>();
  for (let i = 0; i < ids.length; i += 400) {
    const { data, error } = await db.from("unique_locos").select("loco_id").in("loco_id", ids.slice(i, i + 400));
    if (error) throw new Error(tableHint(error.message));
    (data ?? []).forEach((r) => have.add(r.loco_id));
  }
  return { fresh: ids.filter((i) => !have.has(i)), known: ids.filter((i) => have.has(i)), ignored };
}

export async function addLocos(wanted: string[], source: string, by: string): Promise<number> {
  const db = adminClient();
  const ignore = await loadIgnoredLocos();
  const ids = wanted.filter((i) => !ignore.has(i)); // the database also refuses ignored locos, as a second guard
  let added = 0;
  for (let i = 0; i < ids.length; i += 400) {
    const rows = ids.slice(i, i + 400).map((loco_id) => ({ loco_id, source, added_by: by }));
    const { error } = await db.from("unique_locos").upsert(rows, { onConflict: "loco_id", ignoreDuplicates: true });
    if (error) throw new Error(tableHint(error.message));
    added += rows.length;
  }
  return added;
}

type LocoRow = { id: string; at: string };
const toRows = (data: { loco_id: string; added_at: unknown }[] | null): LocoRow[] =>
  (data ?? []).map((r) => ({ id: r.loco_id, at: r.added_at as string }));

/** Every loco with the day it was added, for the on-screen list. Pages beyond the first are fetched in parallel. */
export async function allLocoRows(): Promise<LocoRow[]> {
  const db = adminClient();
  const first = await db.from("unique_locos").select("loco_id, added_at", { count: "exact" }).order("loco_id").range(0, 999);
  if (first.error) throw new Error(tableHint(first.error.message));
  const out = toRows(first.data);
  const total = first.count ?? out.length;
  if (total <= 1000) return out;
  const starts: number[] = [];
  for (let from = 1000; from < total; from += 1000) starts.push(from);
  const rest = await Promise.all(
    starts.map((from) => db.from("unique_locos").select("loco_id, added_at").order("loco_id").range(from, from + 999)),
  );
  for (const r of rest) {
    if (r.error) throw new Error(tableHint(r.error.message));
    out.push(...toRows(r.data));
  }
  return out;
}
