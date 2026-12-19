import { NextResponse } from "next/server";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { fetchGuardVisitors } from "@/lib/guard-dashboard";
import { isUuid } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["guard", "company_admin", "super_admin"],
      requireCompany: true,
    });

    const { searchParams } = new URL(request.url);
    const companyId = searchParams.get("companyId");
    const gateId = searchParams.get("gateId");
    const status = searchParams.get("status");
    const search = searchParams.get("search");

    if (!companyId || !isUuid(companyId)) {
      return NextResponse.json({ error: "companyId is required" }, { status: 400 });
    }

    assertCompanyAccess(ctx, companyId);

    const visitors = await fetchGuardVisitors(supabaseAdmin, {
      companyId,
      gateId,
      status,
      search,
    });

    return NextResponse.json({ success: true, visitors });
  } catch (error) {
    return apiErrorResponse(error, "Failed to fetch visitors");
  }
}
