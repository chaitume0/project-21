import * as XLSX from "xlsx";
import { asFloat, cleanText, extractDate, findColumn, normalizeDirection, normalizeLoco } from "./text";
import type { RadtxRow } from "./types";

export class ParseError extends Error {}

/** Reads every sheet of one trial file. Header detection and filters follow the original script. */
export function parseDataFile(data: Uint8Array, folder: string): RadtxRow[] {
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(data, { type: "array", cellDates: true });
  } catch {
    throw new ParseError("File could not be opened (corrupt or not a real Excel file)");
  }
  const rows: RadtxRow[] = [];
  for (const name of wb.SheetNames) {
    const grid = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: null });
    let header = -1;
    let c = { st: 0, dir: 0, loco: 0, pct: 0, date: 0 };
    for (let r = 0; r < Math.min(grid.length, 20); r++) {
      const h = grid[r] ?? [];
      const st = findColumn(h, ["stationid", "stationcode", "station"]);
      const dir = findColumn(h, ["direction", "dir"]);
      const loco = findColumn(h, ["locoid", "loco"]);
      const pct = findColumn(h, ["percentage", "percent"]);
      const date = findColumn(h, ["from", "date", "trialdate"]);
      if (st !== null && dir !== null && loco !== null && pct !== null && date !== null) {
        header = r;
        c = { st, dir, loco, pct, date };
        break;
      }
    }
    if (header < 0) continue;
    for (let r = header + 1; r < grid.length; r++) {
      const row = grid[r] ?? [];
      const loco = normalizeLoco(row[c.loco]);
      const station = cleanText(row[c.st]).toUpperCase();
      const direction = normalizeDirection(row[c.dir]);
      const date = extractDate(row[c.date]);
      if (!loco || !station || (direction !== "Nominal" && direction !== "Reverse") || !date) continue;
      rows.push({ station, direction, loco, percentage: asFloat(row[c.pct]), date, folder });
    }
  }
  if (rows.length === 0) throw new ParseError("No station rows found (needs Station, Direction, Loco Id, Percentage and From columns)");
  return rows;
}
