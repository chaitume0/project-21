import type { DayStat } from "@/lib/dashboard";

const COLORS = { ltt: "#6db3ff", radtx: "#3ddc97", failed: "#ff8a7c" };

function Chart({ days, w, h, every, className }: { days: DayStat[]; w: number; h: number; every: number; className: string }) {
  const PL = 30, PR = 4, PT = 10, PB = 28;
  const totals = days.map((d) => d.ltt + d.radtx + d.failed);
  const step = Math.max(1, Math.ceil(Math.max(...totals, 0) / 4));
  const top = step * 4;
  const plotW = w - PL - PR, plotH = h - PT - PB;
  const slot = plotW / days.length, bw = Math.min(26, slot * 0.58);
  const y = (v: number) => PT + plotH - (v / top) * plotH;
  const sum = totals.reduce((a, b) => a + b, 0);

  return (
    <svg className={`chart ${className}`} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Runs per day over the last ${days.length} days, ${sum} in total`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <line className={i === 0 ? "base" : "grid"} x1={PL} x2={w - PR} y1={y(i * step)} y2={y(i * step)} />
          <text x={PL - 8} y={y(i * step) + 4} textAnchor="end">{i * step}</text>
        </g>
      ))}
      {days.map((d, i) => {
        const x = PL + i * slot + (slot - bw) / 2;
        let base = 0;
        const seg = (n: number, color: string) => {
          if (!n) return null;
          const el = <rect key={color} x={x} width={bw} y={y(base + n)} height={y(base) - y(base + n) - 1} rx={3} fill={color} />;
          base += n;
          return el;
        };
        const last = i === days.length - 1;
        return (
          <g key={d.key}>
            <title>{`${d.label}: ${d.ltt} Daily Loco Trails, ${d.radtx} RadTx, ${d.failed} failed`}</title>
            <rect x={PL + i * slot} y={PT} width={slot} height={plotH} fill="transparent" />
            {seg(d.ltt, COLORS.ltt)}{seg(d.radtx, COLORS.radtx)}{seg(d.failed, COLORS.failed)}
            {(days.length - 1 - i) % every === 0 && (
              <text className={last ? "today" : undefined} x={x + bw / 2} y={h - 8} textAnchor="middle">{last ? "Today" : d.label}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Stacked columns per day: Daily Loco Trails, RadTx and failed runs. Pure SVG with a native tooltip per day.
 *  Two versions are drawn and CSS shows one: 14 days on wide screens, the last 7 on phones, so the text stays readable. */
export function RunBars({ days }: { days: DayStat[] }) {
  return (
    <div>
      <Chart days={days} w={560} h={214} every={3} className="chart-wide" />
      <Chart days={days.slice(-7)} w={320} h={214} every={2} className="chart-narrow" />
      <div className="legend">
        <span><i style={{ background: COLORS.ltt }} />Daily Loco Trails</span>
        <span><i style={{ background: COLORS.radtx }} />RadTx NMS</span>
        <span><i style={{ background: COLORS.failed }} />Failed</span>
      </div>
    </div>
  );
}
