"use client";
import { useMemo, useState } from "react";

export interface LocoRow { id: string; firm: string; at: string }

const PAGE = 200;

export function LocoList({ rows, firms }: { rows: LocoRow[]; firms: string[] }) {
  const [firm, setFirm] = useState("All");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);

  const filtered = useMemo(() => {
    const term = q.trim().toUpperCase();
    return rows.filter((r) => (firm === "All" || r.firm === firm) && (!term || r.id.includes(term)));
  }, [rows, firm, q]);

  const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN");

  return (
    <section className="card space-y-4 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-base font-semibold">All locos</h2>
        <label className="sr-only" htmlFor="loco-search">Search loco id</label>
        <input id="loco-search" className="field max-w-[180px]" placeholder="Search loco id" value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} inputMode="numeric" />
        <label className="sr-only" htmlFor="loco-firm">Firm</label>
        <select id="loco-firm" className="field max-w-[200px]" value={firm} onChange={(e) => { setFirm(e.target.value); setShown(PAGE); }}>
          <option>All</option>
          {firms.map((f) => <option key={f}>{f}</option>)}
        </select>
      </div>
      <p className="text-sm text-muted">{filtered.length} loco{filtered.length === 1 ? "" : "s"}{firm !== "All" ? ` in ${firm}` : ""}{q ? ` matching “${q}”` : ""}</p>
      <div className="max-h-[28rem] overflow-auto rounded-md border border-line">
        <table className="w-full border-collapse">
          <thead className="sticky top-0"><tr><th className="th">Loco ID</th><th className="th">Firm</th><th className="th">Added</th></tr></thead>
          <tbody>
            {filtered.slice(0, shown).map((r) => (
              <tr key={r.id}><td className="td font-medium">{r.id}</td><td className="td">{r.firm}</td><td className="td text-muted">{day(r.at)}</td></tr>
            ))}
            {filtered.length === 0 && <tr><td className="td text-muted" colSpan={3}>No locos match.</td></tr>}
          </tbody>
        </table>
      </div>
      {filtered.length > shown && <button className="btn-quiet" onClick={() => setShown((n) => n + PAGE)}>Show {Math.min(PAGE, filtered.length - shown)} more</button>}
    </section>
  );
}
