import ExcelJS from "exceljs";
import { cleanText, dateSortValue, findColumn, locoSortKey, normalizeDateText, normalizeLoco } from "./text";
import type { LocoResults } from "./types";

const side = { style: "thin" as const, color: { argb: "FFBFBFBF" } };
const BORDER = { left: side, right: side, top: side, bottom: side };
const CENTER = { horizontal: "center" as const };
const fill = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } });
const RED = fill("FFFF0000");
const GREEN = fill("FF92D050");
const HEADER = fill("FFFFB6B6");
const YELLOW = fill("FFFFFF00");
const BOLD = { name: "Arial", size: 10, bold: true, color: { argb: "FF000000" } };
const NORMAL = { name: "Arial", size: 10, color: { argb: "FF000000" } };

/** Assigns a fresh style object. ExcelJS cells loaded from a file can share style objects, so never mutate in place. */
function style(c: ExcelJS.Cell, patch: Partial<ExcelJS.Style>) {
  c.style = { ...JSON.parse(JSON.stringify(c.style ?? {})), ...patch } as ExcelJS.Style;
}

const writable = (c: ExcelJS.Cell) => !c.isMerged || c.master.address === c.address;
const hasStyle = (c: ExcelJS.Cell) => Object.keys(c.style ?? {}).length > 0;
function copyStyle(src: ExcelJS.Cell, dst: ExcelJS.Cell) {
  if (hasStyle(src)) dst.style = JSON.parse(JSON.stringify(src.style));
}

export function setResult(cell: ExcelJS.Cell, text: string, bad: boolean) {
  cell.value = text;
  style(cell, {
    fill: bad ? RED : GREEN,
    font: { name: "Arial", size: 10, bold: bad, color: { argb: bad ? "FFFFFFFF" : "FF000000" } },
    border: BORDER,
    alignment: CENTER,
  });
}

const lastCol = (sheet: ExcelJS.Worksheet, row: number) => sheet.getRow(row).cellCount;

function datesInRow(sheet: ExcelJS.Worksheet, row: number, startCol: number) {
  const out: { date: string; col: number }[] = [];
  for (let col = startCol; col <= lastCol(sheet, row); col++) {
    const cell = sheet.getCell(row, col);
    if (!writable(cell)) continue;
    const t = normalizeDateText(cell.value);
    if (t) out.push({ date: t, col });
  }
  return out;
}

/** Inserts a date in chronological order (shifting later dates right) and returns its column. */
export function insertDateInOrder(sheet: ExcelJS.Worksheet, row: number, newDate: string, startCol: number): number {
  const existing = datesInRow(sheet, row, startCol);
  for (const e of existing) if (normalizeDateText(e.date) === normalizeDateText(newDate)) return e.col;
  const nv = dateSortValue(newDate);
  let insertCol = startCol;
  for (const e of existing) {
    if (nv < dateSortValue(e.date)) break;
    insertCol = e.col + 1;
  }
  if (existing.length) {
    const last = Math.max(...existing.map((e) => e.col));
    for (let col = last; col >= insertCol; col--) {
      const src = sheet.getCell(row, col);
      const dst = sheet.getCell(row, col + 1);
      dst.value = src.value;
      copyStyle(src, dst);
    }
  }
  return insertCol;
}

function ensureTrialHeader(sheet: ExcelJS.Worksheet, headerRow: number, col: number) {
  const cell = sheet.getCell(headerRow, col);
  if (!writable(cell) || cleanText(cell.value)) return;
  cell.value = `Trial-${col - 1}`;
  style(cell, { fill: YELLOW, font: BOLD, border: BORDER, alignment: CENTER });
}

function findLocoColumn(sheet: ExcelJS.Worksheet): { row: number; col: number } {
  for (let r = 1; r <= Math.min(sheet.rowCount, 20); r++) {
    const headers: unknown[] = [];
    for (let c = 1; c <= 30; c++) headers.push(sheet.getCell(r, c).value);
    const i = findColumn(headers, ["locoid", "loco"]);
    if (i !== null) return { row: r, col: i + 1 };
  }
  return { row: 1, col: 1 };
}

function ensureSheet2(wb: ExcelJS.Workbook): ExcelJS.Worksheet {
  let s = wb.getWorksheet("Sheet2");
  if (!s) {
    if (wb.worksheets.length >= 2) {
      s = wb.worksheets[1];
      s.name = "Sheet2";
    } else s = wb.addWorksheet("Sheet2");
  }
  ["LOCO ID", "date", "company"].forEach((h, i) => {
    const c = s!.getCell(1, i + 1);
    if (!cleanText(c.value)) c.value = h;
    style(c, { fill: HEADER, font: BOLD, border: BORDER, alignment: CENTER });
  });
  return s;
}

export interface MasterUpdate {
  workbook: Uint8Array;
  inMaster: number;
  addedToSheet2: number;
  badRows: { loco: string; date: string; company: string; section: string }[];
}

