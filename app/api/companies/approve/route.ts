import { NextResponse } from "next/server";
import { requireRequestAuth, apiErrorResponse } from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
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
      .select("name, contact_email, contact_name")
      .eq("id", companyId)
      .single();

    if (fetchError || !company) throw new Error("Company not found");

    const expiryDate = new Date();
    expiryDate.setMonth(expiryDate.getMonth() + 1);

    const { error: updateError } = await supabaseAdmin
      .from("companies")
      .update({
        subscription_status: "trial",
        is_locked: false,
        subscription_ends_at: expiryDate.toISOString(),
      })
      .eq("id", companyId);

    if (updateError) throw updateError;

    await getSupabaseAdmin()
      .from("audit_logs")
      .insert({
        company_id: companyId,
        actor_id: ctx.userId,
        actor_role: ctx.role,
        action: "COMPANY_APPROVED",
        resource_type: "company",
        resource_id: companyId,
      });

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
