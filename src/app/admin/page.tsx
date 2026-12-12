import { redirect } from "next/navigation";
import { pageMe } from "@/lib/auth";
import { AdminPanels } from "@/components/AdminPanels";
import { RefreshMakes } from "@/components/RefreshMakes";
import { IgnoredLocosPanel } from "@/components/IgnoredLocosPanel";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const me = await pageMe();
  if (me.role !== "admin") redirect("/");
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Admin</h1>
      <RefreshMakes />
      <IgnoredLocosPanel />
      <AdminPanels meId={me.id} />
    </div>
  );
}
