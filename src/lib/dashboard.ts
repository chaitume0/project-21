import { adminClient } from "./supabase/admin";
import { getSetting, loadMakes } from "./makes";
import { allLocoRows } from "./unique/service";
import { dayKey, shortDay } from "./format";

const NOT_FOUND = "Not Found"; // same label the unique list and its Excel export use
const MAX_FIRMS = 6;

export interface FirmStat { name: string; count: number; primary: boolean; missing: boolean }
export interface DayStat { key: string; label: string; ltt: number; radtx: number; failed: number }
export interface MonthStat { key: string; label: string; ltt: number; radtx: number; failed: number; added: number }
export interface Alert { level: "bad" | "warn" | "info"; text: string; href?: string }
export interface RecentRun { id: string; tool: "ltt" | "radtx"; status: string; name: string; at: string }
export interface DashboardData {
  scope: "all" | "mine";
  total: number;
  addedWeek: number;
  firms: FirmStat[];
  primaryName: string;
  primaryCount: number;
  makes: { state: "fresh" | "saved" | "none"; at?: string; count?: number; reason?: string };
  days: DayStat[];
  runs14: number;
  failed14: number;
  recent: RecentRun[];
  months: MonthStat[];
  alerts: Alert[];
}

/** One bucket per day for the last `n` days (today last), counting finished runs per tool and failed runs. */
export function buildDays(runs: { tool: string; status: string; created_at: string }[], n = 14, now = Date.now()): DayStat[] {
  const days: DayStat[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const key = dayKey(new Date(now - i * 86_400_000));
    days.push({ key, label: shortDay(key), ltt: 0, radtx: 0, failed: 0 });
  }
  const byKey = new Map(days.map((d) => [d.key, d]));
  for (const r of runs) {
    const d = byKey.get(dayKey(new Date(r.created_at)));
    if (!d) continue;
    if (r.status === "failed") d.failed++;
    else if (r.tool === "radtx") d.radtx++;
    else d.ltt++;
  }
  return days;
}

/** One bucket per calendar month (Indian time) for the last `n` months, oldest first: runs per tool, failed runs, and locos added. */
export function buildMonths(runs: { tool: string; status: string; created_at: string }[], added: { at: string }[], n = 6, now = Date.now()): MonthStat[] {
  const [y0, m0] = dayKey(new Date(now)).split("-").map(Number);
  const out: MonthStat[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y0, m0 - 1 - i, 1));
    out.push({ key: d.toISOString().slice(0, 7), label: d.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }), ltt: 0, radtx: 0, failed: 0, added: 0 });
  }
  const byKey = new Map(out.map((m) => [m.key, m]));
  for (const r of runs) {
    const m = byKey.get(dayKey(new Date(r.created_at)).slice(0, 7));
    if (!m) continue;
    if (r.status === "failed") m.failed++;
    else if (r.tool === "radtx") m.radtx++;
    else m.ltt++;
  }
  for (const a of added) {
    const m = byKey.get(dayKey(new Date(a.at)).slice(0, 7));
    if (m) m.added++;
  }
  return out;
}

