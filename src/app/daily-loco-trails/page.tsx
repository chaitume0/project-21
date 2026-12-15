import type { Metadata } from "next";
import { LttRunner } from "@/components/LttRunner";
import { ViewOnlyNotice } from "@/components/ViewOnlyNotice";
import { pageMe } from "@/lib/auth";

export const metadata: Metadata = { title: "Daily Loco Trails" };

export default async function Page() {
  const me = await pageMe();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Daily Loco Trails</h1>
        <p className="text-sm text-muted">Trips per loco per date, with make, and a date-wise summary.</p>
      </div>
      {me.role === "viewer" ? <ViewOnlyNotice /> : <LttRunner />}
    </div>
  );
}
