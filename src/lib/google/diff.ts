import ExcelJS from "exceljs";

/** What we track for one cell: value plus the formatting the RadTx tool writes. */
export interface CellState {
  v: string | number | null; // text, number, or "=formula"; dates are stored as serial numbers
  nf: string | null;         // number format for dates
  f: string | null;          // fill colour RRGGBB
  b: boolean;                // bold
  c: string | null;          // font colour RRGGBB
  fn: string | null;         // font name
  fs: number | null;         // font size
  a: boolean;                // centered
  br: boolean;               // thin border
}
export interface Change { r: number; c: number; before: CellState; after: CellState }
export interface TabDiff {
  changes: Change[];
  merges: { before: string[]; after: string[] } | null;
  widths: Record<number, number> | null;
}
export interface MasterDiff { tabs: Record<string, TabDiff> }

export const TABS = ["Sheet1", "Sheet2", "Sheet3"];
const MAX_COLS = 200;
const MAX_ROWS = 20000;
const EXCEL_EPOCH = Date.UTC(1899, 11, 30);

const last6 = (s: unknown) => (typeof s === "string" && s.length >= 6 ? s.slice(-6).toUpperCase() : null);

export function cellState(cell: ExcelJS.Cell): CellState {
  const raw = cell.value as unknown;
  let v: CellState["v"] = null;
  let nf: string | null = null;
  if (raw instanceof Date) {
    v = Math.round(((raw.getTime() - EXCEL_EPOCH) / 86_400_000) * 1e6) / 1e6;
    nf = "dd/mm/yy";
  } else if (raw !== null && raw !== undefined) {
    if (typeof raw === "object") {
      const o = raw as { formula?: string; sharedFormula?: string; richText?: { text: string }[]; text?: string };
      if (o.richText) v = o.richText.map((t) => t.text).join("");
      else if (o.formula !== undefined) v = "=" + o.formula;
      else if (o.sharedFormula !== undefined) v = "=" + o.sharedFormula;
      else if (o.text !== undefined) v = String(o.text);
    } else if (typeof raw === "boolean") v = raw ? "TRUE" : "FALSE";
    else v = raw as string | number;
    if (typeof v === "string" && v === "") v = null;
  }
  const fill = cell.fill as ExcelJS.FillPattern | undefined;
  const border = cell.border;
  return {
    v, nf,
    f: fill && fill.type === "pattern" && fill.pattern === "solid" ? last6(fill.fgColor?.argb) : null,
    b: !!cell.font?.bold,
    c: last6(cell.font?.color?.argb),
    fn: cell.font?.name ?? null,
    fs: cell.font?.size ?? null,
    a: cell.alignment?.horizontal === "center",
    br: !!(border?.left || border?.right || border?.top || border?.bottom),
  };
}

const same = (a: CellState, b: CellState) =>
  a.v === b.v && a.nf === b.nf && a.f === b.f && a.b === b.b && a.c === b.c && a.fn === b.fn && a.fs === b.fs && a.a === b.a && a.br === b.br;

const isSlave = (c: ExcelJS.Cell) => c.isMerged && c.master.address !== c.address;
const mergesOf = (ws: ExcelJS.Worksheet | undefined): string[] => (ws ? [...(((ws.model as unknown as { merges?: string[] }).merges) ?? [])] : []);
const EMPTY: CellState = { v: null, nf: null, f: null, b: false, c: null, fn: null, fs: null, a: false, br: false };

async function load(bytes: Uint8Array) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer);
  return wb;
}

/** Cell-by-cell difference between the master as read and the updated workbook. */
export async function diffMasters(beforeBytes: Uint8Array, afterBytes: Uint8Array): Promise<MasterDiff> {
  const [bw, aw] = await Promise.all([load(beforeBytes), load(afterBytes)]);
  const out: MasterDiff = { tabs: {} };
  for (const name of TABS) {
    const b = bw.getWorksheet(name);
    const a = aw.getWorksheet(name);
    if (!a) continue;
    const rows = Math.min(Math.max(a.rowCount, b?.rowCount ?? 0), MAX_ROWS);
    const cols = Math.min(Math.max(a.columnCount, b?.columnCount ?? 0, 1) + 1, MAX_COLS);
    const changes: Change[] = [];
    for (let r = 1; r <= rows; r++) {
      for (let c = 1; c <= cols; c++) {
        const bc = b?.getCell(r, c);
        const ac = a.getCell(r, c);
        if ((bc && isSlave(bc)) || isSlave(ac)) continue;
        const before = bc ? cellState(bc) : EMPTY;
        const after = cellState(ac);
        if (!same(before, after)) changes.push({ r, c, before, after });
      }
    }
    const mb = mergesOf(b), ma = mergesOf(a);
    const mergesChanged = JSON.stringify([...mb].sort()) !== JSON.stringify([...ma].sort());
    // Sheet3 is rebuilt every run: also carry its column widths.
    const widths = name === "Sheet3" && changes.length ? Object.fromEntries(Array.from({ length: 9 }, (_, i) => [i + 1, a.getColumn(i + 1).width ?? 14])) : null;
    if (changes.length || mergesChanged) out.tabs[name] = { changes, merges: mergesChanged ? { before: mb, after: ma } : null, widths };
  }
  return out;
}

