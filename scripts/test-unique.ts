import fs from "node:fs";
import * as XLSX from "xlsx";
import { uniqueIds, normalizeLocoId } from "../src/lib/unique/normalize";
import { buildUniqueWorkbook, NOT_FOUND, summarize } from "../src/lib/unique/export";

const UP = "/mnt/user-data/uploads/";
// existing list from the example (.ods is read directly)
const ods = XLSX.read(fs.readFileSync(UP + "New_OpenDocument_Spreadsheet__3_.ods"), { type: "buffer" });
const rows = XLSX.utils.sheet_to_json<unknown[]>(ods.Sheets[ods.SheetNames[0]], { header: 1, raw: true, defval: null });
const colA = rows.map((r) => r[0]);
const types = { number: colA.filter((v) => typeof v === "number").length, text: colA.filter((v) => typeof v === "string" && v !== "LOCO ID").length };
const ids = uniqueIds(colA);
console.log("example column A:", types, "-> unique ids after normalizing:", ids.length);

// simulate adding a run: same locos written as TEXT must not create duplicates
const run = [...ids.slice(0, 50).map((i) => String(i) + ""), "99999", "88888.0", " 77777 ", "LOCO ID", "", null];
const merged = uniqueIds([...ids, ...run]);
console.log("after adding 50 known + 3 new (+ junk rows):", merged.length, "(expected", ids.length + 3 + ")");
console.log("normalize checks:", normalizeLocoId(30208), normalizeLocoId("30208"), normalizeLocoId("30208.0"), normalizeLocoId("LOCO ID"), normalizeLocoId(""));

// makes from the old company list (production reads the portal view)
const cl = XLSX.read(fs.readFileSync(UP + "1794480730389_company_list.xls"), { type: "buffer" });
const makes = new Map<string, string>();
for (const r of XLSX.utils.sheet_to_json<any[]>(cl.Sheets[cl.SheetNames[0]], { header: 1 }).slice(1)) {
  if (r[2] == null) continue;
  const raw = String(r[1]).trim().toUpperCase();
  const id = String(Math.trunc(Number(r[2])));
  if (!makes.has(id)) makes.set(id, raw === "GTRONICS" ? "GGTRONICS" : raw);
}
const firmOf = (l: string) => makes.get(l) ?? NOT_FOUND;
const s = summarize(merged, firmOf);
console.log("summary:", JSON.stringify(s.firms), "total", s.total, "sum of firms", s.firms.reduce((a, f) => a + f.count, 0));

(async () => {
  const bytes = await buildUniqueWorkbook(merged, firmOf, "MEDHA");
  fs.writeFileSync("/home/claude/unique_test.xlsx", bytes);
  console.log("workbook bytes:", bytes.length);
})();
