"use client";
import { useEffect, useRef, useState } from "react";
import JSZip from "jszip";
import { readRunStream, uploadBlobWithProgress } from "@/lib/progress-client";
import { RunProgress, useRunProgress } from "./ProgressBar";

interface RunResult {
  id: string;
  primaryMake: string;
  makeSource: "portal" | "cache";
  makesFetchedAt: string;
  stats: {
    filesRead: number; locosChecked: number; trialsProcessed: number; badLocos: number; ignoredGroups: number;
    inMaster: number; addedToSheet2: number;
    unmappedStations: { station: string; folder: string; rows: number }[];
    badRows: { loco: string; date: string; company: string; section: string }[];
  };
  skipped: { path: string; reason: string }[];
  warnings: string[];
}

type Data = { kind: "zip"; file: File } | { kind: "folder"; files: File[]; name: string };
const EXCEL = /\.(xls|xlsx|xlsm)$/i;
type RelFile = File & { webkitRelativePath: string };

async function uploadBlob(blob: Blob, ext: "zip" | "xlsx", onProgress: (done: number, total: number) => void = () => undefined) {
  return uploadBlobWithProgress(blob, ext, onProgress);
}

function FileRadtx() {
  const masterInput = useRef<HTMLInputElement>(null);
  const zipInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const [master, setMaster] = useState<File | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [phase, setPhase] = useState<"idle" | "packing" | "uploading" | "processing">("idle");
  const [error, setError] = useState("");
  const [result, setResult] = useState<RunResult | null>(null);
  const prog = useRunProgress();
  const busy = phase !== "idle";
  const phaseText = { idle: "", packing: "Packing the folder…", uploading: "Uploading…", processing: "Processing the trials…" }[phase];

  function onFolder(list: FileList | null) {
    if (!list || list.length === 0) return;
    const files = Array.from(list).filter((f) => EXCEL.test(f.name) && !f.name.startsWith("~$"));
    const name = (list[0] as RelFile).webkitRelativePath.split("/")[0] || "folder";
    setResult(null); setError("");
    if (files.length === 0) { setData(null); setError("That folder has no Excel files."); return; }
    setData({ kind: "folder", files, name });
  }

  async function run() {
    if (!master || !data) return;
    setError(""); setResult(null);
    prog.start();
    try {
      let blob: Blob;
      if (data.kind === "zip") blob = data.file;
      else {
        setPhase("packing");
        const zip = new JSZip();
        for (const f of data.files) zip.file((f as RelFile).webkitRelativePath, f);
        blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 1 } }, (m) => prog.update({ stage: "packing", done: m.percent, total: 100 }));
      }
      setPhase("uploading");
      prog.update({ stage: "uploading", done: 0, total: blob.size });
      const [masterPath, dataPath] = await Promise.all([
        uploadBlob(master, "xlsx"),
        uploadBlob(blob, "zip", (done, total) => prog.update({ stage: "uploading", done, total })),
      ]);
      setPhase("processing");
      prog.update({ stage: "starting" });
      const res = await fetch("/api/radtx/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ masterPath, dataPath, masterName: master.name }) });
      setResult(await readRunStream<RunResult>(res, prog.update));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setPhase("idle");
      prog.stop();
    }
  }

  const dataLabel = data ? (data.kind === "zip" ? data.file.name : `${data.name} (${data.files.length} Excel files)`) : "";

  return (
    <div className="space-y-6">
      <section className="card p-5">
        <h2 className="text-base font-semibold">1. Master sheet</h2>
        <p className="mt-1 text-sm text-muted">The master Excel file (.xlsx). The tool never changes it: results go into an updated copy that you download.</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button className="btn-quiet" disabled={busy} onClick={() => masterInput.current?.click()}>Choose master (.xlsx)</button>
          <input ref={masterInput} type="file" accept=".xlsx,.xlsm" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { setMaster(f); setResult(null); setError(""); } e.target.value = ""; }} />
          {master && <span className="text-sm font-medium">{master.name}</span>}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="text-base font-semibold">2. Section folders</h2>
        <p className="mt-1 text-sm text-muted">The main folder with one folder per section, or a ZIP of it. Sections are taken from the Station list, not from the folder names.</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button className="btn-quiet" disabled={busy} onClick={() => zipInput.current?.click()}>Choose a ZIP file</button>
          <button className="btn-quiet" disabled={busy} onClick={() => folderInput.current?.click()}>Choose a folder</button>
          <input ref={zipInput} type="file" accept=".zip" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { setData({ kind: "zip", file: f }); setResult(null); setError(""); } e.target.value = ""; }} />
          {/* @ts-expect-error webkitdirectory is not in the React typings */}
          <input ref={folderInput} type="file" webkitdirectory="" multiple hidden onChange={(e) => { onFolder(e.target.files); e.target.value = ""; }} />
          {data && <span className="text-sm font-medium">{dataLabel}</span>}
        </div>
      </section>

      <section className="card flex flex-wrap items-center gap-4 p-5">
        <div>
          <h2 className="text-base font-semibold">3. Run</h2>
          <p className="text-sm text-muted">{busy ? phaseText : "Makes are read from the loco portal at the start of every run."}</p>
        </div>
        <button className="btn-primary ml-auto" disabled={!master || !data || busy} onClick={run}>{busy ? phaseText : "Run RadTx NMS"}</button>
      </section>

      {prog.state && <RunProgress state={prog.state} />}

      {error && <p role="alert" className="rounded-md border border-stop/30 bg-stop-soft px-4 py-3 text-sm text-stop">{error}</p>}
      {result && <Result r={result} />}
    </div>
  );
}

