import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { requireMe } from "@/lib/auth";
import { cacheInfo } from "@/lib/makes";

export async function GET() {
  return handle(async () => {
    await requireMe();
    return NextResponse.json(await cacheInfo());
  });
}
