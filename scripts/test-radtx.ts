import fs from "node:fs";
import * as XLSX from "xlsx";
import ExcelJS from "exceljs";
import { runRadtx, DEFAULT_THRESHOLDS } from "../src/lib/radtx";

const UP = "/mnt/user-data/uploads/";
const LONG: Record<string, string> = {
  NR1: "NR1-Lucknow", NR: "NR2-Delhi", "VS-URN": "WR2-Section (VS-URN)", "ST-UBR": "WR2-Section (ST-UBR)",
  "GVD-VR": "WR2-Section (GVD-VR)", "DHD-KIZ": "WR1-Section (DHD-KIZ)", "NAD-DHD-BIO": "CR-Section (NAD-BIO)", "GDA-BRCY": "CR-Section (GDA-BRCY)",
};

// Station list -> maps (same rules as the database table)
const sl = XLSX.read(fs.readFileSync(UP + "1794482643134_Stations_list_.xlsx"), { type: "buffer" });
const byCode = new Map<string, string>(), byId = new Map<string, string>();
for (const name of sl.SheetNames) {
  const rows = XLSX.utils.sheet_to_json<any[]>(sl.Sheets[name], { header: 1 }).slice(1);
  for (const r of rows) {
    if (r[1] !== undefined && r[1] !== null && String(r[1]).trim() !== "") byCode.set(String(r[1]).trim().toUpperCase().replace(/_/g, "-"), name);
    if (r[0] !== undefined && r[0] !== null && String(r[0]).trim() !== "") {
      const id = String(r[0]).trim().toUpperCase();
      if (!byId.has(id)) byId.set(id, name);
    }
  }
}
const makes: Record<string, string> = JSON.parse(fs.readFileSync("/home/claude/radtx_test/makes.json", "utf8"));

const norm = (v: any): string => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return `${String(v.getUTCDate()).padStart(2, "0")}/${String(v.getUTCMonth() + 1).padStart(2, "0")}/${String(v.getUTCFullYear() % 100).padStart(2, "0")}`;
  if (typeof v === "object") return String(v.result ?? v.text ?? (v.richText ? v.richText.map((r: any) => r.text).join("") : "") ?? "");
  return String(v).trim();
};
const fillOf = (c: ExcelJS.Cell) => ((c.fill as any)?.fgColor?.argb ?? "").toString().slice(-6);
const fontOf = (c: ExcelJS.Cell) => `${c.font?.bold ? "B" : "-"}${((c.font?.color as any)?.argb ?? "").toString().slice(-6)}`;

async function load(buf: Uint8Array | string) {
  const w = new ExcelJS.Workbook();
  if (typeof buf === "string") await w.xlsx.readFile(buf); else await w.xlsx.load(Buffer.from(buf) as any);
  return w;
}

(async () => {
  const t0 = Date.now();
  const res = await runRadtx(
    new Uint8Array(fs.readFileSync(UP + "1794807693497_Master_Sheet.xlsx")),
    new Uint8Array(fs.readFileSync(UP + "1794807684781_data__2_.zip")),
    {
      stations: { byCode, byId }, longNames: new Map(Object.entries(LONG)),
      folderAliases: { "NR DELHI": "NR", "NR LKO": "NR1" },
      makeOf: (l) => makes[l], primaryMake: "MEDHA", thresholds: DEFAULT_THRESHOLDS,
    }
  );
  console.log(`ran in ${Date.now() - t0} ms`);
  const s = res.stats;
  console.log({ filesRead: s.filesRead, locos: s.locosChecked, trials: s.trialsProcessed, badLocos: s.badLocos, ignored: s.ignoredGroups, inMaster: s.inMaster, addedToSheet2: s.addedToSheet2, skipped: res.skipped.length, unmapped: s.unmappedStations.length });
  fs.writeFileSync("/home/claude/radtx_test/ts_out.xlsx", res.workbook);

  const got = await load(res.workbook);
  const ref = await load("/home/claude/radtx_test/ref_out.xlsx");
  console.log("sheets got:", got.worksheets.map((w) => w.name).join(","), "| ref:", ref.worksheets.map((w) => w.name).join(","));
  let total = 0;
  for (const rs of ref.worksheets) {
    const gs = got.getWorksheet(rs.name);
    if (!gs) { console.log(rs.name, "MISSING"); total++; continue; }
    const rows = Math.max(rs.rowCount, gs.rowCount), cols = Math.max(rs.columnCount, gs.columnCount, 90);
    let vd = 0, fd = 0, nd = 0, shown = 0;
    for (let r = 1; r <= rows; r++) for (let c = 1; c <= cols; c++) {
      const a = rs.getCell(r, c), b = gs.getCell(r, c);
      const av = norm(a.value), bv = norm(b.value);
      if (av !== bv) { vd++; if (shown++ < 6) console.log(`  value diff ${rs.name} r${r}c${c}: ref="${av}" got="${bv}"`); continue; }
      if (av !== "") {
        if (fillOf(a) !== fillOf(b)) { fd++; if (shown++ < 6) console.log(`  fill diff ${rs.name} r${r}c${c}: ref=${fillOf(a)} got=${fillOf(b)}`); }
        if (fontOf(a) !== fontOf(b) && (fillOf(a) === "FF0000" || fillOf(a) === "92D050")) { nd++; if (shown++ < 6) console.log(`  font diff ${rs.name} r${r}c${c}: ref=${fontOf(a)} got=${fontOf(b)}`); }
      }
    }
    console.log(`${rs.name}: values differing ${vd}, fills differing ${fd}, result-cell fonts differing ${nd}  (compared ${rows}x${cols})`);
    total += vd + fd + nd;
  }
  console.log(total === 0 ? "\nALL SHEETS IDENTICAL TO THE REFERENCE" : `\n${total} differences`);
})();
