import Link from "next/link";

export default function NotFound() {
  return (
    <section className="card mx-auto mt-10 max-w-lg space-y-4 p-8 text-center">
      <p className="num text-6xl text-white">404</p>
      <h1 className="text-xl font-semibold">That page doesn’t exist</h1>
      <p className="text-sm text-muted">The address may be mistyped, or the page may have moved.</p>
      <div className="flex justify-center gap-3">
        <Link href="/" className="btn-primary">Go to the dashboard</Link>
        <Link href="/search" className="btn-quiet">Search a loco</Link>
      </div>
    </section>
  );
}
