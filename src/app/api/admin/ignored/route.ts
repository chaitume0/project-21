import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { HttpError, requireAdmin } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/activity";
import { locoCompare, normalizeLocoId } from "@/lib/unique/normalize";

const MAX_PER_REQUEST = 500;

/** The ignore list. Only admins can read or change it here; the rule itself applies to everyone. */
export async function GET() {
  return handle(async () => {
    await requireAdmin();
    const { data, error } = await adminClient().from("ignored_locos").select("loco_id, reason, added_at").limit(5000);
    if (error) throw new HttpError(500, /ignored_locos/.test(error.message) ? "The ignore list table is missing. Run sql/05_ignored_locos.sql in the app's Supabase project." : error.message);
    const ignored = (data ?? []).sort((a, b) => locoCompare(a.loco_id, b.loco_id));
    return NextResponse.json({ ignored });
  });
}

/** Adds one or many loco ids (separated by commas, spaces or new lines). They are also removed from the unique list. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireAdmin();
    const b = (await req.json()) as { ids?: string; reason?: string };
    const tokens = String(b.ids ?? "").split(/[\s,;:]+/).filter(Boolean);
    const ids: string[] = [];
    const invalid: string[] = [];
    for (const t of tokens) {
      const id = normalizeLocoId(t);
      if (id) { if (!ids.includes(id)) ids.push(id); }
      else if (/\d/.test(t)) invalid.push(t); // words such as "loco" or "id" are simply skipped
    }
    if (ids.length === 0) throw new HttpError(400, "Enter at least one loco id, for example 12345.");
    if (ids.length > MAX_PER_REQUEST) throw new HttpError(400, `Add at most ${MAX_PER_REQUEST} loco ids at a time.`);
    const reason = (b.reason ?? "").trim().slice(0, 200) || null;
    const db = adminClient();

    const { data: existing } = await db.from("ignored_locos").select("loco_id").in("loco_id", ids);
    const already = new Set((existing ?? []).map((r) => r.loco_id as string));
    const { error } = await db.from("ignored_locos").upsert(ids.map((loco_id) => ({ loco_id, reason, added_by: me.id })), { onConflict: "loco_id" });
    if (error) throw new HttpError(400, error.message);

    // an ignored loco must not stay in the unique list
    const { count } = await db.from("unique_locos").delete({ count: "exact" }).in("loco_id", ids);
    await logActivity(me, "ignored.add", ids.slice(0, 20).join(", ") + (ids.length > 20 ? ` and ${ids.length - 20} more` : ""), { count: ids.length, reason, removedFromUniqueList: count ?? 0 });
    return NextResponse.json({ added: ids.length - already.size, alreadyIgnored: already.size, removedFromUniqueList: count ?? 0, invalid });
  });
}

export async function DELETE(req: Request) {
  return handle(async () => {
    const me = await requireAdmin();
    const loco = normalizeLocoId(new URL(req.url).searchParams.get("loco"));
    if (!loco) throw new HttpError(400, "Missing loco id");
    const { error } = await adminClient().from("ignored_locos").delete().eq("loco_id", loco);
    if (error) throw new HttpError(400, error.message);
    await logActivity(me, "ignored.remove", loco);
    return NextResponse.json({ ok: true });
  });
}
