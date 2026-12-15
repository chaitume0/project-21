import Link from "next/link";

/** Shown instead of a tool to view-only accounts. */
export function ViewOnlyNotice() {
  return (
    <section className="card space-y-3 p-6" role="note">
      <h2 className="text-base font-semibold">This is a view-only account</h2>
      <p className="text-sm text-muted">You can look at the dashboard, the unique locos, loco search and results, but running tools and changing data is not available to this account. Ask an admin if you need more access.</p>
      <div className="flex flex-wrap gap-3">
        <Link href="/" className="btn-primary">Go to the dashboard</Link>
        <Link href="/search" className="btn-quiet">Search a loco</Link>
      </div>
    </section>
  );
}
