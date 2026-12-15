import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { HttpError, requireRunner } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { uniqueIds } from "@/lib/unique/normalize";
import { addLocos, splitNew } from "@/lib/unique/service";
import { logActivity } from "@/lib/activity";

/** Adds the locos of a finished Daily Loco Trails run to the unique list. dryRun only counts. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireRunner();
    const { runId, dryRun } = (await req.json()) as { runId?: string; dryRun?: boolean };
    const db = adminClient();
    const { data: run } = await db.from("runs").select("id, created_by, tool, status, stats").eq("id", runId ?? "").maybeSingle();
    if (!run || run.tool !== "ltt" || run.status !== "done") throw new HttpError(404, "Run not found");
    if (run.created_by !== me.id && me.role !== "admin") throw new HttpError(403, "Not your run");
    const ids = uniqueIds((run.stats?.locos ?? []) as string[]);
    if (ids.length === 0) throw new HttpError(400, "This run has no loco list saved (it was made before this feature). Run it again.");

    const { fresh, known } = await splitNew(ids);
    const alreadyAdded = !!run.stats?.uniqueAdded;
    if (dryRun) return NextResponse.json({ inRun: ids.length, newCount: fresh.length, knownCount: known.length, alreadyAdded });
    if (alreadyAdded) throw new HttpError(409, "The locos of this run were already added.");

    await addLocos(fresh, run.id, me.id);
    await db.from("runs").update({ stats: { ...run.stats, uniqueAdded: { at: new Date().toISOString(), by: me.id, added: fresh.length } } }).eq("id", run.id);
    await logActivity(me, "unique.add", run.id, { added: fresh.length, alreadyInList: known.length });
    return NextResponse.json({ added: fresh.length, known: known.length });
  });
}
