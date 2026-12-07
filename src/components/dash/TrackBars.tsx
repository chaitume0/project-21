import { fmt } from "@/lib/format";
import type { FirmStat } from "@/lib/dashboard";

const PALETTE = ["#6db3ff", "#3ddc97", "#b79cff", "#ff9ac1", "#5ee0e0", "#c8d96a"];

/** One rail-track per firm: the lit stretch is that firm's share of all unique locos. */
export function TrackBars({ firms, total }: { firms: FirmStat[]; total: number }) {
  let next = 0;
  return (
    <ul className="tracks">
      {firms.map((f) => {
        const share = total ? (f.count / total) * 100 : 0;
        const color = f.primary ? "#ffb84d" : f.missing ? "#8fa3b8" : PALETTE[next++ % PALETTE.length];
        return (
          <li key={f.name} className="trk">
            <span className="trk-name">
              {f.name}
              {f.primary && <span className="trk-tag">primary</span>}
            </span>
            <span className="trk-rail" aria-hidden="true">
              <span className={`trk-fill${f.missing ? " missing" : ""}`} style={{ width: `${Math.max(share, f.count ? 1.5 : 0)}%`, "--c": color } as React.CSSProperties} />
            </span>
            <span className="trk-n">
              <span className="num">{fmt.format(f.count)}</span>
              <small>{share.toFixed(1)}%</small>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
