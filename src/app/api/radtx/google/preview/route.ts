import { handle } from "@/lib/api";
import { HttpError, requireRunner } from "@/lib/auth";
import { countChanges, diffMasters } from "@/lib/google/diff";
import { exportMaster, masterSheetId } from "@/lib/google/sheets";
import { getSetting, loadMakes } from "@/lib/makes";
import { streamRun } from "@/lib/progress";
import { runRadtx } from "@/lib/radtx";
import { loadRadtxConfig } from "@/lib/radtxConfig";
import { adminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Reads the live master, runs RadTx on the uploaded data and shows what WOULD change. Nothing is written. Streams its progress. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireRunner();
    const b = (await req.json()) as { dataPath?: string; dataName?: string };
    if (!b.dataPath || !b.dataPath.startsWith(`${me.id}/`)) throw new HttpError(400, "Invalid upload reference");
    const db = adminClient();

    return streamRun(async (emit) => {
      emit({ stage: "downloading" });
      const { data: file, error } = await db.storage.from("uploads").download(b.dataPath!);
      if (error || !file) throw new HttpError(400, "The uploaded file could not be found. Please upload again.");
      const dataZip = new Uint8Array(await file.arrayBuffer());

      // tidy up previews that were never written (older than a day)
      const old = await db.storage.from("outputs").list("pending", { limit: 100 });
      const stale = (old.data ?? []).filter((f) => f.created_at && Date.now() - new Date(f.created_at).getTime() > 86_400_000).map((f) => `pending/${f.name}`);
      if (stale.length) await db.storage.from("outputs").remove(stale);

      emit({ stage: "master" });
      const sheetId = masterSheetId();
      const [master, cfg, makes, primaryMake] = await Promise.all([exportMaster(sheetId), loadRadtxConfig(), loadMakes(), getSetting<string>("primary_make", "MEDHA")]);
      try {
        const result = await runRadtx(master, dataZip, { ...cfg, makeOf: makes.makeOf, primaryMake, onProgress: emit });
        emit({ stage: "comparing" });
        const diff = await diffMasters(master, result.workbook);
        emit({ stage: "saving" });
        const previewId = crypto.randomUUID();
        const pending = { sheetId, by: me.id, dataName: b.dataName ?? null, primaryMake, makeSource: makes.source, stats: result.stats, skipped: result.skipped, warnings: result.warnings, diff };
        const up = await db.storage.from("outputs").upload(`pending/${previewId}.json`, JSON.stringify(pending), { contentType: "application/json", upsert: true });
        if (up.error) throw new Error(up.error.message);
        return { previewId, primaryMake, makeSource: makes.source, makesFetchedAt: makes.fetchedAt, stats: result.stats, skipped: result.skipped, warnings: result.warnings, changedCells: countChanges(diff) };
      } finally {
        await db.storage.from("uploads").remove([b.dataPath!]);
      }
    });
  });
}
