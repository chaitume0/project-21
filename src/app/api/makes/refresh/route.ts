import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { HttpError, requireAdmin } from "@/lib/auth";
import { refreshMakes } from "@/lib/makes";
import { logActivity } from "@/lib/activity";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Fetches the latest makes from the loco portal now and saves them. Admin only. */
export async function POST() {
  return handle(async () => {
    const me = await requireAdmin();
    try {
      const r = await refreshMakes();
      await logActivity(me, "makes.refresh", null, { count: r.count });
      return NextResponse.json(r);
    } catch (e) {
      throw new HttpError(502, `Could not read the loco portal: ${e instanceof Error ? e.message : "unknown error"}`);
    }
  });
}
