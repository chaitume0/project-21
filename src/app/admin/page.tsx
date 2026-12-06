import { redirect } from "next/navigation";
import { getMe } from "@/lib/auth";
import { AdminPanels } from "@/components/AdminPanels";
import { RefreshMakes } from "@/components/RefreshMakes";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const me = await getMe();
  if (!me) redirect("/login?reason=noaccess");
  if (me.role !== "admin") redirect("/");
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Admin</h1>
      <RefreshMakes />
      <AdminPanels meId={me.id} />
    </div>
  );
}