export const countChanges = (d: MasterDiff) => Object.fromEntries(Object.entries(d.tabs).map(([k, v]) => [k, v.changes.length]));

/** Do the cells that will be written still look the way they did when the diff was made? */
export async function conflicts(currentBytes: Uint8Array, diff: MasterDiff, side: "before" | "after"): Promise<number> {
  const wb = await load(currentBytes);
  let n = 0;
  for (const [name, tab] of Object.entries(diff.tabs)) {
    const ws = wb.getWorksheet(name);
    for (const ch of tab.changes) {
      const cell = ws?.getCell(ch.r, ch.c);
      const cur = cell && !isSlave(cell) ? cellState(cell) : EMPTY;
      const expected = ch[side];
      // Values decide a conflict; formatting can differ slightly between Excel and Google.
      if (cur.v !== expected.v) n++;
    }
  }
  return n;
}

// ---------- Google Sheets request building ----------

const rgb = (hex: string) => ({ red: parseInt(hex.slice(0, 2), 16) / 255, green: parseInt(hex.slice(2, 4), 16) / 255, blue: parseInt(hex.slice(4, 6), 16) / 255 });
const thin = { style: "SOLID", color: rgb("BFBFBF") };

function cellData(s: CellState) {
  const fmt: Record<string, unknown> = {};
  if (s.f) fmt.backgroundColor = rgb(s.f);
  const text: Record<string, unknown> = { bold: s.b };
  if (s.fn) text.fontFamily = s.fn;
  if (s.fs) text.fontSize = s.fs;
  if (s.c) text.foregroundColor = rgb(s.c);
  fmt.textFormat = text;
  if (s.a) fmt.horizontalAlignment = "CENTER";
  if (s.br) fmt.borders = { top: thin, bottom: thin, left: thin, right: thin };
  if (s.nf) fmt.numberFormat = { type: "DATE", pattern: s.nf };
  const value: Record<string, unknown> = {};
  if (s.v !== null) {
    if (typeof s.v === "number") value.numberValue = s.v;
    else if (s.v.startsWith("=")) value.formulaValue = s.v;
    else value.stringValue = s.v;
  }
  return { userEnteredValue: Object.keys(value).length ? value : undefined, userEnteredFormat: fmt };
}

const FIELDS = "userEnteredValue,userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,borders,numberFormat)";

function a1(range: string, sheetId: number) {
  const m = range.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/);
  if (!m) throw new Error(`Bad range ${range}`);
  const col = (s: string) => s.split("").reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  return { sheetId, startRowIndex: +m[2] - 1, endRowIndex: +m[4], startColumnIndex: col(m[1]) - 1, endColumnIndex: col(m[3]) };
}

/** Turns a diff into batchUpdate requests. direction "forward" applies "after", "inverse" restores "before". */
export function buildRequests(diff: MasterDiff, tabIds: Record<string, number>, direction: "forward" | "inverse"): unknown[] {
  const reqs: unknown[] = [];
  for (const [name, tab] of Object.entries(diff.tabs)) {
    const sheetId = tabIds[name];
    if (sheetId === undefined) throw new Error(`The sheet has no tab named ${name}`);
    const from = direction === "forward" ? "before" : "after";
    const to = direction === "forward" ? "after" : "before";
    if (tab.merges) for (const m of tab.merges[from]) reqs.push({ unmergeCells: { range: a1(m, sheetId) } });
    if (tab.widths) {
      for (const [col, width] of Object.entries(tab.widths)) {
        // Google uses pixels; Excel width units are characters.
        reqs.push({ updateDimensionProperties: { range: { sheetId, dimension: "COLUMNS", startIndex: +col - 1, endIndex: +col }, properties: { pixelSize: Math.round(+width * 7 + 5) }, fields: "pixelSize" } });
      }
    }
    // group consecutive cells of a row into one request
    const byRow = new Map<number, Change[]>();
    for (const ch of tab.changes) (byRow.get(ch.r) ?? byRow.set(ch.r, []).get(ch.r)!).push(ch);
    for (const [row, list] of byRow) {
      list.sort((x, y) => x.c - y.c);
      let run: Change[] = [];
      const flush = () => {
        if (!run.length) return;
        reqs.push({
          updateCells: {
            start: { sheetId, rowIndex: row - 1, columnIndex: run[0].c - 1 },
            rows: [{ values: run.map((c) => cellData(c[to])) }],
            fields: FIELDS,
          },
        });
        run = [];
      };
      for (const ch of list) {
        if (run.length && ch.c !== run[run.length - 1].c + 1) flush();
        run.push(ch);
      }
      flush();
    }
    if (tab.merges) for (const m of tab.merges[to]) reqs.push({ mergeCells: { range: a1(m, sheetId), mergeType: "MERGE_ALL" } });
  }
  return reqs;
}
