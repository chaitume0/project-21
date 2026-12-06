"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { browserClient } from "@/lib/supabase/browser";

export function UniqueImport() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  async function onFile(file: File) {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/ltt/upload-url", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ext: "xlsx" }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Could not start the upload");
      const up = await browserClient().storage.from("uploads").uploadToSignedUrl(j.path, j.token, file);
      if (up.error) throw new Error(`Upload failed: ${up.error.message}`);
      const res = await fetch("/api/unique/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: j.path }) });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error ?? "Import failed");
      setMsg({ ok: true, text: `Read ${out.valid} loco ids: ${out.added} added, ${out.known} were already in the list.` });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Something went wrong" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card space-y-3 p-5">
      <div>
        <h2 className="text-base font-semibold">Import an existing list (admin)</h2>
        <p className="text-sm text-muted">Upload your current list. The Loco IDs in the first column of the first sheet are added. Text and number versions of the same id count as one loco. Locos already in the list are skipped.</p>
      </div>
      <div className="flex items-center gap-3">
        <button className="btn-quiet" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Importing…" : "Choose a file"}</button>
        <input ref={input} type="file" accept=".xlsx,.xls,.ods,.csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
      </div>
      {msg && <p role="status" className={`rounded-md px-3 py-2 text-sm ${msg.ok ? "bg-go-soft text-go" : "bg-stop-soft text-stop"}`}>{msg.text}</p>}
    </section>
  );
}
