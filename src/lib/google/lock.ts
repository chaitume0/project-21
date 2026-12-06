import { HttpError } from "../auth";
import { adminClient } from "../supabase/admin";

const KEY = "radtx_lock";
const STALE_MS = 5 * 60 * 1000;

/** One write to the Google Sheet at a time. A lock older than 5 minutes is treated as abandoned. */
export async function withLock<T>(who: string, fn: () => Promise<T>): Promise<T> {
  const db = adminClient();
  const { data } = await db.from("settings").select("value").eq("key", KEY).maybeSingle();
  const at = (data?.value as { at?: number } | undefined)?.at;
  if (data && at && Date.now() - at > STALE_MS) await db.from("settings").delete().eq("key", KEY);
  const { error } = await db.from("settings").insert({ key: KEY, value: { by: who, at: Date.now() } });
  if (error) throw new HttpError(409, "Another RadTx run is writing to the Google Sheet right now. Try again in a minute.");
  try {
    return await fn();
  } finally {
    await db.from("settings").delete().eq("key", KEY);
  }
}
