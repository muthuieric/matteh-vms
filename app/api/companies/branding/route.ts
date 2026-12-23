import { NextResponse } from "next/server";
import { apiErrorResponse, assertCompanyAccess, requireRequestAuth } from "@/lib/api-auth";
import { logAudit } from "@/lib/audit-log";
import { readImage, storeCompanyLogo } from "@/lib/storage";
import { isUuid } from "@/lib/validation";

/** Replaces the company logo with the uploaded file, or removes it when there is none. */
export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
    });

    const form = await request.formData();
    const companyId = form.get("companyId");
    if (!isUuid(companyId)) {
      return NextResponse.json({ error: "Invalid company ID" }, { status: 400 });
    }
    assertCompanyAccess(ctx, companyId);

    const file = form.get("file");
    const logoUrl = file ? await storeCompanyLogo(companyId, await readImage(file)) : null;
    const { error } = await supabaseAdmin
      .from("companies")
      .update({ logo_url: logoUrl })
      .eq("id", companyId);
    if (error) throw error;

    await logAudit(supabaseAdmin, {
      company_id: companyId,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: logoUrl ? "COMPANY_LOGO_UPDATED" : "COMPANY_LOGO_REMOVED",
      resource_type: "company",
      resource_id: companyId,
    });
    return NextResponse.json({ success: true, logo_url: logoUrl });
  } catch (error) {
    return apiErrorResponse(error, "Failed to update branding");
  }
}
