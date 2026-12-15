export interface Series { label: string; color: string }
export interface Column { label: string; values: number[] }

const W = 360, H = 190, PL = 30, PR = 4, PT = 10, PB = 26;

/** Stacked columns for a handful of periods (for example months). Pure SVG with a tooltip per column. */
export function StackedBars({ columns, series, ariaLabel }: { columns: Column[]; series: Series[]; ariaLabel: string }) {
  const totals = columns.map((c) => c.values.reduce((a, b) => a + b, 0));
  const step = Math.max(1, Math.ceil(Math.max(...totals, 0) / 4));
  const top = step * 4;
  const plotW = W - PL - PR, plotH = H - PT - PB;
  const slot = plotW / columns.length, bw = Math.min(34, slot * 0.6);
  const y = (v: number) => PT + plotH - (v / top) * plotH;
  return (
    <div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line className={i === 0 ? "base" : "grid"} x1={PL} x2={W - PR} y1={y(i * step)} y2={y(i * step)} />
            <text x={PL - 8} y={y(i * step) + 4} textAnchor="end">{i * step}</text>
          </g>
        ))}
        {columns.map((c, i) => {
          const x = PL + i * slot + (slot - bw) / 2;
          let base = 0;
          return (
            <g key={c.label}>
              <title>{`${c.label}: ${series.map((s, k) => `${c.values[k]} ${s.label}`).join(", ")}`}</title>
              <rect x={PL + i * slot} y={PT} width={slot} height={plotH} fill="transparent" />
              {c.values.map((v, k) => {
                if (!v) return null;
                const el = <rect key={k} x={x} width={bw} y={y(base + v)} height={y(base) - y(base + v) - 1} rx={3} fill={series[k].color} />;
                base += v;
                return el;
              })}
              <text className={i === columns.length - 1 ? "today" : undefined} x={x + bw / 2} y={H - 8} textAnchor="middle">{c.label}</text>
            </g>
          );
        })}
      </svg>
      <div className="legend">{series.map((s) => <span key={s.label}><i style={{ background: s.color }} />{s.label}</span>)}</div>
    </div>
  );
}
