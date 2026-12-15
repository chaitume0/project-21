import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { HttpError, requireAdmin } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";

/** The latest entries of the activity log. Admin only. */
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin();
    const limit = Math.min(300, Math.max(10, Number(new URL(req.url).searchParams.get("limit") ?? 100)));
    const { data, error } = await adminClient().from("activity_log").select("id, at, actor_name, action, target, detail").order("at", { ascending: false }).limit(limit);
    if (error) throw new HttpError(500, /activity_log/.test(error.message) ? "The activity log table is missing. Run sql/06_viewer_and_activity.sql in the app's Supabase project." : error.message);
    return NextResponse.json({ entries: data ?? [] });
  });
}
