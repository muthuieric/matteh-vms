import { NextResponse } from "next/server";
import { apiErrorResponse, requireRequestAuth } from "@/lib/api-auth";
import { listGateVisitors } from "@/lib/visitors/list";
import { closeStaleVisits } from "@/lib/visitors/service";

/** Today's visitors for the signed-in guard's gate, or for the whole company. */
export async function GET(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["guard", "company_admin"],
      requireCompany: true,
    });
    const companyId = ctx.companyId!;

    await closeStaleVisits(supabaseAdmin, companyId);
    const [visitors, gate] = await Promise.all([
      listGateVisitors(supabaseAdmin, companyId, ctx.gateId),
      ctx.gateId
        ? supabaseAdmin.from("gates").select("id, name").eq("id", ctx.gateId).maybeSingle()
        : null,
    ]);
    if (gate?.error) throw gate.error;

    return NextResponse.json({ visitors, gate: gate?.data ?? null });
  } catch (error) {
    return apiErrorResponse(error, "Today's visitors could not be loaded.");
  }
}
