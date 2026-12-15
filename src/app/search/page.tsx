import type { Metadata } from "next";
import { pageMe } from "@/lib/auth";
import { loadMakes } from "@/lib/makes";
import { adminClient } from "@/lib/supabase/admin";
import { normalizeLocoId } from "@/lib/unique/normalize";

export const metadata: Metadata = { title: "Loco Search" };
export const dynamic = "force-dynamic";

type Params = { q?: string };

const when = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export default async function SearchPage({ searchParams }: { searchParams: Promise<Params> | Params }) {
  const me = await pageMe();
  const raw = String((await searchParams).q ?? "").trim();
  const id = normalizeLocoId(raw);
  const db = adminClient();

  let found: null | {
    make: string | undefined; makeNote: string; inList: { added_at: string; source: string } | null; ignored: { reason: string | null; added_at: string } | null;
    runs: { id: string; created_at: string; input_name: string | null; created_by: string | null }[]; totalRuns: number; visibleOnly: boolean;
  } = null;

  if (id) {
    let runsQ = db.from("runs").select("id, created_at, input_name, created_by").eq("tool", "ltt").eq("status", "done").contains("stats", { locos: [id] }).order("created_at", { ascending: false }).limit(50);
    const visibleOnly = me.role !== "admin";
    if (visibleOnly) runsQ = runsQ.eq("created_by", me.id);
    const [makes, inList, ignored, runs, total] = await Promise.all([
      loadMakes().then((m) => ({ make: m.makeOf(id), note: m.source === "cache" ? "from the saved copy (the portal could not be reached)" : "" }), () => ({ make: undefined, note: "the loco portal could not be reached" })),
      db.from("unique_locos").select("added_at, source").eq("loco_id", id).maybeSingle(),
      db.from("ignored_locos").select("reason, added_at").eq("loco_id", id).maybeSingle(),
      runsQ,
      db.from("runs").select("id", { count: "exact", head: true }).eq("tool", "ltt").eq("status", "done").contains("stats", { locos: [id] }),
    ]);
    found = { make: makes.make, makeNote: makes.note, inList: inList.data ?? null, ignored: ignored.data ?? null, runs: runs.data ?? [], totalRuns: total.count ?? 0, visibleOnly };
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Loco Search</h1>
        <p className="text-sm text-muted">Type a loco id to see its make, whether it is in the unique list or ignored, and the Daily Loco Trails runs that included it.</p>
      </div>

      <form action="/search" className="card flex flex-wrap items-center gap-3 p-4">
        <input name="q" defaultValue={raw} className="field max-w-xs flex-1" placeholder="Loco id, e.g. 12345" inputMode="text" autoComplete="off" aria-label="Loco id" autoFocus />
        <button className="btn-primary">Search</button>
      </form>

      {raw && !id && <p role="alert" className="rounded-md border border-stop/30 bg-stop-soft px-4 py-3 text-sm text-stop">“{raw}” is not a valid loco id. Use letters and numbers only, for example 12345.</p>}

      {found && id && (
        <section className="card space-y-5 p-6" aria-live="polite">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm text-muted">Loco</p>
              <p className="num text-5xl text-white">{id}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {found.ignored ? <span className="badge badge-failed">Ignored</span> : found.inList ? <span className="badge badge-radtx">In the unique list</span> : <span className="badge">Not in the unique list</span>}
              <span className={`badge ${found.make ? "badge-ltt" : ""}`}>{found.make ? `Make: ${found.make}` : "Make not found"}</span>
            </div>
          </div>

          {found.ignored && (
            <p className="rounded-md border border-stop/30 bg-stop-soft px-4 py-3 text-sm text-stop">
              This loco is on the admin ignore list{found.ignored.reason ? ` (${found.ignored.reason})` : ""} since {when(found.ignored.added_at)}. It is skipped in Daily Loco Trails and RadTx NMS and can’t be added to the unique list.
            </p>
          )}

          <dl className="grid gap-4 sm:grid-cols-3">
            <div className="card p-4"><dt className="text-sm text-muted">Make</dt><dd className="mt-1 text-lg font-semibold">{found.make ?? "Not in the portal’s list"}</dd>{found.makeNote && <dd className="mt-1 text-xs text-muted">{found.makeNote}</dd>}</div>
            <div className="card p-4"><dt className="text-sm text-muted">Unique list</dt><dd className="mt-1 text-lg font-semibold">{found.inList ? `Added ${when(found.inList.added_at)}` : "Not in the list"}</dd>{found.inList && <dd className="mt-1 text-xs text-muted">Source: {found.inList.source}</dd>}</div>
            <div className="card p-4"><dt className="text-sm text-muted">Daily Loco Trails runs</dt><dd className="mt-1 text-lg font-semibold">{found.totalRuns} {found.totalRuns === 1 ? "run" : "runs"}</dd>{found.visibleOnly && found.totalRuns > found.runs.length && <dd className="mt-1 text-xs text-muted">You can open your own {found.runs.length}.</dd>}</div>
          </dl>

          {found.runs.length > 0 ? (
            <div className="overflow-x-auto rounded-md border border-line">
              <table className="w-full min-w-[480px] border-collapse">
                <thead><tr><th className="th">Run date</th><th className="th">Input</th><th className="th" /></tr></thead>
                <tbody>
                  {found.runs.map((r) => (
                    <tr key={r.id}>
                      <td className="td">{when(r.created_at)}</td>
                      <td className="td text-muted">{r.input_name ?? "Upload"}</td>
                      <td className="td text-right"><a className="link-quiet" href={`/api/runs/${r.id}/download`}>Download result</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted">{found.totalRuns > 0 ? "This loco appears in runs made by other users." : "No Daily Loco Trails run has included this loco yet."}</p>
          )}
        </section>
      )}
    </div>
  );
}
