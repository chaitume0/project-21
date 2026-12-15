"use client";

/** Opens the browser's print dialog, where "Save as PDF" gives a clean white copy of the page. */
export function PrintButton({ label = "Print or save as PDF" }: { label?: string }) {
  return <button type="button" className="btn-quiet no-print" onClick={() => window.print()}>{label}</button>;
}
