import Link from "next/link";
import { Suspense } from "react";
import { pageMe, type Me } from "@/lib/auth";
import { loadDashboard } from "@/lib/dashboard";
import { greeting, longDate } from "@/lib/format";
import { DashboardView } from "@/components/dash/DashboardView";
import { PrintButton } from "@/components/PrintButton";
import { DashboardSkeleton } from "@/components/dash/Skeleton";

export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

/** Loads the numbers. The rest of the page is already on screen while this runs. */
async function DashboardData({ me }: { me: Me }) {
  try {
    return <DashboardView data={await loadDashboard(me)} />;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown error";
    return <p role="alert" className="card panel text-sm text-stop">The dashboard could not load its numbers. {msg}</p>;
  }
}

export default async function Home() {
  const me = await pageMe();
  const now = new Date();
  return (
    <div className="space-y-6">
      <div className="dash-head">
        <div>
          <h1 className="dash-title">{greeting(now)}, {me.username}</h1>
          <p className="mt-1 text-sm text-muted">{longDate(now)}</p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <a className="btn-quiet" href="/api/dashboard/export">Download Excel</a>
          <PrintButton />
        </div>
      </div>

      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardData me={me} />
      </Suspense>

      <section aria-labelledby="start-title">
        <h2 id="start-title" className="mb-3 text-base font-semibold">Start a run</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Link href="/daily-loco-trails" className="card tile">
            <h3>Daily Loco Trails</h3>
            <p>Upload the day folders or one folder per section. Get trips per loco per date, with each loco’s make.</p>
            <span className="tile-go">Open the tool</span>
          </Link>
          <Link href="/radtx" className="card tile">
            <h3>RadTx NMS</h3>
            <p>Update the master sheet with colored trial dates and the MEDHA and other-firm summaries.</p>
            <span className="tile-go">Open the tool</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
