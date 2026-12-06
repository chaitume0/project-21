import ExcelJS from "exceljs";
import { locoCompare } from "./normalize";

const FONT = { name: "Arial", size: 10 };
const YELLOW = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFFFFF00" } };
const AMBER = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFFFBF00" } };
const THIN = { style: "thin" as const };
const BORDER = { left: THIN, right: THIN, top: THIN, bottom: THIN };
const CENTER = { horizontal: "center" as const };
export const NOT_FOUND = "Not Found";

const idCell = (id: string) => (/^\d+$/.test(id) ? Number(id) : id);
const colLetter = (n: number) => {
  let s = "";
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

export interface UniqueSummary {
  total: number;
  firms: { firm: string; count: number }[];
}

/** Firms ordered by size (largest first), "Not Found" always last. */
export function summarize(locos: string[], firmOf: (loco: string) => string): UniqueSummary & { byFirm: Map<string, string[]> } {
  const byFirm = new Map<string, string[]>();
  for (const l of locos) {
    const f = firmOf(l);
    if (!byFirm.has(f)) byFirm.set(f, []);
    byFirm.get(f)!.push(l);
  }
  for (const list of byFirm.values()) list.sort(locoCompare);
  const firms = [...byFirm.entries()]
    .map(([firm, list]) => ({ firm, count: list.length }))
    .sort((a, b) => (a.firm === NOT_FOUND ? 1 : b.firm === NOT_FOUND ? -1 : b.count - a.count || a.firm.localeCompare(b.firm)));
  return { total: locos.length, firms, byFirm };
}

/** Same layout as the example sheet: all locos, one block per firm, and a count tab. */
export async function buildUniqueWorkbook(locos: string[], firmOf: (loco: string) => string, primaryMake: string): Promise<Uint8Array> {
  const s = summarize(locos, firmOf);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Loco Trial Tools";

  const ws = wb.addWorksheet("unique loco's");
  const header = (col: number) => {
    ["LOCO ID", "FIRM"].forEach((h, i) => {
      const c = ws.getCell(1, col + i);
      c.value = h; c.font = { ...FONT, bold: true }; c.fill = YELLOW; c.alignment = CENTER;
    });
  };
  const all = [...locos].sort(locoCompare);
  header(1);
  all.forEach((l, i) => {
    ws.getCell(i + 2, 1).value = idCell(l);
    ws.getCell(i + 2, 2).value = firmOf(l);
    ws.getCell(i + 2, 1).font = FONT; ws.getCell(i + 2, 2).font = FONT;
  });
  ws.getColumn(3).width = 4.3;

  // one block per firm: D:E, G:H, J:K ...
  const blockRange: Record<string, string> = {};
  s.firms.forEach(({ firm }, k) => {
    const col = 4 + k * 3;
    header(col);
    const list = s.byFirm.get(firm)!;
    list.forEach((l, i) => {
      ws.getCell(i + 2, col).value = idCell(l);
      ws.getCell(i + 2, col + 1).value = firm;
      ws.getCell(i + 2, col).font = FONT; ws.getCell(i + 2, col + 1).font = FONT;
    });
    ws.getColumn(col + 2).width = 4.3;
    blockRange[firm] = `${colLetter(col)}2:${colLetter(col)}${Math.max(list.length + 1, 2)}`;
  });

  // count tab, placed like the example (firm names in G, counts in H from row 9)
  const cs = wb.addWorksheet("count");
  cs.getColumn(1).width = 13.9; cs.getColumn(2).width = 8.9; cs.getColumn(7).width = 32;
  const primary = primaryMake.trim().toUpperCase();
  const first = 9;
  s.firms.forEach(({ firm, count }, i) => {
    const r = first + i;
    const g = cs.getCell(r, 7), h = cs.getCell(r, 8);
    g.value = firm;
    h.value = { formula: `COUNTA(${"'unique loco''s'!"}${blockRange[firm]})`, result: count };
    for (const c of [g, h]) {
      c.border = BORDER; c.alignment = CENTER;
      c.font = { ...FONT, bold: c === h };
      if (firm.toUpperCase() === primary) c.fill = YELLOW;
    }
  });
  const tr = first + s.firms.length;
  const tg = cs.getCell(tr, 7), th = cs.getCell(tr, 8);
  tg.value = "TOTAL";
  th.value = { formula: `SUM(H${first}:H${tr - 1})`, result: s.total };
  for (const c of [tg, th]) { c.border = BORDER; c.alignment = CENTER; c.font = { ...FONT, bold: true }; }
  th.fill = AMBER;

  return new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer);
}
