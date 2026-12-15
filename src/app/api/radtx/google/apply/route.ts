import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { HttpError, requireRunner } from "@/lib/auth";
import { buildRequests, conflicts, countChanges, TABS, type MasterDiff } from "@/lib/google/diff";
import { withLock } from "@/lib/google/lock";
import { backupTabs, batchUpdate, ensureTabs, exportMaster, listTabs } from "@/lib/google/sheets";
import { adminClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/activity";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Writes a previewed result into the Google Sheet: lock, check nothing changed, back up, write, save undo data. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireRunner();
    const { previewId } = (await req.json()) as { previewId?: string };
    if (!previewId || !/^[0-9a-f-]{36}$/.test(previewId)) throw new HttpError(400, "Invalid preview");
    const db = adminClient();
    const { data: blob, error } = await db.storage.from("outputs").download(`pending/${previewId}.json`);
    if (error || !blob) throw new HttpError(404, "This preview has expired. Run the preview again.");
    const pending = JSON.parse(await blob.text()) as { sheetId: string; by: string; dataName: string | null; primaryMake: string; makeSource: string; stats: unknown; skipped: unknown; warnings: unknown; diff: MasterDiff };
    if (pending.by !== me.id) throw new HttpError(403, "This preview belongs to another user.");

    const result = await withLock(me.username, async () => {
      // 1. The sheet must still look like it did at preview time.
      const current = await exportMaster(pending.sheetId);
      const n = await conflicts(current, pending.diff, "before");
      if (n > 0) throw new HttpError(409, `The Google Sheet was edited after the preview (${n} cells differ). Nothing was written. Run the preview again.`);
      // 2. Hidden backup tabs, then write.
      const existing = Object.fromEntries((await listTabs(pending.sheetId)).map((t) => [t.title, t.sheetId]));
      const stamp = await backupTabs(pending.sheetId, existing, TABS);
      const ids = await ensureTabs(pending.sheetId, TABS);
      await batchUpdate(pending.sheetId, buildRequests(pending.diff, ids, "forward"));
      return stamp;
    });

    const runId = crypto.randomUUID();
    const undoPath = `undo/${runId}.json`;
    await db.storage.from("outputs").upload(undoPath, JSON.stringify({ sheetId: pending.sheetId, diff: pending.diff }), { contentType: "application/json", upsert: true });
    await db.from("runs").insert({
      id: runId, tool: "radtx", created_by: me.id, status: "done", input_name: pending.dataName ?? "Google Sheet master",
      make_source: pending.makeSource, skipped: pending.skipped, warnings: pending.warnings,
      stats: { ...(pending.stats as object), google: true, undoPath, backup: result, changedCells: countChanges(pending.diff) },
    });
    await db.storage.from("outputs").remove([`pending/${previewId}.json`]);
    await logActivity(me, "master.apply", pending.dataName ?? null, { changedCells: countChanges(pending.diff) });
    return NextResponse.json({ runId, backup: result, changedCells: countChanges(pending.diff) });
  });
}
