import { NextResponse } from "next/server";
import { apiErrorResponse, requireRequestAuth } from "@/lib/api-auth";
import { VISITOR_COLUMNS, waitingToday, withGateNames, type VisitorRow } from "@/lib/visitors/list";

const RECENT = 25;

/** The company's latest visitors and totals, for the admin dashboard. */
export async function GET(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin"],
      requireCompany: true,
    });
    const visitors = (columns: string, options?: { count: "exact"; head: true }) =>
      supabaseAdmin.from("visitors").select(columns, options).eq("company_id", ctx.companyId!);

    const [recent, total, inside, waiting] = await Promise.all([
      visitors(VISITOR_COLUMNS).order("created_at", { ascending: false }).limit(RECENT),
      visitors("id", { count: "exact", head: true }),
      visitors("id", { count: "exact", head: true }).eq("status", "checked_in"),
      visitors("id", { count: "exact", head: true }).or(waitingToday()),
    ]);
    for (const { error } of [recent, total, inside, waiting]) if (error) throw error;

    return NextResponse.json({
      visitors: await withGateNames(
        supabaseAdmin,
        ctx.companyId!,
        recent.data as unknown as VisitorRow[]
      ),
      total: total.count ?? 0,
      inside: inside.count ?? 0,
      waiting: waiting.count ?? 0,
    });
  } catch (error) {
    return apiErrorResponse(error, "Visitors could not be loaded.");
  }
}
