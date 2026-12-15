import * as XLSX from "xlsx";
import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { HttpError, requireAdmin } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { uniqueIds } from "@/lib/unique/normalize";
import { addLocos, splitNew } from "@/lib/unique/service";
import { logActivity } from "@/lib/activity";

export const runtime = "nodejs";
export const maxDuration = 60;

/** One-time import of an existing list: reads the Loco IDs in the first column of the first sheet. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireAdmin();
    const { path } = (await req.json()) as { path?: string };
    if (!path || !path.startsWith(`${me.id}/`)) throw new HttpError(400, "Invalid upload reference");
    const db = adminClient();
    try {
      const { data, error } = await db.storage.from("uploads").download(path);
      if (error || !data) throw new HttpError(400, "The uploaded file could not be found. Please upload again.");
      let rows: unknown[][];
      try {
        const wb = XLSX.read(new Uint8Array(await data.arrayBuffer()), { type: "array" });
        rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null });
      } catch {
        throw new HttpError(400, "That file could not be read. Use an Excel (.xlsx), .xls, .ods or .csv file.");
      }
      const values = rows.map((r) => r[0]);
      const ids = uniqueIds(values);
      if (ids.length === 0) throw new HttpError(400, "No loco ids found in the first column of the first sheet.");
      const { fresh, known } = await splitNew(ids);
      await addLocos(fresh, "import", me.id);
      await logActivity(me, "unique.import", null, { added: fresh.length, alreadyInList: known.length });
      return NextResponse.json({ read: values.filter((v) => v !== null && v !== "").length, valid: ids.length, added: fresh.length, known: known.length });
    } finally {
      await db.storage.from("uploads").remove([path]);
    }
  });
}