function Result({ r }: { r: RunResult }) {
  const s = r.stats;
  return (
    <section className="card space-y-5 p-5" aria-live="polite">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-base font-semibold">Result</h2>
        {r.makeSource === "cache" && (
          <span className="rounded-full bg-caution-soft px-2.5 py-0.5 text-xs font-semibold text-caution">
            Portal unreachable: makes from the copy saved {new Date(r.makesFetchedAt).toLocaleString("en-IN")}
          </span>
        )}
        <a className="btn-primary ml-auto" href={`/api/runs/${r.id}/download`}>Download updated master</a>
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Stat label="Locos checked" value={s.locosChecked} />
        <Stat label="Trials processed" value={s.trialsProcessed} />
        <Stat label="Bad locos" value={s.badLocos} />
        <Stat label="Groups ignored (few stations)" value={s.ignoredGroups} />
        <Stat label="Locos found in master" value={s.inMaster} />
        <Stat label="Added to Sheet2 (not in master)" value={s.addedToSheet2} />
        <Stat label="Files read" value={s.filesRead} />
      </dl>

      {s.badRows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse">
            <thead><tr><th className="th">Loco</th><th className="th">Date</th><th className="th">Company</th><th className="th">Section</th></tr></thead>
            <tbody>
              {s.badRows.map((b, i) => (
                <tr key={i}><td className="td font-medium">{b.loco}</td><td className="td">{b.date}</td><td className="td">{b.company || "—"}</td><td className="td">{b.section}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {r.warnings.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-caution">{r.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
      {s.unmappedStations.length > 0 && (
        <details className="rounded-md border border-line">
          <summary className="cursor-pointer px-4 py-2 text-sm font-medium">{s.unmappedStations.length} stations are not in the Station list</summary>
          <ul className="grid gap-x-6 px-4 pb-3 text-sm sm:grid-cols-3">
            {s.unmappedStations.map((u) => <li key={u.station}>{u.station} <span className="text-muted">· folder {u.folder} · {u.rows} rows</span></li>)}
          </ul>
        </details>
      )}
      {r.skipped.length > 0 && (
        <div className="rounded-md border border-caution/40 bg-caution-soft">
          <h3 className="px-4 py-2 text-sm font-semibold text-caution">{r.skipped.length} file{r.skipped.length > 1 ? "s" : ""} skipped</h3>
          <ul className="max-h-64 divide-y divide-caution/20 overflow-auto px-4 pb-2 text-sm">
            {r.skipped.map((f) => <li key={f.path} className="py-1.5"><span className="font-medium">{f.path}</span><span className="text-muted"> — {f.reason}</span></li>)}
          </ul>
        </div>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-md bg-paper px-3 py-2">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-base font-semibold">{value}</dd>
    </div>
  );
}

interface Status { configured: boolean; serviceEmail?: string; lastRun?: { id: string; at: string; undoable: boolean } | null }
interface Preview extends Omit<RunResult, "id"> { previewId: string; changedCells: Record<string, number> }

export function RadtxRunner() {
  const [status, setStatus] = useState<Status | null>(null);
  const [mode, setMode] = useState<"google" | "file">("google");
  useEffect(() => {
    fetch("/api/radtx/google/status").then((r) => r.json()).then((j) => { setStatus(j); if (!j.configured) setMode("file"); }).catch(() => { setStatus({ configured: false }); setMode("file"); });
  }, []);
  if (!status) return <p className="text-sm text-muted">Loading…</p>;
  return (
    <div className="space-y-6">
      {status.configured && (
        <div className="inline-flex rounded-full border border-line bg-paper p-1 text-sm font-medium" role="tablist" aria-label="Master source">
          {([["google", "Master in Google Sheet"], ["file", "Upload a master file"]] as const).map(([m, label]) => (
            <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={`relative overflow-hidden rounded-full px-4 py-1.5 transition-all duration-200 active:scale-95 ${mode === m ? "bg-rail text-night shadow-md" : "text-ink/80 hover:bg-paper"}`}>{label}</button>
          ))}
        </div>
      )}
      {mode === "google" && status.configured ? <GoogleRadtx status={status} onStatus={setStatus} /> : <FileRadtx />}
    </div>
  );
}

function GoogleRadtx({ status, onStatus }: { status: Status; onStatus: (s: Status) => void }) {
  const zipInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<Data | null>(null);
  const [phase, setPhase] = useState<"idle" | "packing" | "uploading" | "previewing" | "writing" | "undoing">("idle");
  const [error, setError] = useState("");
  const prog = useRunProgress();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [done, setDone] = useState<{ runId: string; backup: string; changedCells: Record<string, number> } | null>(null);
  const [undone, setUndone] = useState(false);
  const busy = phase !== "idle";
  const phaseText = { idle: "", packing: "Packing the folder…", uploading: "Uploading…", previewing: "Reading the sheet and checking the trials…", writing: "Backing up and writing to the Google Sheet…", undoing: "Restoring the previous values…" }[phase];

  function onFolder(list: FileList | null) {
    if (!list || list.length === 0) return;
    const files = Array.from(list).filter((f) => EXCEL.test(f.name) && !f.name.startsWith("~$"));
    const name = (list[0] as RelFile).webkitRelativePath.split("/")[0] || "folder";
    reset();
    if (files.length === 0) { setData(null); setError("That folder has no Excel files."); return; }
    setData({ kind: "folder", files, name });
  }
  function reset() { setError(""); setPreview(null); setDone(null); setUndone(false); }

  async function doPreview() {
    if (!data) return;
    reset();
    prog.start();
    try {
      let blob: Blob;
      if (data.kind === "zip") blob = data.file;
      else {
        setPhase("packing");
        const zip = new JSZip();
        for (const f of data.files) zip.file((f as RelFile).webkitRelativePath, f);
        blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 1 } }, (m) => prog.update({ stage: "packing", done: m.percent, total: 100 }));
      }
      setPhase("uploading");
      prog.update({ stage: "uploading", done: 0, total: blob.size });
      const dataPath = await uploadBlob(blob, "zip", (done, total) => prog.update({ stage: "uploading", done, total }));
      setPhase("previewing");
      prog.update({ stage: "starting" });
      const res = await fetch("/api/radtx/google/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dataPath, dataName: data.kind === "zip" ? data.file.name : data.name }) });
      setPreview(await readRunStream<Preview>(res, prog.update));
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong"); } finally { setPhase("idle"); prog.stop(); }
  }

  async function apply() {
    if (!preview) return;
    setError(""); setPhase("writing");
    try {
      const res = await fetch("/api/radtx/google/apply", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ previewId: preview.previewId }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Writing failed");
      setDone(json); setPreview(null);
      fetch("/api/radtx/google/status").then((r) => r.json()).then(onStatus).catch(() => undefined);
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong"); } finally { setPhase("idle"); }
  }

  async function undo(runId: string) {
    if (!window.confirm("Put back the cells the last run changed in the Google Sheet?")) return;
    setError(""); setPhase("undoing");
    try {
      const res = await fetch("/api/radtx/google/undo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ runId }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Undo failed");
      setUndone(true); setDone(null);
      fetch("/api/radtx/google/status").then((r) => r.json()).then(onStatus).catch(() => undefined);
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong"); } finally { setPhase("idle"); }
  }

  const dataLabel = data ? (data.kind === "zip" ? data.file.name : `${data.name} (${data.files.length} Excel files)`) : "";
  const total = (c: Record<string, number>) => Object.values(c).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6">
      <section className="card p-5">
        <h2 className="text-base font-semibold">1. Section folders</h2>
        <p className="mt-1 text-sm text-muted">The master is read live from the Google Sheet, and the result is written back to it. A backup of the tabs is made first.</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button className="btn-quiet" disabled={busy} onClick={() => zipInput.current?.click()}>Choose a ZIP file</button>
          <button className="btn-quiet" disabled={busy} onClick={() => folderInput.current?.click()}>Choose a folder</button>
          <input ref={zipInput} type="file" accept=".zip" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { reset(); setData({ kind: "zip", file: f }); } e.target.value = ""; }} />
          {/* @ts-expect-error webkitdirectory is not in the React typings */}
          <input ref={folderInput} type="file" webkitdirectory="" multiple hidden onChange={(e) => { onFolder(e.target.files); e.target.value = ""; }} />
          {data && <span className="text-sm font-medium">{dataLabel}</span>}
        </div>
      </section>

      <section className="card flex flex-wrap items-center gap-4 p-5">
        <div>
          <h2 className="text-base font-semibold">2. Preview</h2>
          <p className="text-sm text-muted">{busy ? phaseText : "Nothing is written yet. You see what would change first."}</p>
        </div>
        <button className="btn-primary ml-auto" disabled={!data || busy} onClick={doPreview}>{phase === "idle" || phase === "writing" || phase === "undoing" ? "Preview changes" : phaseText}</button>
      </section>

      {prog.state && <RunProgress state={prog.state} />}

      {error && <p role="alert" className="rounded-md border border-stop/30 bg-stop-soft px-4 py-3 text-sm text-stop">{error}</p>}

      {preview && (
        <section className="card space-y-4 p-5" aria-live="polite">
          <h2 className="text-base font-semibold">3. Check and write</h2>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <Stat label="Locos checked" value={preview.stats.locosChecked} />
            <Stat label="Trials processed" value={preview.stats.trialsProcessed} />
            <Stat label="Bad locos" value={preview.stats.badLocos} />
            <Stat label="Cells that will change" value={total(preview.changedCells)} />
          </dl>
          <p className="text-sm text-muted">
            Sheet1: {preview.changedCells.Sheet1 ?? 0} cells · Sheet2: {preview.changedCells.Sheet2 ?? 0} cells · Sheet3 (rebuilt): {preview.changedCells.Sheet3 ?? 0} cells
          </p>
          {preview.makeSource === "cache" && <p className="rounded-md bg-caution-soft px-3 py-2 text-sm text-caution">The loco portal was unreachable. Makes come from the copy saved {new Date(preview.makesFetchedAt).toLocaleString("en-IN")}.</p>}
          {preview.warnings.map((w) => <p key={w} className="rounded-md bg-caution-soft px-3 py-2 text-sm text-caution">{w}</p>)}
          {preview.skipped.length > 0 && <p className="text-sm text-caution">{preview.skipped.length} file(s) skipped: {preview.skipped.slice(0, 3).map((f) => f.path).join(", ")}{preview.skipped.length > 3 ? "…" : ""}</p>}
          <div className="flex flex-wrap gap-3">
            <button className="btn-primary" disabled={busy} onClick={apply}>{phase === "writing" ? phaseText : "Write to the Google Sheet"}</button>
            <button className="btn-quiet" disabled={busy} onClick={() => setPreview(null)}>Cancel</button>
          </div>
        </section>
      )}

      {done && (
        <section className="card space-y-3 p-5" aria-live="polite">
          <h2 className="text-base font-semibold text-go">Written to the Google Sheet</h2>
          <p className="text-sm text-muted">{total(done.changedCells)} cells updated. Hidden backup tabs named “Backup {done.backup} …” were added (the newest two sets are kept).</p>
          <button className="btn-danger" disabled={busy} onClick={() => undo(done.runId)}>{phase === "undoing" ? phaseText : "Undo this run"}</button>
        </section>
      )}
      {undone && <p role="status" className="rounded-md bg-go-soft px-4 py-3 text-sm text-go">The last run was undone. The Google Sheet is back to how it was.</p>}

      {!done && !undone && status.lastRun?.undoable && (
        <p className="text-sm text-muted">
          Last Google run: {new Date(status.lastRun.at).toLocaleString("en-IN")}.{" "}
          <button className="font-medium text-stop hover:underline" disabled={busy} onClick={() => undo(status.lastRun!.id)}>Undo it</button>
        </p>
      )}
      {status.serviceEmail && <p className="text-xs text-muted">The sheet must be shared with {status.serviceEmail} as an Editor.</p>}
    </div>
  );
}