/** Everything the home dashboard shows. All queries run in parallel; a portal problem only hides the firm split. */
export async function loadDashboard(me: { id: string; role: string }): Promise<DashboardData> {
  const db = adminClient();
  const mine = me.role !== "admin";
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();

  let chartQ = db.from("runs").select("tool, status, created_at").gte("created_at", since).limit(2000);
  let recentQ = db.from("runs").select("id, tool, status, input_name, created_at").order("created_at", { ascending: false }).limit(6);
  let monthQ = db.from("runs").select("tool, status, created_at").gte("created_at", new Date(Date.now() - 190 * 86_400_000).toISOString()).limit(5000);
  if (mine) {
    chartQ = chartQ.eq("created_by", me.id);
    recentQ = recentQ.eq("created_by", me.id);
    monthQ = monthQ.eq("created_by", me.id);
  }

  const [rows, makes, primaryName, chart, recent, monthRuns, ignoredCount] = await Promise.all([
    allLocoRows(),
    loadMakes().then(
      (m) => ({ ok: true as const, m }),
      (e: unknown) => ({ ok: false as const, reason: e instanceof Error ? e.message : "unknown error" }),
    ),
    getSetting<string>("primary_make", "MEDHA"),
    chartQ,
    recentQ,
    monthQ,
    me.role === "admin" ? db.from("ignored_locos").select("loco_id", { count: "exact", head: true }).then((r) => r.count ?? 0) : Promise.resolve(0),
  ]);

  const weekAgo = Date.now() - 7 * 86_400_000;
  const addedWeek = rows.filter((r) => new Date(r.at).getTime() >= weekAgo).length;

  let firms: FirmStat[] = [];
  if (makes.ok) {
    const counts = new Map<string, number>();
    for (const r of rows) {
      const f = makes.m.makeOf(r.id) ?? NOT_FOUND;
      counts.set(f, (counts.get(f) ?? 0) + 1);
    }
    const sorted = [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => (a.name === NOT_FOUND ? 1 : b.name === NOT_FOUND ? -1 : b.count - a.count || a.name.localeCompare(b.name)));
    const named = sorted.filter((f) => f.name !== NOT_FOUND);
    const missing = sorted.find((f) => f.name === NOT_FOUND);
    const shown = named.slice(0, MAX_FIRMS);
    const rest = named.slice(MAX_FIRMS).reduce((s, f) => s + f.count, 0);
    firms = shown.map((f) => ({ ...f, primary: f.name.toUpperCase() === primaryName.toUpperCase(), missing: false }));
    if (rest > 0) firms.push({ name: "Other firms", count: rest, primary: false, missing: false });
    if (missing) firms.push({ name: NOT_FOUND, count: missing.count, primary: false, missing: true });
  }

  const days = buildDays(chart.data ?? []);
  const months = buildMonths(monthRuns.data ?? [], rows);
  const primaryCount = firms.find((f) => f.primary)?.count ?? 0;

  // things that need a person's attention
  const alerts: Alert[] = [];
  const failed24 = (chart.data ?? []).filter((r) => r.status === "failed" && Date.now() - new Date(r.created_at).getTime() < 86_400_000).length;
  if (failed24) alerts.push({ level: "bad", text: `${failed24} run${failed24 === 1 ? "" : "s"} failed in the last 24 hours.`, href: "/history" });
  if (!makes.ok) alerts.push({ level: "bad", text: "The loco portal could not be reached and there is no saved copy, so firms can't be shown.", href: me.role === "admin" ? "/unique-locos" : undefined });
  else if (makes.m.source === "cache") alerts.push({ level: "warn", text: `The loco portal could not be reached, so firms come from the copy saved on ${new Date(makes.m.fetchedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}.` });
  const notMatched = firms.find((f) => f.missing)?.count ?? 0;
  if (notMatched) alerts.push({ level: "info", text: `${notMatched} unique loco${notMatched === 1 ? " has" : "s have"} no firm in the portal's make list.`, href: "/unique-locos" });
  if (me.role === "admin" && ignoredCount) alerts.push({ level: "info", text: `${ignoredCount} loco${ignoredCount === 1 ? " is" : "s are"} on the ignore list.`, href: "/admin" });

  return {
    scope: mine ? "mine" : "all",
    total: rows.length,
    addedWeek,
    firms,
    primaryName,
    primaryCount,
    makes: makes.ok ? { state: makes.m.source === "portal" ? "fresh" : "saved", at: makes.m.fetchedAt, count: makes.m.count } : { state: "none", reason: makes.reason },
    days,
    runs14: days.reduce((s, d) => s + d.ltt + d.radtx + d.failed, 0),
    failed14: days.reduce((s, d) => s + d.failed, 0),
    months,
    alerts,
    recent: (recent.data ?? []).map((r) => ({ id: r.id, tool: r.tool === "radtx" ? "radtx" : "ltt", status: r.status, name: r.input_name ?? "Upload", at: r.created_at })),
  };
}
