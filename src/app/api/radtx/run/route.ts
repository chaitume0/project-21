import { handle } from "@/lib/api";
import { HttpError, requireRunner } from "@/lib/auth";
import { getSetting, loadMakes } from "@/lib/makes";
import { streamRun } from "@/lib/progress";
import { runRadtx } from "@/lib/radtx";
import { loadRadtxConfig } from "@/lib/radtxConfig";
import { adminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Runs RadTx on an uploaded master and streams its progress to the screen, then the result. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireRunner();
    const b = (await req.json()) as { masterPath?: string; dataPath?: string; masterName?: string };
    for (const p of [b.masterPath, b.dataPath]) if (!p || !p.startsWith(`${me.id}/`)) throw new HttpError(400, "Invalid upload reference");
    const db = adminClient();

    return streamRun(async (emit) => {
      emit({ stage: "downloading" });
      const get = async (path: string) => {
        const { data, error } = await db.storage.from("uploads").download(path);
        if (error || !data) throw new HttpError(400, "An uploaded file could not be found. Please upload again.");
        return new Uint8Array(await data.arrayBuffer());
      };
      const [master, data] = await Promise.all([get(b.masterPath!), get(b.dataPath!)]);
      emit({ stage: "starting" });
      const [cfg, makes, primaryMake] = await Promise.all([loadRadtxConfig(), loadMakes(), getSetting<string>("primary_make", "MEDHA")]);

      const runId = crypto.randomUUID();
      try {
        const result = await runRadtx(master, data, { ...cfg, makeOf: makes.makeOf, primaryMake, onProgress: emit });
        emit({ stage: "saving" });
        const outPath = `${me.id}/${runId}.xlsx`;
        const up = await db.storage.from("outputs").upload(outPath, result.workbook, {
          contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        });
        if (up.error) throw new Error(up.error.message);
        await db.from("runs").insert({
          id: runId, tool: "radtx", created_by: me.id, status: "done", input_name: b.masterName ?? "RadTx_master.xlsx",
          output_path: outPath, make_source: makes.source, stats: result.stats, skipped: result.skipped, warnings: result.warnings,
        });
        return { id: runId, primaryMake, makeSource: makes.source, makesFetchedAt: makes.fetchedAt, stats: result.stats, skipped: result.skipped, warnings: result.warnings };
      } catch (e) {
        const message = e instanceof Error ? e.message : "Processing failed";
        await db.from("runs").insert({ id: runId, tool: "radtx", created_by: me.id, status: "failed", input_name: b.masterName ?? null, error: message, make_source: makes.source });
        throw new HttpError(422, message);
      } finally {
        await db.storage.from("uploads").remove([b.masterPath!, b.dataPath!]);
      }
    });
  });
}
