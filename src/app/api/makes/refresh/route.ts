import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { HttpError, requireAdmin } from "@/lib/auth";
import { refreshMakes } from "@/lib/makes";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Fetches the latest makes from the loco portal now and saves them. Admin only. */
export async function POST() {
  return handle(async () => {
    await requireAdmin();
    try {
      return NextResponse.json(await refreshMakes());
    } catch (e) {
      throw new HttpError(502, `Could not read the loco portal: ${e instanceof Error ? e.message : "unknown error"}`);
    }
  });
}
