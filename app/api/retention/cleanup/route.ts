import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runRetentionCleanup } from "@/lib/retention-cleanup";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const maxDuration = 60;
const BUDGET_MS = 45_000;

function isScheduler(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(
    digest(request.headers.get("authorization") ?? ""),
    digest(`Bearer ${secret}`)
  );
}

/** Vercel Cron calls this with GET (vercel.json). Other schedulers may use POST. */
export async function GET(request: Request) {
  if (!isScheduler(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { counts, failed } = await runRetentionCleanup(getSupabaseAdmin(), BUDGET_MS);
  return NextResponse.json(
    { success: failed.length === 0, counts, failed },
    { status: failed.length ? 500 : 200, headers: { "Cache-Control": "no-store" } }
  );
}

export const POST = GET;
