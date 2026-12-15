/** Shared by the server (which reports a stage name) and the browser (which turns it into a percentage). */
export interface ProgressEvent { stage: string; done?: number; total?: number }

export const STAGES: Record<string, { label: string; from: number; to: number; unit?: "files" | "bytes" | "percent" }> = {
  packing: { label: "Packing the folder", from: 0, to: 8, unit: "percent" },
  uploading: { label: "Uploading", from: 8, to: 32, unit: "bytes" },
  starting: { label: "Starting", from: 32, to: 34 },
  downloading: { label: "Fetching the upload", from: 34, to: 38 },
  master: { label: "Reading the master sheet", from: 38, to: 42 },
  unpacking: { label: "Unpacking the files", from: 42, to: 52, unit: "files" },
  reading: { label: "Reading the Excel files", from: 52, to: 80, unit: "files" },
  calculating: { label: "Calculating", from: 80, to: 88 },
  updating: { label: "Updating the master", from: 88, to: 94 },
  building: { label: "Building the Excel report", from: 88, to: 96 },
  comparing: { label: "Comparing with the sheet", from: 94, to: 98 },
  saving: { label: "Saving the result", from: 96, to: 99 },
};

/** The five steps shown as dots under the bar. */
export const STEPS = [
  { label: "Pack", stages: ["packing"] },
  { label: "Upload", stages: ["uploading", "starting", "downloading", "master"] },
  { label: "Read", stages: ["unpacking", "reading"] },
  { label: "Calculate", stages: ["calculating", "updating"] },
  { label: "Build", stages: ["building", "comparing", "saving"] },
];

export function percentFor(p: ProgressEvent): number {
  const s = STAGES[p.stage];
  if (!s) return 0;
  if (p.total && p.total > 0 && p.done !== undefined) return s.from + (s.to - s.from) * Math.min(1, p.done / p.total);
  return s.from;
}
