import { NextResponse } from "next/server";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getCurrentBillingSummary } from "@/lib/billing/server";
import { isUuid } from "@/lib/validation";

export async function GET(req: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(req, {
      roles: ["company_admin", "super_admin"],
    });

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId");

    if (!companyId || !isUuid(companyId)) {
      return NextResponse.json({ error: "Invalid company ID" }, { status: 400 });
    }

    assertCompanyAccess(ctx, companyId);

    const summary = await getCurrentBillingSummary(companyId, supabaseAdmin);
    return NextResponse.json(summary);
  } catch (error) {
    return apiErrorResponse(error, "Billing summary could not be loaded.");
  }
}
