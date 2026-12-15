"use client";
import { useEffect, useState } from "react";

interface Entry { id: number; at: string; actor_name: string | null; action: string; target: string | null; detail: Record<string, unknown> | null }

const WHAT: Record<string, string> = {
  "user.create": "created the user", "user.update": "changed the user", "settings.update": "changed settings",
  "alias.add": "added a make name", "alias.remove": "removed a make name", "ignored.add": "added to the ignore list", "ignored.remove": "removed from the ignore list",
  "unique.add": "added a run's locos to the unique list", "unique.import": "imported the unique list", "makes.refresh": "refreshed the makes from the portal",
  "master.apply": "wrote to the Google master sheet", "master.undo": "undid the last Google master write",
};

function summary(e: Entry): string {
  const d = e.detail ?? {};
  const bits: string[] = [];
  if (typeof d.added === "number") bits.push(`${d.added} added`);
  if (typeof d.alreadyInList === "number" && d.alreadyInList) bits.push(`${d.alreadyInList} already in the list`);
  if (typeof d.removedFromUniqueList === "number" && d.removedFromUniqueList) bits.push(`${d.removedFromUniqueList} removed from the unique list`);
  if (typeof d.changedCells === "number") bits.push(`${d.changedCells} cells changed`);
  if (typeof d.count === "number") bits.push(`${d.count} items`);
  if (typeof d.role === "string") bits.push(`role: ${d.role}`);
  if (typeof d.active === "boolean") bits.push(d.active ? "activated" : "deactivated");
  if (d.passwordReset === true) bits.push("password reset");
  if (typeof d.reason === "string" && d.reason) bits.push(`reason: ${d.reason}`);
  return bits.join(", ");
}

/** Admin only: who changed what, and when. */
export function ActivityPanel() {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/admin/activity?limit=100").then(async (r) => {
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Could not load the activity log");
      setEntries(j.entries);
    }).catch((e) => setError(e.message));
  }, []);

  return (
    <section className="card space-y-3 p-5">
      <div>
        <h2 className="text-base font-semibold">Activity log</h2>
        <p className="text-sm text-muted">Who changed what, and when. The latest 100 actions: users, settings, make names, the ignore list, the unique list and the Google master sheet.</p>
      </div>
      {error && <p role="alert" className="rounded-md bg-stop-soft px-3 py-2 text-sm text-stop">{error}</p>}
      {entries && entries.length === 0 && <p className="text-sm text-muted">Nothing has been recorded yet.</p>}
      {entries && entries.length > 0 && (
        <div className="max-h-96 overflow-auto rounded-md border border-line">
          <table className="w-full border-collapse">
            <thead className="sticky top-0"><tr><th className="th">When</th><th className="th">Who</th><th className="th">What</th><th className="th">Details</th></tr></thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id}>
                  <td className="td whitespace-nowrap text-muted">{new Date(e.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</td>
                  <td className="td font-medium">{e.actor_name ?? "–"}</td>
                  <td className="td">{WHAT[e.action] ?? e.action}{e.target ? <span className="text-muted"> · {e.target}</span> : null}</td>
                  <td className="td text-muted">{summary(e) || "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