export async function updateMaster(
  master: Uint8Array,
  results: LocoResults,
  makeOf: (loco: string) => string | undefined,
  primaryMake: string,
  longName: (section: string) => string
): Promise<MasterUpdate> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(master) as unknown as ArrayBuffer);
  const sheet1 = wb.getWorksheet("Sheet1") ?? wb.worksheets[0];
  const { row: headerRow, col: locoCol } = findLocoColumn(sheet1);
  const sheet2 = ensureSheet2(wb);

  // first row of each loco in Sheet1
  const locoRow = new Map<string, number>();
  for (let r = 1; r <= sheet1.rowCount; r++) {
    const l = normalizeLoco(sheet1.getCell(r, locoCol).value);
    if (l && !locoRow.has(l)) locoRow.set(l, r);
  }
  // existing Sheet2 loco+date pairs
  const s2seen = new Set<string>();
  let s2last = 1;
  for (let r = 2; r <= sheet2.rowCount; r++) {
    if ([1, 2, 3].some((c) => cleanText(sheet2.getCell(r, c).value))) s2last = r;
    s2seen.add(`${normalizeLoco(sheet2.getCell(r, 1).value)}\u0000${normalizeDateText(sheet2.getCell(r, 2).value)}`);
  }

  let inMaster = 0;
  let addedToSheet2 = 0;
  const sortedLocos = [...results.keys()].sort((a, b) => locoSortKey(a) - locoSortKey(b) || a.localeCompare(b));
  for (const loco of sortedLocos) {
    const row = locoRow.get(loco);
    if (row) inMaster++;
    const dates = [...results.get(loco)!.keys()].sort((a, b) => dateSortValue(a) - dateSortValue(b));
    for (const date of dates) {
      const { isBad } = results.get(loco)!.get(date)!;
      if (row) {
        const col = insertDateInOrder(sheet1, row, date, locoCol + 1);
        ensureTrialHeader(sheet1, headerRow, col);
        const cell = sheet1.getCell(row, col);
        if (col > locoCol + 1 && writable(sheet1.getCell(row, col - 1))) copyStyle(sheet1.getCell(row, col - 1), cell);
        setResult(cell, date, isBad);
      } else {
        const key = `${normalizeLoco(loco)}\u0000${normalizeDateText(date)}`;
        if (s2seen.has(key)) continue;
        s2seen.add(key);
        s2last += 1;
        sheet2.getCell(s2last, 1).value = loco;
        sheet2.getCell(s2last, 3).value = makeOf(loco) ?? "";
        setResult(sheet2.getCell(s2last, 2), date, isBad);
        for (let c = 1; c <= 3; c++) style(sheet2.getCell(s2last, c), { border: BORDER, alignment: CENTER });
        addedToSheet2++;
      }
    }
  }

  // ---- Sheet3: rebuilt every run ----
  const old = wb.getWorksheet("Sheet3");
  if (old) wb.removeWorksheet(old.id);
  const s3 = wb.addWorksheet("Sheet3");
  s3.mergeCells("A1:D1");
  s3.getCell("A1").value = "MEDHA";
  style(s3.getCell("A1"), { font: BOLD, alignment: CENTER });
  s3.mergeCells("F1:I1");
  s3.getCell("F1").value = "OTHER FIRMS";
  style(s3.getCell("F1"), { font: BOLD, alignment: CENTER });
  for (const start of [1, 6]) {
    ["LOCO ID", "date", "company", "section"].forEach((h, i) => {
      const c = s3.getCell(2, start + i);
      c.value = h;
      style(c, { fill: HEADER, font: BOLD, border: BORDER, alignment: CENTER });
    });
  }
  let medhaRow = 3;
  let otherRow = 3;
  const primary = primaryMake.trim().toUpperCase();
  const badRows: MasterUpdate["badRows"] = [];
  for (const loco of sortedLocos) {
    const company = makeOf(loco) ?? "";
    const isPrimary = company.trim().toUpperCase() === primary;
    const dates = [...results.get(loco)!.keys()].sort((a, b) => dateSortValue(a) - dateSortValue(b));
    for (const date of dates) {
      const { isBad, badSections } = results.get(loco)!.get(date)!;
      if (!isBad) continue;
      for (const code of [...badSections].sort()) {
        const section = longName(code);
        const row = isPrimary ? medhaRow++ : otherRow++;
        const start = isPrimary ? 1 : 6;
        [loco, date, company, section].forEach((v, i) => {
          const c = s3.getCell(row, start + i);
          c.value = v;
          style(c, { border: BORDER, font: NORMAL, alignment: CENTER });
        });
        setResult(s3.getCell(row, start + 1), date, true);
        badRows.push({ loco, date, company, section });
      }
    }
  }
  for (let c = 1; c <= 9; c++) s3.getColumn(c).width = c === 5 ? 3 : 14;

  const buf = await wb.xlsx.writeBuffer();
  return { workbook: new Uint8Array(buf as ArrayBuffer), inMaster, addedToSheet2, badRows };
}
