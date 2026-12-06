import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { requireMe } from "@/lib/auth";
import { googleConfigured, serviceEmail } from "@/lib/google/sheets";
import { adminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => {
    await requireMe();
    if (!googleConfigured()) return NextResponse.json({ configured: false });
    const { data } = await adminClient()
      .from("runs").select("id, created_at, stats").eq("tool", "radtx").eq("status", "done")
      .not("stats->>google", "is", null).order("created_at", { ascending: false }).limit(1);
    const last = data?.[0];
    const undoable = !!last && !last.stats?.undone && !!last.stats?.undoPath;
    return NextResponse.json({ configured: true, serviceEmail: serviceEmail(), lastRun: last ? { id: last.id, at: last.created_at, undoable } : null });
  });
}
