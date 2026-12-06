// Small helpers ported 1:1 from the original RadTx script.
const pad = (n: number) => String(n).padStart(2, "0");

export function cleanText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") {
    const o = v as { formula?: string; result?: unknown; richText?: { text: string }[]; text?: string };
    if (o.richText) return o.richText.map((r) => r.text).join("").trim();
    if (o.formula !== undefined) return "=" + o.formula;
    if (o.text !== undefined) return String(o.text).trim();
  }
  return String(v).trim();
}

export const normalizeHeader = (v: unknown) => cleanText(v).toLowerCase().replace(/[^a-z0-9]+/g, "");

export function normalizeLoco(v: unknown): string {
  let t = cleanText(v);
  if (t.endsWith(".0")) t = t.slice(0, -2);
  return t;
}

export function normalizeDirection(v: unknown): string {
  const t = cleanText(v).toUpperCase();
  if (t === "NOM" || t === "NOMINAL") return "Nominal";
  if (t === "REV" || t === "REVERSE") return "Reverse";
  return cleanText(v);
}

export function locoSortKey(v: unknown): number {
  const d = cleanText(v).replace(/\D/g, "");
  return d ? parseInt(d, 10) : 0;
}

export function asFloat(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return v;
  const t = cleanText(v).replace("%", "");
  if (t === "" || isNaN(Number(t))) return null;
  return Number(t);
}

/** Exact or "contains" match on normalized headers, like the original find_column. */
export function findColumn(headers: unknown[], options: string[]): number | null {
  const n = headers.map(normalizeHeader);
  for (const o of options) {
    for (let i = 0; i < n.length; i++) if (n[i] === o || n[i].includes(o)) return i;
  }
  return null;
}

function fullYear(y: number, twoDigit: boolean) {
  return twoDigit ? (y < 69 ? 2000 + y : 1900 + y) : y;
}

function fmt(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${pad(d)}/${pad(m)}/${pad(y % 100)}`;
}

/** Tries the date layouts used by the original script. Returns dd/mm/yy or null. */
function parseDateText(t: string, formats: string[]): string | null {
  for (const f of formats) {
    let m: RegExpMatchArray | null;
    if (f === "ymd" && (m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) { const r = fmt(+m[1], +m[2], +m[3]); if (r) return r; }
    if (f === "dmy2" && (m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2})$/))) { const r = fmt(fullYear(+m[3], true), +m[2], +m[1]); if (r) return r; }
    if (f === "dmy4" && (m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) { const r = fmt(+m[3], +m[2], +m[1]); if (r) return r; }
    if (f === "d-m-y2" && (m = t.match(/^(\d{1,2})-(\d{1,2})-(\d{2})$/))) { const r = fmt(fullYear(+m[3], true), +m[2], +m[1]); if (r) return r; }
    if (f === "d-m-y4" && (m = t.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/))) { const r = fmt(+m[3], +m[2], +m[1]); if (r) return r; }
  }
  return null;
}

const dateOf = (d: Date) => `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCFullYear() % 100)}`;

/** normalize_date_text: master cells. */
export function normalizeDateText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return dateOf(v);
  const t = cleanText(v);
  if (!t) return "";
  return parseDateText(t, ["dmy2", "dmy4", "ymd", "d-m-y2", "d-m-y4"]) ?? t;
}

/** extract_date_from_timestamp: data files ("2026-07-27 02:34:14" -> "27/07/26"). */
export function extractDate(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return dateOf(v);
  const t = cleanText(v);
  if (!t) return "";
  if (t.includes(" ")) return parseDateText(t.split(/\s+/)[0], ["ymd"]) ?? t;
  return parseDateText(t, ["ymd", "dmy2", "dmy4", "d-m-y2", "d-m-y4"]) ?? t;
}

export function dateSortValue(d: string): number {
  const m = d.match(/^(\d{2})\/(\d{2})\/(\d{2})$/);
  return m ? (2000 + +m[3]) * 10000 + +m[2] * 100 + +m[1] : Number.MAX_SAFE_INTEGER;
}
