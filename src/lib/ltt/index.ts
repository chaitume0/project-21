import { detectStructure } from "./detect";
import { ParseError, parseTrialFile } from "./parse";
import { processRows, splitAtMidnight } from "./process";
import { buildWorkbook } from "./report";
import { dateKey, parseFolderDate } from "./datetime";
import { readZip } from "./zip";
import { tick } from "../tick";
import { dropIgnored, ignoredWarning, loadIgnoredLocos } from "../ignored";
import type { FileEntry, LttOptions, LttResult, SkippedFile, TrialRow } from "./types";

export type { LttOptions, LttResult } from "./types";

/** Runs the whole Daily Loco Trails flow on a ZIP of the main folder. */
export async function runLtt(zip: Uint8Array, opts: LttOptions): Promise<LttResult> {
  opts.onProgress?.({ stage: "unpacking", done: 0, total: 1 });
  const { files, ignored } = await readZip(zip, opts.onProgress);
  return runLttFiles(files, opts, ignored);
}

export async function runLttFiles(files: FileEntry[], opts: LttOptions, ignored: SkippedFile[] = []): Promise<LttResult> {
  if (files.length === 0) throw new Error("The upload has no Excel files.");
  const { structure, placed, unplaced } = detectStructure(files);
  const skipped: SkippedFile[] = [...ignored, ...unplaced];
  const warnings: string[] = [];

  let rows: TrialRow[] = [];
  let filesRead = 0;
  let seen = 0;
  for (const { file, section, folderDate } of placed) {
    if (opts.onProgress) { opts.onProgress({ stage: "reading", done: seen++, total: placed.length }); if (seen % 4 === 0) await tick(); }
    try {
      const parsed = parseTrialFile(file, section);
      if (parsed.length === 0) {
        skipped.push({ path: file.path, reason: "No usable rows found" });
        continue;
      }
      filesRead++;
      if (structure === "A" && folderDate) {
        const off = parsed.find((r) => r.from !== null && dateKey(r.from) !== folderDate);
        if (off) warnings.push(`${file.path}: contains rows dated ${dateKey(off.from!)} inside date folder ${folderDate}`);
      }
      rows = rows.concat(parsed);
    } catch (e) {
      skipped.push({ path: file.path, reason: e instanceof ParseError ? e.message : "Unexpected error while reading" });
    }
  }
  if (rows.length === 0) throw new Error("No usable rows were found in any file. Check the skipped-files list.");

  const rowsRead = rows.length;
  // Locos on the admin ignore list are dropped here, for every user including admins.
  const dropped = dropIgnored(rows, (r) => r.loco, opts.ignoreLocos ?? (await loadIgnoredLocos()));
  rows = dropped.kept;
  if (dropped.ignoredCount) warnings.unshift(ignoredWarning(dropped.ignoredIds, dropped.ignoredCount));
  if (rows.length === 0) throw new Error("Every loco in these files is on the admin ignore list, so nothing was processed.");
  let splits = 0;
  if (structure === "B") {
    const s = splitAtMidnight(rows);
    rows = s.rows;
    splits = s.splits;
  }

  opts.onProgress?.({ stage: "reading", done: placed.length, total: placed.length });
  opts.onProgress?.({ stage: "calculating" });
  await tick();
  const processed = processRows(rows, opts);
  opts.onProgress?.({ stage: "building" });
  await tick();
  const workbook = await buildWorkbook(processed);
  void parseFolderDate;
  return {
    structure,
    workbook,
    skipped,
    warnings: warnings.slice(0, 20),
    stats: {
      filesRead,
      rowsRead,
      rowsSplitAtMidnight: splits,
      zeroStartRemoved: processed.zeroStartRemoved,
      dates: processed.dates,
      sections: processed.sections,
      summary: processed.summary,
      notFound: processed.notFound,
      locos: [...new Set(processed.trips.map((t) => t.loco))],
      ignoredLocos: dropped.ignoredIds,
    },
  };
}
