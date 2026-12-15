import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { requireRunner } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";

/** Gives the browser a one-time URL to upload the ZIP straight to storage (avoids Vercel's request size limit). */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requireRunner();
    const body = (await req.json().catch(() => ({}))) as { ext?: string };
    const ext = body.ext === "xlsx" ? "xlsx" : "zip";
    const path = `${me.id}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const { data, error } = await adminClient().storage.from("uploads").createSignedUploadUrl(path);
    if (error) throw new Error(error.message);
    return NextResponse.json({ path, token: data.token });
  });
}
