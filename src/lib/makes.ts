import { Pool } from "pg";
import { adminClient } from "./supabase/admin";

export interface MakeLookup {
  makeOf: (loco: string) => string | undefined;
  source: "portal" | "cache";
  fetchedAt: string;
  count: number;
}

let pool: Pool | null = null;

/** One small pool. Idle connections are dropped quickly because the portal's pooler closes them anyway. */
function portalPool(fresh = false): Pool {
  if (!process.env.PORTAL_DATABASE_URL) throw new Error("PORTAL_DATABASE_URL is not set");
  if (fresh && pool) {
    pool.end().catch(() => undefined);
    pool = null;
  }
  if (!pool) {
    const p = new Pool({
      connectionString: process.env.PORTAL_DATABASE_URL,
      max: 1,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 5000,
      allowExitOnIdle: true,
      ssl: { rejectUnauthorized: false },
    });
    p.on("error", (e) => {
      console.error("Portal connection error:", e.message);
      if (pool === p) pool = null;
    });
    pool = p;
  }
  return pool;
}

export async function loadAliases(): Promise<Map<string, string>> {
  const { data } = await adminClient().from("make_aliases").select("alias, canonical");
  return new Map((data ?? []).map((a) => [a.alias.toUpperCase(), a.canonical]));
}

export function canonicalMake(raw: string, aliases: Map<string, string>): string {
  const key = raw.trim().toUpperCase();
  return aliases.get(key) ?? key;
}

/** Reads every loco's make from the portal view. Tries twice (the second time on a fresh connection). */
async function fetchPortalMakes(aliases: Map<string, string>): Promise<Record<string, string>> {
  let last: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await portalPool(attempt > 0).query<{ loco_id: string; make: string }>(
        "select loco_id, make from tool_export.loco_makes where make is not null"
      );
      const map: Record<string, string> = {};
      for (const r of res.rows) map[String(r.loco_id).trim()] = canonicalMake(r.make, aliases);
      if (Object.keys(map).length === 0) throw new Error("The portal returned no makes");
      return map;
    } catch (e) {
      last = e;
      console.error(`Portal make lookup failed (attempt ${attempt + 1}):`, e instanceof Error ? e.message : e);
    }
  }
  throw last;
}

/** Saves the copy used when the portal cannot be reached. Returns an error message if saving failed. */
async function saveCache(map: Record<string, string>, fetchedAt: string): Promise<string | null> {
  const { error } = await adminClient().from("make_cache").upsert({ id: 1, fetched_at: fetchedAt, data: map });
  if (error) console.error("Could not save the makes copy:", error.message);
  return error?.message ?? null;
}

/** Makes for a run. Falls back to the last saved copy if the portal is unreachable. */
export async function loadMakes(): Promise<MakeLookup> {
  const aliases = await loadAliases();
  let map: Record<string, string>;
  let source: "portal" | "cache" = "portal";
  let fetchedAt = new Date().toISOString();

  try {
    map = await fetchPortalMakes(aliases);
    await saveCache(map, fetchedAt);
  } catch {
    const { data } = await adminClient().from("make_cache").select("fetched_at, data").eq("id", 1).maybeSingle();
    if (!data) throw new Error("The loco portal could not be reached and there is no saved copy of the makes yet.");
    map = data.data as Record<string, string>;
    // Re-apply aliases so edits to the alias table also affect the saved copy.
    for (const k of Object.keys(map)) map[k] = canonicalMake(map[k], aliases);
    source = "cache";
    fetchedAt = data.fetched_at;
  }
  const final = map;
  return { makeOf: (l) => final[l], source, fetchedAt, count: Object.keys(final).length };
}

export interface RefreshResult {
  count: number;
  fetchedAt: string;
  byMake: { make: string; count: number }[];
  cacheSaved: boolean;
  cacheError?: string;
}

/** The "Get latest from the loco portal" button. Unlike a run, this never falls back: it reports the real error. */
export async function refreshMakes(): Promise<RefreshResult> {
  const aliases = await loadAliases();
  const map = await fetchPortalMakes(aliases);
  const fetchedAt = new Date().toISOString();
  const err = await saveCache(map, fetchedAt);
  const counts = new Map<string, number>();
  for (const m of Object.values(map)) counts.set(m, (counts.get(m) ?? 0) + 1);
  return {
    count: Object.keys(map).length,
    fetchedAt,
    byMake: [...counts.entries()].map(([make, count]) => ({ make, count })).sort((a, b) => b.count - a.count),
    cacheSaved: err === null,
    ...(err ? { cacheError: err } : {}),
  };
}

/** When the saved copy was last updated, and how many locos it holds. */
export async function cacheInfo(): Promise<{ fetchedAt: string | null; count: number }> {
  const { data } = await adminClient().from("make_cache").select("fetched_at, data").eq("id", 1).maybeSingle();
  return { fetchedAt: data?.fetched_at ?? null, count: data ? Object.keys(data.data as object).length : 0 };
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const { data } = await adminClient().from("settings").select("value").eq("key", key).maybeSingle();
  return (data?.value as T) ?? fallback;
}
