"use client";
import { useCallback, useEffect, useState } from "react";
import { STAGES, STEPS, percentFor, type ProgressEvent } from "@/lib/progress-stages";

export interface RunProgressState { stage: string; done?: number; total?: number; percent: number; startedAt: number }

/** Keeps the progress of one run. The bar only ever moves forward, and creeps slowly during steps that have no counts. */
export function useRunProgress() {
  const [state, setState] = useState<RunProgressState | null>(null);
  const start = useCallback(() => setState({ stage: "packing", percent: 0, startedAt: Date.now() }), []);
  const update = useCallback(
    (p: ProgressEvent) => setState((s) => (s ? { ...s, stage: p.stage, done: p.done, total: p.total, percent: Math.max(s.percent, percentFor(p)) } : s)),
    [],
  );
  const stop = useCallback(() => setState(null), []);
  const running = state !== null;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setState((s) => {
        if (!s || s.total) return s;
        const st = STAGES[s.stage];
        if (!st) return s;
        const cap = st.to - 0.4;
        return s.percent < cap ? { ...s, percent: Math.min(cap, s.percent + (st.to - st.from) * 0.03) } : s;
      });
    }, 600);
    return () => clearInterval(t);
  }, [running]);
  return { state, start, update, stop };
}

const mb = (n: number) => `${(n / 1048576).toFixed(n >= 10485760 ? 0 : 1)} MB`;

function detailOf(s: RunProgressState): string {
  const meta = STAGES[s.stage];
  if (!meta || !s.total || s.done === undefined) return "";
  if (meta.unit === "bytes") return `${mb(s.done)} of ${mb(s.total)}`;
  if (meta.unit === "percent") return `${Math.round(s.done)}%`;
  return `${s.done} of ${s.total} files`;
}

/** A progress bar for a long run: the current step, real counts, the elapsed time and five step dots. */
export function RunProgress({ state }: { state: RunProgressState }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const pct = Math.min(100, Math.round(state.percent));
  const label = STAGES[state.stage]?.label ?? "Working";
  const active = STEPS.findIndex((s) => s.stages.includes(state.stage));
  const secs = Math.max(0, Math.floor((now - state.startedAt) / 1000));
  const elapsed = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  const detail = detailOf(state);

  return (
    <section className="card progress" role="status" aria-live="polite">
      <div className="progress-head">
        <span className="progress-stage">{label}…</span>
        <span className="num progress-pct">{pct}%</span>
      </div>
      <div className="progress-track" role="progressbar" aria-label="Run progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <div className="progress-fill" style={{ width: `${Math.max(2, state.percent)}%` }} />
      </div>
      <div className="progress-meta">
        <span>{detail || "Working…"}</span>
        <span>Elapsed {elapsed}</span>
      </div>
      <ol className="progress-steps" aria-hidden="true">
        {STEPS.map((s, i) => (
          <li key={s.label} className={i < active ? "done" : i === active ? "now" : ""}>
            <i />{s.label}
          </li>
        ))}
      </ol>
    </section>
  );
}
