/** Shown at once while the dashboard numbers load, so the page never looks blank. */
export function DashboardSkeleton() {
  return (
    <div className="dash" aria-busy="true" aria-label="Loading the dashboard">
      <div className="skel span-8" style={{ height: 300 }} />
      <div className="skel span-4" style={{ height: 300 }} />
      <div className="skel span-4" style={{ height: 112 }} />
      <div className="skel span-4" style={{ height: 112 }} />
      <div className="skel span-4" style={{ height: 112 }} />
      <div className="skel span-7" style={{ height: 300 }} />
      <div className="skel span-5" style={{ height: 300 }} />
    </div>
  );
}
