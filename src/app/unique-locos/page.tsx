import { redirect } from "next/navigation";
import { pageMe } from "@/lib/auth";
import { getSetting, loadMakes } from "@/lib/makes";
import { NOT_FOUND, summarize } from "@/lib/unique/export";
import { allLocoRows } from "@/lib/unique/service";
import { UniqueImport } from "@/components/UniqueImport";
import { LocoList, type LocoRow } from "@/components/LocoList";
import { RefreshMakes } from "@/components/RefreshMakes";

export const metadata = { title: "Unique Locos" };
export const dynamic = "force-dynamic";

export default async function UniqueLocos() {
  const me = await pageMe();

  let error = "";
  let summary: { total: number; firms: { firm: string; count: number }[] } | null = null;
  let list: LocoRow[] = [];
  let source: "portal" | "cache" = "portal";
  let fetchedAt = "";
  let primary = "MEDHA";
  try {
    const [rows, makes, p] = await Promise.all([allLocoRows(), loadMakes(), getSetting<string>("primary_make", "MEDHA")]);
    const firmOf = (l: string) => makes.makeOf(l) ?? NOT_FOUND;
    list = rows.map((r) => ({ id: r.id, firm: firmOf(r.id), at: r.at }));
    const s = summarize(rows.map((r) => r.id), firmOf);
    summary = { total: s.total, firms: s.firms };
    source = makes.source; fetchedAt = makes.fetchedAt; primary = p;
  } catch (e) {
    error = e instanceof Error ? e.message : "Could not load the list";
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Unique locos</h1>
          <p className="text-sm text-muted">Every loco that has run, counted once and grouped by firm. Firms come from the loco portal and refresh automatically.</p>
        </div>
        {summary && summary.total > 0 && <a className="btn-primary" href="/api/unique/export">Download Excel</a>}
      </div>

      {error && <p role="alert" className="rounded-md border border-stop/30 bg-stop-soft px-4 py-3 text-sm text-stop">{error}</p>}
      {source === "cache" && <p className="rounded-md bg-caution-soft px-4 py-3 text-sm text-caution">The loco portal could not be reached. Firms come from the copy saved {new Date(fetchedAt).toLocaleString("en-IN")}. {me.role === "admin" ? "Press “Get latest from the loco portal” below to try again." : "Ask an admin to refresh the portal data."}</p>}

      {me.role === "admin" && <RefreshMakes />}

      {summary && (
        <section className="card overflow-x-auto">
          <table className="w-full min-w-[360px] border-collapse">
            <thead><tr><th className="th">Firm</th><th className="th">Locos</th><th className="th">Share</th></tr></thead>
            <tbody>
              {summary.firms.map((f) => (
                <tr key={f.firm} className={f.firm.toUpperCase() === primary.toUpperCase() ? "bg-rail-soft" : ""}>
                  <td className="td font-medium">{f.firm}</td>
                  <td className="td">{f.count}</td>
                  <td className="td text-muted">{summary!.total ? ((f.count / summary!.total) * 100).toFixed(1) : "0"}%</td>
                </tr>
              ))}
              <tr><td className="td font-bold">Total</td><td className="td font-bold">{summary.total}</td><td className="td" /></tr>
            </tbody>
          </table>
          {summary.total === 0 && <p className="px-4 py-3 text-sm text-muted">The list is empty. Import your existing list below, or add the locos of a Daily Loco Trails run from its result screen.</p>}
        </section>
      )}

      {summary && summary.total > 0 && <LocoList rows={list} firms={summary.firms.map((f) => f.firm)} />}

      {me.role === "admin" && <UniqueImport />}
    </div>
  );
}
