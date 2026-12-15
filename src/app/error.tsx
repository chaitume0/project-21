"use client";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className="card mx-auto mt-10 max-w-lg space-y-4 p-8 text-center" role="alert">
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="text-sm text-muted">The page could not be shown. You can try again, and if it keeps happening, tell an admin.</p>
      {error.digest && <p className="text-xs text-muted">Reference: {error.digest}</p>}
      <div className="flex justify-center gap-3">
        <button className="btn-primary" onClick={() => reset()}>Try again</button>
        <a className="btn-quiet" href="/">Go to the dashboard</a>
      </div>
    </section>
  );
}
