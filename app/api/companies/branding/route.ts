import { NextResponse } from "next/server";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isUuid } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
    });

    const { companyId, logoUrl } = await request.json().catch(() => ({}));

    if (!isUuid(companyId)) {
      return NextResponse.json({ error: "Invalid company ID" }, { status: 400 });
    }
    if (logoUrl !== null && typeof logoUrl !== "string") {
      return NextResponse.json({ error: "Invalid logo URL" }, { status: 400 });
    }

    assertCompanyAccess(ctx, companyId);

    const { error } = await supabaseAdmin
      .from("companies")
      .update({ logo_url: logoUrl || null })
      .eq("id", companyId);

    if (error) throw error;

    return NextResponse.json({ success: true, logo_url: logoUrl || null });
  } catch (error) {
    return apiErrorResponse(error, "Failed to update branding");
  }
}
