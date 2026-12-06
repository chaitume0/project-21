import { handle } from "@/lib/api";
import { requireMe } from "@/lib/auth";
import { getSetting, loadMakes } from "@/lib/makes";
import { buildUniqueWorkbook, NOT_FOUND } from "@/lib/unique/export";
import { allLocoIds } from "@/lib/unique/service";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Excel in the example layout: all locos, one block per firm, and the count tab. Firms come live from the portal. */
export async function GET() {
  return handle(async () => {
    await requireMe();
    const [ids, makes, primary] = await Promise.all([allLocoIds(), loadMakes(), getSetting<string>("primary_make", "MEDHA")]);
    const bytes = await buildUniqueWorkbook(ids, (l) => makes.makeOf(l) ?? NOT_FOUND, primary);
    const day = new Date().toISOString().slice(0, 10);
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Unique_locos_${day}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
