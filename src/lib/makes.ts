import { Pool } from "pg";
import { adminClient } from "./supabase/admin";

export interface MakeLookup {
  makeOf: (loco: string) => string | undefined;
  /** "portal" = fresh data (live or a recent saved copy). "cache" = the portal could not be reached and an older copy is used. */
  source: "portal" | "cache";
  fetchedAt: string;
  count: number;
}

/** A saved copy younger than this is used straight away; the portal is not called. Override with PORTAL_CACHE_HOURS. */
const CACHE_HOURS = Number(process.env.PORTAL_CACHE_HOURS ?? 12);
const FETCH_TIMEOUT_MS = 6000; // per attempt (was 10 s x 2 attempts on every run)
const PAGE = 1000; // Supabase API returns at most 1000 rows per request
const MEMO_MS = 5 * 60 * 1000; // keep the saved copy in memory between runs on a warm server
const BACKOFF_MS = 2 * 60 * 1000; // after a failed portal call, do not retry for this long
const FAILFAST_MS = 30 * 1000; // with no saved copy, repeat the last error at once instead of waiting for another timeout

type Row = { loco_id: unknown; make: unknown };

let pool: Pool | null = null;
let memo: { map: Record<string, string>; fetchedAt: string; at: number } | null = null;
let lastFailAt = 0;
let lastError = "";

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
      connectionTimeoutMillis: FETCH_TIMEOUT_MS,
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

/** A plain-words hint for the most common connection mistake. Never prints the password. */
function portalHint(): string {
  const raw = process.env.PORTAL_DATABASE_URL;
  if (!raw) return "";
  try {
    const host = new URL(raw).hostname;
    if (/^db\.[a-z0-9]+\.supabase\.co$/.test(host)) {
      return " Hint: PORTAL_DATABASE_URL is the direct database address, which Vercel cannot reach. Use the Transaction pooler address instead (the host contains pooler.supabase.com, port 6543, user tool_reader.<project-ref>).";
    }
  } catch {
    return " Hint: PORTAL_DATABASE_URL is not a valid connection string. If the password has special characters such as @ # or /, URL-encode them.";
  }
  return "";
}

export async function loadAliases(): Promise<Map<string, string>> {
  const { data } = await adminClient().from("make_aliases").select("alias, canonical");
  return new Map((data ?? []).map((a) => [a.alias.toUpperCase(), a.canonical]));
}

export function canonicalMake(raw: string, aliases: Map<string, string>): string {
  const key = raw.trim().toUpperCase();
  return aliases.get(key) ?? key;
}

const apiConfigured = () => Boolean(process.env.PORTAL_SUPABASE_URL && process.env.PORTAL_SUPABASE_KEY);

/** Reads tool_export.loco_makes over the portal's HTTPS API. Pages are fetched in parallel. */
async function fetchViaApi(): Promise<Row[]> {
  const base = process.env.PORTAL_SUPABASE_URL!.replace(/\/+$/, "");
  const key = process.env.PORTAL_SUPABASE_KEY!;
  // New publishable keys (sb_publishable_...) are not JWTs and go in apikey only. Legacy anon keys (eyJ...) are also sent as Bearer.
  const headers: Record<string, string> = { apikey: key, "Accept-Profile": "tool_export" };
  if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;

  async function page(offset: number, withCount: boolean): Promise<{ rows: Row[]; total: number }> {
    const url = `${base}/rest/v1/loco_makes?select=loco_id,make&make=not.is.null&order=loco_id&limit=${PAGE}&offset=${offset}`;
    const res = await fetch(url, {
      headers: withCount ? { ...headers, Prefer: "count=exact" } : headers,
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) {
      let msg = "";
      try {
        msg = String(((await res.json()) as { message?: string }).message ?? "");
      } catch {
        /* no body */
      }
      throw new Error(`Portal API ${res.status}${msg ? `: ${msg}` : ""}`);
    }
    const rows = (await res.json()) as Row[];
    const total = Number(res.headers.get("content-range")?.split("/")[1]);
    return { rows, total };
  }

  const first = await page(0, true);
  let rows = first.rows;
  if (first.rows.length === PAGE) {
    if (Number.isFinite(first.total) && first.total > PAGE) {
      const offsets: number[] = [];
      for (let o = PAGE; o < first.total; o += PAGE) offsets.push(o);
      const rest = await Promise.all(offsets.map((o) => page(o, false)));
      for (const r of rest) rows = rows.concat(r.rows);
    } else {
      for (let o = PAGE; ; o += PAGE) {
        const next = await page(o, false);
        rows = rows.concat(next.rows);
        if (next.rows.length < PAGE) break;
      }
    }
  }
  return rows;
}

/** Reads the same view over a direct database connection (the pooler address). */
async function fetchViaDatabase(attempts: number): Promise<Row[]> {
  let last: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const res = await portalPool(attempt > 0).query<Row>("select loco_id, make from tool_export.loco_makes where make is not null");
      return res.rows;
    } catch (e) {
      last = e;
      console.error(`Portal database lookup failed (attempt ${attempt + 1}):`, e instanceof Error ? e.message : e);
    }
  }
  throw last instanceof Error ? last : new Error("Portal database lookup failed");
}

