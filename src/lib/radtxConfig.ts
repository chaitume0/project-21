import { adminClient } from "./supabase/admin";
import { DEFAULT_THRESHOLDS, type RadtxOptions } from "./radtx";

type Cfg = Omit<RadtxOptions, "makeOf" | "primaryMake">;

/** Station list, section names, folder aliases and thresholds from the app database. */
export async function loadRadtxConfig(): Promise<Cfg> {
  const db = adminClient();
  const [st, se, set] = await Promise.all([
    db.from("stations").select("station_code, station_id, section_short").range(0, 9999),
    db.from("sections").select("short_name, long_name"),
    db.from("settings").select("key, value").in("key", ["radtx", "radtx_folder_aliases"]),
  ]);
  if (st.error || se.error) {
    throw new Error("The RadTx tables are missing. Run schema_radtx_addon.sql and seed_stations.sql in the app's Supabase project.");
  }
  if (!st.data?.length) throw new Error("The Station list is empty. Run seed_stations.sql in the app's Supabase project.");

  const byCode = new Map<string, string>();
  const byId = new Map<string, string>();
  for (const s of st.data) {
    byCode.set(s.station_code.toUpperCase().replace(/_/g, "-"), s.section_short);
    if (s.station_id && !byId.has(s.station_id.toUpperCase())) byId.set(s.station_id.toUpperCase(), s.section_short);
  }
  const settings = Object.fromEntries((set.data ?? []).map((r) => [r.key, r.value]));
  const t = (settings.radtx ?? {}) as { min_percentage?: number; min_stations?: number; bad_stations?: number };
  return {
    stations: { byCode, byId },
    longNames: new Map((se.data ?? []).map((s) => [s.short_name, s.long_name])),
    folderAliases: (settings.radtx_folder_aliases ?? {}) as Record<string, string>,
    thresholds: {
      minPercentage: t.min_percentage ?? DEFAULT_THRESHOLDS.minPercentage,
      minStations: t.min_stations ?? DEFAULT_THRESHOLDS.minStations,
      badStations: t.bad_stations ?? DEFAULT_THRESHOLDS.badStations,
    },
  };
}
