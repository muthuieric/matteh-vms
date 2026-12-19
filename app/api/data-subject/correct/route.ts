import { NextResponse } from "next/server";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { validateVisitorRegistration, normalizeKenyanPhone, isValidKenyanPhone, isUuid } from "@/lib/validation";
import { encryptField, hashField, last4 } from "@/lib/crypto-fields";

// Data Subject Rectification — correct a visitor record. Requires authenticated
// staff of the record's company. Only non-audit fields are mutable.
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

    if (!isUuid(visitorId)) {
      return NextResponse.json({ error: "visitorId is required" }, { status: 400 });
    }

    // Verify ownership before mutating.
    const { data: existing } = await supabaseAdmin
      .from("visitors")
      .select("id, company_id")
      .eq("id", visitorId)
      .maybeSingle();
    if (!existing || existing.company_id !== companyId) {
      return NextResponse.json({ error: "Visitor not found in your company" }, { status: 404 });
    }
    assertCompanyAccess(ctx, companyId);

    const validation = validateVisitorRegistration(body);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }
    const { name, phone, idNumber, vehicleReg, purpose } = validation.data;

    let normalizedPhone: string | null = null;
    if (phone) {
      normalizedPhone = normalizeKenyanPhone(phone);
      if (!isValidKenyanPhone(normalizedPhone)) {
        return NextResponse.json({ error: "Invalid Kenyan phone number" }, { status: 400 });
      }
    }

    const updatePayload: Record<string, unknown> = { name, purpose: purpose || null };
    if (normalizedPhone) {
      updatePayload.phone = normalizedPhone;
      updatePayload.phone_encrypted = encryptField(normalizedPhone);
      updatePayload.phone_hash = hashField(normalizedPhone);
      updatePayload.phone_last4 = last4(normalizedPhone);
    }
    if (idNumber !== undefined) {
      updatePayload.id_number = idNumber || null;
      updatePayload.id_number_encrypted = idNumber ? encryptField(idNumber) : null;
      updatePayload.id_number_hash = idNumber ? hashField(idNumber) : null;
      updatePayload.id_number_last4 = idNumber ? last4(idNumber) : null;
    }
    if (vehicleReg !== undefined) {
      updatePayload.vehicle_reg = vehicleReg || null;
      updatePayload.vehicle_reg_encrypted = vehicleReg ? encryptField(vehicleReg) : null;
      updatePayload.vehicle_reg_hash = vehicleReg ? hashField(vehicleReg) : null;
      updatePayload.vehicle_reg_last4 = vehicleReg ? last4(vehicleReg) : null;
    }

    const { error } = await supabaseAdmin
      .from("visitors")
      .update(updatePayload)
      .eq("id", visitorId)
      .eq("company_id", companyId);

    if (error) throw error;

    await supabaseAdmin
      .from("audit_logs")
      .insert({
        company_id: companyId,
        actor_id: ctx.userId,
        actor_role: ctx.role,
        action: "VISITOR_RECTIFIED",
        resource_type: "visitor",
        resource_id: visitorId,
      });

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, "Rectification failed");
  }
}
