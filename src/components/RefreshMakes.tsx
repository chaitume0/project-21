"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface Info { fetchedAt: string | null; count: number }
interface Result { count: number; byMake: { make: string; count: number }[]; cacheSaved: boolean; cacheError?: string }

export function RefreshMakes() {
  const router = useRouter();
  const [info, setInfo] = useState<Info | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");

  const load = () => fetch("/api/makes/status").then((r) => r.json()).then(setInfo).catch(() => undefined);
  useEffect(() => { load(); }, []);

  async function refresh() {
    setBusy(true); setError(""); setResult(null);
    try {
      const res = await fetch("/api/makes/refresh", { method: "POST" });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "Could not read the loco portal");
      setResult(j);
      await load();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const when = info?.fetchedAt ? new Date(info.fetchedAt).toLocaleString("en-IN") : null;
  return (
    <section className="card space-y-3 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h2 className="text-base font-semibold">Loco portal data</h2>
          <p className="text-sm text-muted">
            {info ? (when ? `Last saved copy: ${when} · ${info.count} locos with a make` : "No saved copy yet.") : "Checking…"}
          </p>
        </div>
        <button className="btn-primary" disabled={busy} onClick={refresh}>{busy ? "Getting data…" : "Get latest from the loco portal"}</button>
      </div>
      {result && (
        <div role="status" className="rounded-md bg-go-soft px-4 py-3 text-sm text-go">
          <p className="font-medium">Updated: {result.count} locos with a make.</p>
          <p>{result.byMake.map((m) => `${m.make} ${m.count}`).join(" · ")}</p>
          {!result.cacheSaved && <p className="mt-1 text-caution">The backup copy could not be saved: {result.cacheError}</p>}
        </div>
      )}
      {error && <p role="alert" className="rounded-md bg-stop-soft px-4 py-3 text-sm text-stop">{error}</p>}
    </section>
  );
}
