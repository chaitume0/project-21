import fs from "node:fs";
import { buildRequests, conflicts, countChanges, diffMasters, type CellState } from "../src/lib/google/diff";

const before = new Uint8Array(fs.readFileSync("/mnt/user-data/uploads/1794807693497_Master_Sheet.xlsx"));
const after = new Uint8Array(fs.readFileSync("/home/claude/radtx_test/ts_out.xlsx"));
const hex = (c: any) => [c.red, c.green, c.blue].map((x: number) => Math.round(x * 255).toString(16).padStart(2, "0")).join("").toUpperCase();

function decode(cell: any): CellState {
  const f = cell.userEnteredFormat ?? {}, t = f.textFormat ?? {}, v = cell.userEnteredValue ?? {};
  return {
    v: v.numberValue ?? v.formulaValue ?? v.stringValue ?? null,
    nf: f.numberFormat?.pattern ?? null,
    f: f.backgroundColor ? hex(f.backgroundColor) : null,
    b: !!t.bold, c: t.foregroundColor ? hex(t.foregroundColor) : null,
    fn: t.fontFamily ?? null, fs: t.fontSize ?? null,
    a: f.horizontalAlignment === "CENTER", br: !!f.borders,
  };
}

(async () => {
  const t0 = Date.now();
  const diff = await diffMasters(before, after);
  console.log("diff in", Date.now() - t0, "ms; changed cells per tab:", countChanges(diff));
  console.log("Sheet3 merges:", JSON.stringify(diff.tabs.Sheet3?.merges), "widths:", JSON.stringify(diff.tabs.Sheet3?.widths));

  const ids = { Sheet1: 11, Sheet2: 22, Sheet3: 33 };
  for (const dir of ["forward", "inverse"] as const) {
    const reqs = buildRequests(diff, ids, dir) as any[];
    const kinds: Record<string, number> = {};
    reqs.forEach((r) => { const k = Object.keys(r)[0]; kinds[k] = (kinds[k] ?? 0) + 1; });
    // decode every written cell and compare with the intended state
    let ok = 0, bad = 0;
    const want = new Map<string, CellState>();
    for (const [name, tab] of Object.entries(diff.tabs)) for (const ch of tab.changes) want.set(`${ids[name as keyof typeof ids]}|${ch.r}|${ch.c}`, dir === "forward" ? ch.after : ch.before);
    for (const r of reqs) {
      if (!r.updateCells) continue;
      const { start, rows } = r.updateCells;
      rows[0].values.forEach((cell: any, i: number) => {
        const k = `${start.sheetId}|${start.rowIndex + 1}|${start.columnIndex + 1 + i}`;
        const w = want.get(k);
        const got = decode(cell);
        if (w && JSON.stringify({ ...w, nf: w.v !== null && typeof w.v === "number" ? w.nf : null }) === JSON.stringify({ ...got, nf: got.nf && typeof got.v === "number" ? got.nf : null })) ok++;
        else { bad++; if (bad < 4) console.log("  mismatch", k, JSON.stringify(w), JSON.stringify(got)); }
        want.delete(k);
      });
    }
    console.log(`${dir}: ${reqs.length} requests`, kinds, `| cells encoded correctly ${ok}, wrong ${bad}, never written ${want.size}`);
  }

  console.log("conflicts: current == before ->", await conflicts(before, diff, "before"), "| current == after ->", await conflicts(after, diff, "after"), "| current(before) vs after ->", await conflicts(before, diff, "after"));
})();
