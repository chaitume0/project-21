/** One consistent loco id: text, no ".0", upper case. Returns null for things that are not loco ids (headers, blanks). */
export function normalizeLocoId(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  let t = typeof v === "number" ? String(v) : String(v).trim();
  t = t.replace(/\.0+$/, "").toUpperCase();
  if (!/^[0-9A-Z-]{1,12}$/.test(t) || !/\d/.test(t)) return null;
  return t;
}

export function uniqueIds(values: unknown[]): string[] {
  return [...new Set(values.map(normalizeLocoId).filter((x): x is string => x !== null))];
}

export const locoCompare = (a: string, b: string) => {
  const na = /^\d+$/.test(a), nb = /^\d+$/.test(b);
  if (na && nb) return Number(a) - Number(b);
  if (na !== nb) return na ? -1 : 1;
  return a.localeCompare(b);
};
