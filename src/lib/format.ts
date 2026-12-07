/** Small formatting helpers. All dates use Indian time so the dashboard matches what people see on their phones. */
const TZ = "Asia/Kolkata";
export const fmt = new Intl.NumberFormat("en-IN");

/** yyyy-mm-dd of a moment, in Indian time. */
export const dayKey = (d: Date): string => d.toLocaleDateString("en-CA", { timeZone: TZ });

export function shortDay(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function longDate(now = new Date()): string {
  return now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });
}

export function greeting(now = new Date()): string {
  const h = Number(now.toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: TZ }));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

export const dateTime = (iso: string): string =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ });
