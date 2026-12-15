import type { Metadata } from "next";
import { RadtxRunner } from "@/components/RadtxRunner";
import { ViewOnlyNotice } from "@/components/ViewOnlyNotice";
import { pageMe } from "@/lib/auth";

export const metadata: Metadata = { title: "RadTx NMS" };

export default async function Page() {
  const me = await pageMe();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">RadTx NMS</h1>
        <p className="text-sm text-muted">Adds the new trial dates to the master (red = bad, green = good) and lists the bad locos by company and section.</p>
      </div>
      {me.role === "viewer" ? <ViewOnlyNotice /> : <RadtxRunner />}
    </div>
  );
}
