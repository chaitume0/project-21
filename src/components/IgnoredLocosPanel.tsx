"use client";
import { useCallback, useEffect, useState } from "react";

interface Ignored { loco_id: string; reason: string | null; added_at: string }

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error ?? `Request failed (${res.status})`);
  return j;
}

/** Admin only: locos listed here are skipped in Daily Loco Trails and RadTx NMS and can never be added to the unique list. It applies to every user, admins included. */
export function IgnoredLocosPanel() {
  const [list, setList] = useState<Ignored[]>([]);
  const [ids, setIds] = useState("");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState({ text: "", ok: false });
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => setList((await call("/api/admin/ignored", "GET")).ignored), []);
  useEffect(() => { load().catch((e) => setMsg({ text: e.message, ok: false })); }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const j = await call("/api/admin/ignored", "POST", { ids, reason });
      const parts = [`${j.added} added to the ignore list`];
      if (j.alreadyIgnored) parts.push(`${j.alreadyIgnored} were already on it`);
      if (j.removedFromUniqueList) parts.push(`${j.removedFromUniqueList} removed from the unique list`);
      if (j.invalid?.length) parts.push(`not valid loco ids: ${j.invalid.join(", ")}`);
      setMsg({ text: parts.join(". ") + ".", ok: !j.invalid?.length });
      setIds(""); setReason("");
      await load();
    } catch (er) { setMsg({ text: (er as Error).message, ok: false }); }
    setBusy(false);
  }
  async function remove(id: string) {
    try { await call(`/api/admin/ignored?loco=${encodeURIComponent(id)}`, "DELETE"); setMsg({ text: `${id} removed from the ignore list. It will be processed again from the next run.`, ok: true }); await load(); }
    catch (er) { setMsg({ text: (er as Error).message, ok: false }); }
  }

  return (
    <section className="card space-y-4 p-5">
      <div>
        <h2 className="text-base font-semibold">Ignored locos</h2>
        <p className="text-sm text-muted">
          Locos on this list are skipped in Daily Loco Trails and RadTx NMS, and can’t be added to the unique list. This applies to every user, admins included. Only admins can change it.
        </p>
      </div>
      <form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]" onSubmit={add}>
        <input className="field" placeholder="Loco ids, e.g. 12345 or 12345, 30208" value={ids} onChange={(e) => setIds(e.target.value)} required aria-label="Loco ids to ignore" />
        <input className="field" placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} aria-label="Reason" />
        <button className="btn-primary" disabled={busy}>{busy ? "Adding…" : "Add to ignore list"}</button>
      </form>
      {msg.text && <p role="status" className={`rounded-md px-3 py-2 text-sm ${msg.ok ? "bg-go-soft text-go" : "bg-stop-soft text-stop"}`}>{msg.text}</p>}
      {list.length === 0 ? (
        <p className="text-sm text-muted">No locos are ignored yet.</p>
      ) : (
        <div className="max-h-80 overflow-auto rounded-md border border-line">
          <table className="w-full border-collapse">
            <thead className="sticky top-0"><tr><th className="th">Loco id</th><th className="th">Reason</th><th className="th">Added</th><th className="th" /></tr></thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.loco_id}>
                  <td className="td font-medium">{r.loco_id}</td>
                  <td className="td text-muted">{r.reason ?? "–"}</td>
                  <td className="td text-muted">{new Date(r.added_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</td>
                  <td className="td text-right"><button className="btn-danger px-2.5 py-1" onClick={() => remove(r.loco_id)}>Remove</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
