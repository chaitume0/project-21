import type { LocoResults, RadtxOptions, RadtxRow } from "./types";

export interface Computed {
  results: LocoResults;
  ignoredGroups: number;
  unmapped: Map<string, { folder: string; rows: number }>;
}

/** Section of a station: Station list (code, then id), then the folder alias as a safety net. */
export function sectionOf(station: string, folder: string, o: RadtxOptions): { section: string; mapped: boolean } {
  const code = station.replace(/_/g, "-");
  const hit = o.stations.byCode.get(code) ?? o.stations.byId.get(station);
  if (hit) return { section: hit, mapped: true };
  return { section: o.folderAliases[folder] ?? folder, mapped: false };
}

export function compute(rows: RadtxRow[], o: RadtxOptions): Computed {
  const unmapped = new Map<string, { folder: string; rows: number }>();
  // loco -> date -> "section|direction|station" -> percentage (last value wins, like the original)
  const data = new Map<string, Map<string, Map<string, number | null>>>();
  for (const r of rows) {
    const { section, mapped } = sectionOf(r.station, r.folder, o);
    if (!mapped) {
      const u = unmapped.get(r.station) ?? { folder: r.folder, rows: 0 };
      u.rows++;
      unmapped.set(r.station, u);
    }
    if (!data.has(r.loco)) data.set(r.loco, new Map());
    const byDate = data.get(r.loco)!;
    if (!byDate.has(r.date)) byDate.set(r.date, new Map());
    byDate.get(r.date)!.set(`${section}\u0000${r.direction}\u0000${r.station}`, r.percentage);
  }

  const t = o.thresholds;
  const results: LocoResults = new Map();
  const ignored = new Set<string>();
  for (const [loco, byDate] of data) {
    const perDate = new Map<string, { isBad: boolean; badSections: Set<string> }>();
    for (const [date, stations] of byDate) {
      const travelled = new Map<string, number>();
      const bad = new Map<string, number>();
      for (const [key, pct] of stations) {
        const [section, direction] = key.split("\u0000");
        const g = `${section}\u0000${direction}`;
        travelled.set(g, (travelled.get(g) ?? 0) + 1);
        if (pct !== null && pct < t.minPercentage) bad.set(g, (bad.get(g) ?? 0) + 1);
      }
      let isBad = false;
      const badSections = new Set<string>();
      for (const [g, n] of bad) {
        if ((travelled.get(g) ?? 0) <= t.minStations) continue;
        if (n > t.badStations) {
          isBad = true;
          badSections.add(g.split("\u0000")[0]);
        }
      }
      perDate.set(date, { isBad, badSections });
      for (const [g, n] of travelled) if (n <= t.minStations) ignored.add(g);
    }
    results.set(loco, perDate);
  }
  return { results, ignoredGroups: ignored.size, unmapped };
}
