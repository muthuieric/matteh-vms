import { NextResponse } from "next/server";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { isUuid } from "@/lib/validation";

// Data Subject Erasure / Anonymization — anonymize a visitor's PII where
// legally permitted. Retention-delete-at and legal-hold considerations are
// respected by retention-cleanup; this endpoint performs an explicit
// data-subject deletion request with audit.
export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
      requireCompany: true,
    });

    const companyId = ctx.companyId;
    if (!companyId) {
      return NextResponse.json({ error: "Company context required" }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const visitorId = typeof body.visitorId === "string" ? body.visitorId : "";
    const reason = typeof body.reason === "string" ? body.reason.trim() : "data_subject_request";

    if (!isUuid(visitorId)) {
      return NextResponse.json({ error: "visitorId is required" }, { status: 400 });
    }

    const { data: existing } = await supabaseAdmin
      .from("visitors")
      .select("id, company_id, anonymized")
      .eq("id", visitorId)
      .maybeSingle();
    if (!existing || existing.company_id !== companyId) {
      return NextResponse.json({ error: "Visitor not found in your company" }, { status: 404 });
    }
    if (existing.anonymized) {
      return NextResponse.json({ success: true, message: "Visitor already anonymized." });
    }
    assertCompanyAccess(ctx, companyId);

    const { error } = await supabaseAdmin
      .from("visitors")
      .update({
        name: "[REDACTED]",
        phone: null,
        id_number: null,
        vehicle_reg: null,
        phone_encrypted: null,
        id_number_encrypted: null,
        vehicle_reg_encrypted: null,
        phone_hash: null,
        id_number_hash: null,
        vehicle_reg_hash: null,
        phone_last4: null,
        id_number_last4: null,
        vehicle_reg_last4: null,
        photo_url: null,
        anonymized: true,
        anonymized_at: new Date().toISOString(),
      })
      .eq("id", visitorId)
      .eq("company_id", companyId);

    if (error) throw error;

    await supabaseAdmin
      .from("audit_logs")
      .insert({
        company_id: companyId,
        actor_id: ctx.userId,
        actor_role: ctx.role,
        action: "VISITOR_ANONYMIZED",
        resource_type: "visitor",
        resource_id: visitorId,
        metadata: { reason },
      });

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, "Anonymization failed");
  }
}
