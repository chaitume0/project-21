import { RadtxRunner } from "@/components/RadtxRunner";

export default function Page() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">RadTx NMS</h1>
        <p className="text-sm text-muted">Adds the new trial dates to the master (red = bad, green = good) and lists the bad locos by company and section.</p>
      </div>
      <RadtxRunner />
    </div>
  );
}
