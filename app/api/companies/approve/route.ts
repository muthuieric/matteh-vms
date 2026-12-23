import { NextResponse } from "next/server";
import { ApiAuthError, requireRequestAuth, apiErrorResponse } from "@/lib/api-auth";
import { requireAudit } from "@/lib/audit-log";
import { isUuid } from "@/lib/validation";
import { sendWelcomeEmail } from "@/lib/email";

export async function POST(request: Request) {
  try {
    // Only a superadmin may approve/provision a company.
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["super_admin"],
    });

    const body = await request.json().catch(() => null);
    const companyId = typeof body?.companyId === "string" ? body.companyId : "";

    if (!isUuid(companyId)) {
      return NextResponse.json({ error: "Invalid company ID" }, { status: 400 });
    }

    // Tenant isolation: superadmin can approve any company; log the actor.
    const { data: company, error: fetchError } = await supabaseAdmin
      .from("companies")
      .select("name, contact_email, contact_name, subscription_ends_at")
      .eq("id", companyId)
      .is("deleted_at", null)
      .maybeSingle();

    if (fetchError) throw fetchError;
    if (!company) throw new ApiAuthError("Company not found.", 404);
    // Approval starts the one free trial. A company that has had any time does
    // not get another one.
    if (company.subscription_ends_at) {
      throw new ApiAuthError("This company was already approved.", 409);
    }

    const expiryDate = new Date();
    expiryDate.setMonth(expiryDate.getMonth() + 1);

    await requireAudit(supabaseAdmin, {
      company_id: companyId,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "COMPANY_APPROVED",
      resource_type: "company",
      resource_id: companyId,
    });

    const { error: updateError } = await supabaseAdmin
      .from("companies")
      .update({
        subscription_status: "trial",
        is_locked: false,
        hard_locked: false,
        subscription_ends_at: expiryDate.toISOString(),
      })
      .eq("id", companyId)
      .is("subscription_ends_at", null);

    if (updateError) throw updateError;

    if (company.contact_email) {
      await sendWelcomeEmail({
        to: company.contact_email,
        contactName: company.contact_name || "Admin",
        companyName: company.name,
      }).catch(() => {});
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, "Approval failed");
  }
}
