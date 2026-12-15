import Link from "next/link";
import { dateTime, fmt, timeAgo } from "@/lib/format";
import type { DashboardData } from "@/lib/dashboard";
import { Ring } from "./Ring";
import { RunBars } from "./RunBars";
import { StackedBars } from "./StackedBars";
import { TrackBars } from "./TrackBars";

export function PortalPill({ makes }: { makes: DashboardData["makes"] }) {
  if (makes.state === "fresh")
    return <span className="pill"><span className="dot" />Portal data · {fmt.format(makes.count ?? 0)} makes · {timeAgo(makes.at!)}</span>;
  if (makes.state === "saved")
    return <span className="pill"><span className="dot dot-caution" />Portal unreachable · using the copy from {dateTime(makes.at!)}</span>;
  return <span className="pill" title={makes.reason}><span className="dot dot-stop" />Portal data unavailable</span>;
}

export function DashboardView({ data }: { data: DashboardData }) {
  const { total, firms, primaryName, primaryCount, makes } = data;
  const missing = firms.find((f) => f.missing)?.count ?? 0;
  const share = total ? (primaryCount / total) * 100 : 0;
  const runsLabel = data.scope === "mine" ? "Your runs in the last 14 days" : "Runs in the last 14 days";

  return (
    <div className="dash">
      {data.alerts.length > 0 && (
        <section className="card panel span-12" aria-labelledby="alerts-title">
          <h2 id="alerts-title" className="panel-title" style={{ marginBottom: "0.6rem" }}>Needs attention</h2>
          <ul className="alerts">
            {data.alerts.map((a) => (
              <li key={a.text} className={`alert alert-${a.level}`}>
                <i aria-hidden="true" />
                <span>{a.text}</span>
                {a.href && <Link href={a.href} className="link-quiet">Open</Link>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card panel span-8" aria-labelledby="board-title">
        <div className="board-top">
          <div>
            <h2 id="board-title" className="panel-title">Unique locos by firm</h2>
            <p className="board-label">Every loco that has run, counted once</p>
          </div>
          <div style={{ textAlign: "right" }}>
            <div className="num board-total">{fmt.format(total)}</div>
            <p className="board-label">locos in the list</p>
          </div>
        </div>
        {firms.length > 0 ? (
          <TrackBars firms={firms} total={total} />
        ) : (
          <p className="empty">{total === 0 ? "No locos yet. Import your list on the Unique Locos page." : "Firms can’t be shown until the loco portal is reachable. An admin can retry on the Unique Locos page."}</p>
        )}
      </section>

      <section className="card panel span-4" aria-labelledby="ring-title">
        <div className="panel-head"><h2 id="ring-title" className="panel-title">{primaryName} share</h2></div>
        <Ring value={share} label={`of ${fmt.format(total)} locos`} />
        <p className="ring-note">{makes.state === "none" ? "Waiting for portal data" : `${fmt.format(primaryCount)} ${primaryName} locos`}</p>
      </section>

      <div className="card kpi span-4">
        <div className="kpi-label">Added in the last 7 days</div>
        <div className="num kpi-value">{fmt.format(data.addedWeek)}</div>
        <div className="kpi-hint">{data.addedWeek ? "New locos in the list" : "No new locos this week"}</div>
      </div>
      <div className="card kpi span-4">
        <div className="kpi-label">{runsLabel}</div>
        <div className="num kpi-value">{fmt.format(data.runs14)}</div>
        <div className={`kpi-hint${data.failed14 ? " warn" : ""}`}>{data.failed14 ? `${data.failed14} failed` : "None failed"}</div>
      </div>
      <div className="card kpi span-4">
        <div className="kpi-label">Not matched to a firm</div>
        <div className="num kpi-value">{makes.state === "none" ? "–" : fmt.format(missing)}</div>
        <div className={`kpi-hint${missing ? " warn" : ""}`}>{makes.state === "none" ? "Portal data unavailable" : missing ? "Not in the portal’s make list" : "Every loco has a firm"}</div>
      </div>

      <section className="card panel span-7" aria-labelledby="runs-title">
        <div className="panel-head">
          <h2 id="runs-title" className="panel-title">Runs per day</h2>
          <span className="panel-sub"><span className="only-wide">Last 14 days</span><span className="only-narrow">Last 7 days</span></span>
        </div>
        <RunBars days={data.days} />
      </section>

      <section className="card panel span-6" aria-labelledby="trend1-title">
        <div className="panel-head"><h2 id="trend1-title" className="panel-title">Runs per month</h2><span className="panel-sub">Last 6 months</span></div>
        <StackedBars
          ariaLabel="Runs per month over the last 6 months"
          series={[{ label: "Daily Loco Trails", color: "#6db3ff" }, { label: "RadTx NMS", color: "#3ddc97" }, { label: "Failed", color: "#ff8a7c" }]}
          columns={data.months.map((m) => ({ label: m.label, values: [m.ltt, m.radtx, m.failed] }))}
        />
      </section>
      <section className="card panel span-6" aria-labelledby="trend2-title">
        <div className="panel-head"><h2 id="trend2-title" className="panel-title">New unique locos per month</h2><span className="panel-sub">Last 6 months</span></div>
        <StackedBars
          ariaLabel="New unique locos added per month over the last 6 months"
          series={[{ label: "Locos added", color: "#ffb84d" }]}
          columns={data.months.map((m) => ({ label: m.label, values: [m.added] }))}
        />
      </section>

      <section className="card panel span-5" aria-labelledby="recent-title">
        <div className="panel-head">
          <h2 id="recent-title" className="panel-title">Recent runs</h2>
          <Link href="/history" className="link-quiet">All history</Link>
        </div>
        {data.recent.length > 0 ? (
          <ul className="runs">
            {data.recent.map((r) => (
              <li key={r.id} className="run-row">
                <div style={{ minWidth: 0 }}>
                  <div className="run-name">{r.name}</div>
                  <div className="run-meta">
                    <span className={`badge ${r.tool === "ltt" ? "badge-ltt" : "badge-radtx"}`}>{r.tool === "ltt" ? "Daily Loco Trails" : "RadTx"}</span>{" "}
                    {timeAgo(r.at)}
                  </div>
                </div>
                {r.status === "done" ? <a className="link-quiet" href={`/api/runs/${r.id}/download`}>Download</a> : <span className="badge badge-failed">Failed</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">No runs yet. Open a tool below to start one.</p>
        )}
      </section>
    </div>
  );
}
