import { adminClient } from "../supabase/admin";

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
export async function splitNew(ids: string[]): Promise<{ fresh: string[]; known: string[] }> {
  const db = adminClient();
  const have = new Set<string>();
  for (let i = 0; i < ids.length; i += 400) {
    const { data, error } = await db.from("unique_locos").select("loco_id").in("loco_id", ids.slice(i, i + 400));
    if (error) throw new Error(tableHint(error.message));
    (data ?? []).forEach((r) => have.add(r.loco_id));
  }
  return { fresh: ids.filter((i) => !have.has(i)), known: ids.filter((i) => have.has(i)) };
}

export async function addLocos(ids: string[], source: string, by: string): Promise<number> {
  const db = adminClient();
  let added = 0;
  for (let i = 0; i < ids.length; i += 400) {
    const rows = ids.slice(i, i + 400).map((loco_id) => ({ loco_id, source, added_by: by }));
    const { error } = await db.from("unique_locos").upsert(rows, { onConflict: "loco_id", ignoreDuplicates: true });
    if (error) throw new Error(tableHint(error.message));
    added += rows.length;
  }
  return added;
}

/** Every loco with the day it was added, for the on-screen list. */
export async function allLocoRows(): Promise<{ id: string; at: string }[]> {
  const db = adminClient();
  const out: { id: string; at: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("unique_locos").select("loco_id, added_at").order("loco_id").range(from, from + 999);
    if (error) throw new Error(tableHint(error.message));
    out.push(...(data ?? []).map((r) => ({ id: r.loco_id, at: r.added_at as string })));
    if (!data || data.length < 1000) break;
  }
  return out;
}
