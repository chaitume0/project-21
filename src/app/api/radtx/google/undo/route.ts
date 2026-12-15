import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { HttpError, requireRunner } from "@/lib/auth";
import { buildRequests, conflicts, type MasterDiff } from "@/lib/google/diff";
import { withLock } from "@/lib/google/lock";
import { batchUpdate, ensureTabs, exportMaster } from "@/lib/google/sheets";
import { adminClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/activity";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Puts back the cells the last Google run changed, if nobody has edited them since. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireRunner();
    const { runId } = (await req.json()) as { runId?: string };
    const db = adminClient();
    const { data: run } = await db.from("runs").select("id, stats").eq("id", runId ?? "").eq("tool", "radtx").maybeSingle();
    if (!run?.stats?.google || !run.stats.undoPath) throw new HttpError(404, "That run cannot be undone.");
    if (run.stats.undone) throw new HttpError(409, "That run was already undone.");
    const { data: latest } = await db.from("runs").select("id").eq("tool", "radtx").eq("status", "done").not("stats->>google", "is", null).order("created_at", { ascending: false }).limit(1);
    if (latest?.[0]?.id !== run.id) throw new HttpError(409, "Only the most recent Google run can be undone.");

    const { data: blob } = await db.storage.from("outputs").download(run.stats.undoPath);
    if (!blob) throw new HttpError(404, "The undo data is no longer available.");
    const { sheetId, diff } = JSON.parse(await blob.text()) as { sheetId: string; diff: MasterDiff };

    await withLock(me.username, async () => {
      const current = await exportMaster(sheetId);
      const n = await conflicts(current, diff, "after");
      if (n > 0) throw new HttpError(409, `${n} cells were edited after that run, so undo would overwrite someone's changes. Nothing was changed. Use the backup tabs (hidden, named "Backup …") to restore by hand.`);
      const ids = await ensureTabs(sheetId, Object.keys(diff.tabs));
      await batchUpdate(sheetId, buildRequests(diff, ids, "inverse"));
    });
    await db.from("runs").update({ stats: { ...run.stats, undone: true, undoneBy: me.id, undoneAt: new Date().toISOString() } }).eq("id", run.id);
    await logActivity(me, "master.undo", run.id);
    return NextResponse.json({ ok: true });
  });
}
