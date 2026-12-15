import { readZip } from "../ltt/zip";
import { tick } from "../tick";
import { dropIgnored, ignoredWarning, loadIgnoredLocos } from "../ignored";
import { compute } from "./compute";
import { updateMaster } from "./master";
import { ParseError, parseDataFile } from "./parse";
import type { RadtxOptions, RadtxResult, RadtxRow } from "./types";

export type { RadtxOptions, RadtxResult } from "./types";
export { DEFAULT_THRESHOLDS } from "./types";

/** Runs RadTx: reads the section folders (ZIP), updates a copy of the master, rebuilds Sheet3. */
export async function runRadtx(master: Uint8Array, dataZip: Uint8Array, o: RadtxOptions): Promise<RadtxResult> {
  const { files, ignored } = await readZip(dataZip, o.onProgress);
  const skipped = [...ignored];
  let rows: RadtxRow[] = [];
  let filesRead = 0;

  const inFolders = files.filter((f) => f.path.includes("/"));
  // Like the original: files at the top level are ignored when section folders exist.
  const used = inFolders.length > 0 ? inFolders : files;
  if (used.length === 0) throw new Error("The data upload has no Excel files.");
  let seen = 0;
  for (const f of used) {
    if (o.onProgress) { o.onProgress({ stage: "reading", done: seen++, total: used.length }); if (seen % 4 === 0) await tick(); }
    const folder = f.path.includes("/") ? f.path.split("/")[0] : "";
    try {
      rows.push(...parseDataFile(f.data, folder));
      filesRead++;
    } catch (e) {
      skipped.push({ path: f.path, reason: e instanceof ParseError ? e.message : "Unexpected error while reading" });
    }
  }
  if (rows.length === 0) throw new Error("No usable rows were found in any file. Check the skipped-files list.");

  // Locos on the admin ignore list are dropped here, so they are never processed or added to the master, for every user including admins.
  const dropped = dropIgnored(rows, (r) => r.loco, o.ignoreLocos ?? (await loadIgnoredLocos()));
  rows = dropped.kept;
  if (rows.length === 0) throw new Error("Every loco in these files is on the admin ignore list, so nothing was processed.");

  o.onProgress?.({ stage: "reading", done: used.length, total: used.length });
  o.onProgress?.({ stage: "calculating" });
  await tick();
  const { results, ignoredGroups, unmapped } = compute(rows, o);
  o.onProgress?.({ stage: "updating" });
  await tick();
  const longName = (s: string) => o.longNames.get(s) ?? s;
  const upd = await updateMaster(master, results, o.makeOf, o.primaryMake, longName);

  const badLocos = new Set(upd.badRows.map((b) => b.loco));
  const unmappedStations = [...unmapped.entries()]
    .map(([station, v]) => ({ station, folder: v.folder, rows: v.rows }))
    .sort((a, b) => b.rows - a.rows);
  const warnings: string[] = [];
  if (dropped.ignoredCount) warnings.push(ignoredWarning(dropped.ignoredIds, dropped.ignoredCount));
  if (unmappedStations.length) {
    warnings.push(
      `${unmappedStations.length} station(s) are not in the Station list; the folder name was used for their section. Add them to the Station list: ` +
        unmappedStations.slice(0, 12).map((u) => u.station).join(", ") + (unmappedStations.length > 12 ? "…" : "")
    );
  }
  return {
    workbook: upd.workbook,
    skipped,
    warnings,
    stats: {
      filesRead,
      locosChecked: results.size,
      trialsProcessed: [...results.values()].reduce((s, d) => s + d.size, 0),
      badLocos: badLocos.size,
      ignoredGroups,
      ignoredLocos: dropped.ignoredIds,
      inMaster: upd.inMaster,
      addedToSheet2: upd.addedToSheet2,
      unmappedStations,
      badRows: upd.badRows,
    },
  };
}