/** API first (works from Vercel, fast), then the database connection. */
async function fetchPortalMakes(aliases: Map<string, string>, attempts: number): Promise<Record<string, string>> {
  const problems: string[] = [];
  let rows: Row[] | null = null;

  if (!apiConfigured() && (process.env.PORTAL_SUPABASE_URL || process.env.PORTAL_SUPABASE_KEY)) {
    const missing = process.env.PORTAL_SUPABASE_URL ? "PORTAL_SUPABASE_KEY" : "PORTAL_SUPABASE_URL";
    problems.push(`${missing} is missing in Vercel, so the portal API is not used.`);
  }
  if (apiConfigured()) {
    try {
      rows = await fetchViaApi();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      problems.push(msg);
      console.error("Portal API lookup failed:", msg);
    }
  }
  if (!rows && process.env.PORTAL_DATABASE_URL) {
    try {
      rows = await fetchViaDatabase(attempts);
    } catch (e) {
      problems.push(e instanceof Error ? e.message : String(e));
      problems.push(portalHint().trim());
    }
  }
  if (!rows) {
    if (!apiConfigured() && !process.env.PORTAL_DATABASE_URL) {
      throw new Error("The loco portal is not set up. Add PORTAL_SUPABASE_URL and PORTAL_SUPABASE_KEY (or PORTAL_DATABASE_URL) in Vercel.");
    }
    throw new Error(problems.filter(Boolean).join(" "));
  }

  const map: Record<string, string> = {};
  for (const r of rows) {
    if (r.make == null) continue;
    map[String(r.loco_id).trim()] = canonicalMake(String(r.make), aliases);
  }
  if (Object.keys(map).length === 0) throw new Error("The portal returned no makes");
  return map;
}

/** Saves the copy used between portal calls. Returns an error message if saving failed. */
async function saveCache(map: Record<string, string>, fetchedAt: string): Promise<string | null> {
  const { error } = await adminClient().from("make_cache").upsert({ id: 1, fetched_at: fetchedAt, data: map });
  if (error) {
    console.error("Could not save the makes copy:", error.message);
    return error.message;
  }
  memo = { map, fetchedAt, at: Date.now() };
  lastFailAt = 0;
  lastError = "";
  return null;
}

/** The saved copy. Kept in memory for a few minutes so back-to-back runs skip the database read. */
async function readCache(): Promise<{ data: Record<string, string>; fetchedAt: string } | null> {
  if (memo && Date.now() - memo.at < MEMO_MS) return { data: memo.map, fetchedAt: memo.fetchedAt };
  const { data } = await adminClient().from("make_cache").select("fetched_at, data").eq("id", 1).maybeSingle();
  if (!data) return null;
  memo = { map: data.data as Record<string, string>, fetchedAt: data.fetched_at, at: Date.now() };
  return { data: memo.map, fetchedAt: memo.fetchedAt };
}

function build(raw: Record<string, string>, aliases: Map<string, string>, source: "portal" | "cache", fetchedAt: string): MakeLookup {
  // Re-apply aliases so edits to the alias table also affect the saved copy. Builds a new object; the saved copy is not changed.
  const final: Record<string, string> = {};
  for (const k of Object.keys(raw)) final[k] = canonicalMake(raw[k], aliases);
  return { makeOf: (l) => final[l], source, fetchedAt, count: Object.keys(final).length };
}

/**
 * Makes for a run.
 * 1. A saved copy younger than CACHE_HOURS is used at once (no portal call): this is the fast path.
 * 2. Otherwise the portal is read once (API, then database) and the copy is refreshed.
 * 3. If the portal cannot be reached, the older saved copy is used and source is "cache".
 */
export async function loadMakes(): Promise<MakeLookup> {
  const [aliases, cached] = await Promise.all([loadAliases(), readCache()]);

  if (cached && Date.now() - new Date(cached.fetchedAt).getTime() < CACHE_HOURS * 3600 * 1000) {
    return build(cached.data, aliases, "portal", cached.fetchedAt);
  }
  // The portal failed a moment ago: do not make every run wait for it again.
  if (cached && Date.now() - lastFailAt < BACKOFF_MS) {
    return build(cached.data, aliases, "cache", cached.fetchedAt);
  }

  const noCopy = (reason: string) => new Error(`The loco portal could not be reached and there is no saved copy of the makes yet. ${reason}`.trim());
  // No saved copy and the portal failed a moment ago: report the same error at once (no second 6-second wait).
  if (!cached && lastError && Date.now() - lastFailAt < FAILFAST_MS) throw noCopy(lastError);

  try {
    const map = await fetchPortalMakes(aliases, 1);
    const fetchedAt = new Date().toISOString();
    await saveCache(map, fetchedAt);
    return build(map, aliases, "portal", fetchedAt);
  } catch (e) {
    lastFailAt = Date.now();
    lastError = e instanceof Error ? e.message : "unknown error";
    if (!cached) throw noCopy(lastError);
    return build(cached.data, aliases, "cache", cached.fetchedAt);
  }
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
  const map = await fetchPortalMakes(aliases, 2);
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
  const c = await readCache();
  return { fetchedAt: c?.fetchedAt ?? null, count: c ? Object.keys(c.data).length : 0 };
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const { data } = await adminClient().from("settings").select("value").eq("key", key).maybeSingle();
  return (data?.value as T) ?? fallback;
}
