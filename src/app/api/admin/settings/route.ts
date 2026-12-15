import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { HttpError, requireAdmin, requireMe } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/activity";

export async function GET() {
  return handle(async () => {
    await requireMe();
    const { data } = await adminClient().from("settings").select("key, value");
    return NextResponse.json({ settings: Object.fromEntries((data ?? []).map((s) => [s.key, s.value])) });
  });
}

export async function PUT(req: Request) {
  return handle(async () => {
    const me = await requireAdmin();
    const b = (await req.json()) as {
      primary_make?: string;
      radtx?: { min_percentage: number; min_stations: number; bad_stations: number };
      folder_aliases?: Record<string, string>;
    };
    const db = adminClient();
    if (b.primary_make !== undefined) {
      const make = b.primary_make.trim().toUpperCase();
      if (!make) throw new HttpError(400, "Company name cannot be empty");
      await db.from("settings").upsert({ key: "primary_make", value: make });
    }
    if (b.radtx) {
      const { min_percentage: p, min_stations: m, bad_stations: x } = b.radtx;
      if (![p, m, x].every((n) => Number.isFinite(n) && n >= 0) || p > 100) throw new HttpError(400, "Rules must be numbers; the percentage must be between 0 and 100");
      await db.from("settings").upsert({ key: "radtx", value: { min_percentage: p, min_stations: m, bad_stations: x } });
    }
    if (b.folder_aliases) {
      const clean = Object.fromEntries(Object.entries(b.folder_aliases).map(([k, v]) => [k.trim(), String(v).trim()]).filter(([k, v]) => k && v));
      await db.from("settings").upsert({ key: "radtx_folder_aliases", value: clean });
    }
    await logActivity(me, "settings.update", Object.keys(b).join(", "), { primary_make: b.primary_make, radtx: b.radtx });
    return NextResponse.json({ ok: true });
  });
}
