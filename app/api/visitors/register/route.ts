import { NextResponse } from "next/server";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { normalizeKenyanPhone, isValidKenyanPhone } from "@/lib/validation";
import { encryptField, hashField, last4 } from "@/lib/crypto-fields";
import { computeRetentionDate } from "@/lib/retention-cleanup";
import { incrementUsage } from "@/lib/billing/usage";
import { createPass } from "@/lib/visitor-pass";
import { resolveVerificationMethod, sendOtp } from "@/lib/visitor-verification";

export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      requireCompany: true,
    });

    const companyId = ctx.companyId;
    if (!companyId) {
      return NextResponse.json({ error: "Company context required" }, { status: 403 });
    }

    const body = await request.json();
    const {
      name,
      phone,
      idNumber,
      vehicleReg,
      hostName,
      hostId,
      purpose,
      gateId,
      customData,
      photoUrl,
    } = body;

    if (!name) {
      return NextResponse.json({ error: "name is required" }, { status: 400 });
    }

    const { data: company } = await supabaseAdmin
      .from("companies")
      .select(
        "ask_phone, ask_id, ask_host, ask_purpose, ask_vehicle, custom_fields, visitor_verification_method, delete_after"
      )
      .eq("id", companyId)
      .single();

    if (!company) {
      return NextResponse.json({ error: "Company not found" }, { status: 404 });
    }

    const method = resolveVerificationMethod(company.visitor_verification_method);

    if (company.ask_phone && !phone) {
      return NextResponse.json({ error: "Phone number is required" }, { status: 400 });
    }
    if (company.ask_id && !idNumber) {
      return NextResponse.json({ error: "ID number is required" }, { status: 400 });
    }

    const normalizedPhone = phone ? normalizeKenyanPhone(phone) : null;
    if (normalizedPhone && !isValidKenyanPhone(normalizedPhone)) {
      return NextResponse.json({ error: "Invalid Kenyan phone number" }, { status: 400 });
    }

    const phoneEnc = normalizedPhone ? encryptField(normalizedPhone) : null;
    const idEnc = idNumber ? encryptField(idNumber) : null;
    const vehEnc = vehicleReg ? encryptField(vehicleReg) : null;

    const deleteAfter = company.delete_after || 180;
    const retentionDate = computeRetentionDate(new Date(), deleteAfter);

    const { data: visitor, error } = await supabaseAdmin
      .from("visitors")
      .insert({
        company_id: companyId,
        name,
        // NOTE: plaintext phone/id_number/vehicle_reg are intentionally NOT persisted.
        // Only encrypted + hash + last4 copies are stored (DPA data minimization).
        // Plaintext columns are retained in the schema only for backward-compatible
        // reads of pre-encryption records via decryptOrLegacy() in readers.
        host_name: hostName,
        host_id: hostId || null,
        purpose,
        gate_id: gateId || null,
        photo_url: photoUrl || null,
        custom_data: customData || {},
        status: "pending",
        verification_method: method,
        phone_encrypted: phoneEnc,
        id_number_encrypted: idEnc,
        vehicle_reg_encrypted: vehEnc,
        phone_hash: normalizedPhone ? hashField(normalizedPhone) : null,
        id_number_hash: idNumber ? hashField(idNumber) : null,
        vehicle_reg_hash: vehicleReg ? hashField(vehicleReg) : null,
        phone_last4: normalizedPhone ? last4(normalizedPhone) : null,
        id_number_last4: idNumber ? last4(idNumber) : null,
        vehicle_reg_last4: vehicleReg ? last4(vehicleReg) : null,
        retention_delete_at: retentionDate,
      })
      .select()
      .single();

    if (error) throw error;

    await incrementUsage(supabaseAdmin, companyId).catch(() => {});

    let pass: { token: string; code: string } | null = null;
    if (method === "qr_pass") {
      pass = await createPass(supabaseAdmin, visitor.id, companyId).catch(() => null);
      if (pass) {
        await supabaseAdmin
          .from("visitors")
          .update({ pass_token: pass.token, pass_code: pass.code })
          .eq("id", visitor.id);
      }
    } else if (method === "sms_otp" && normalizedPhone) {
      await sendOtp(supabaseAdmin, companyId, normalizedPhone).catch((e) => console.error("sendOtp failed:", e));
    }

    const {
      phone_encrypted: _pe,
      id_number_encrypted: _ie,
      vehicle_reg_encrypted: _ve,
      phone_hash: _ph,
      id_number_hash: _ih,
      vehicle_reg_hash: _vh,
      phone_last4: _pl4,
      id_number_last4: _il4,
      vehicle_reg_last4: _vl4,
      ...sanitizedVisitor
    } = visitor;

    return NextResponse.json({
      success: true,
      visitor: sanitizedVisitor,
      pass,
      verificationMethod: method,
    });
  } catch (error) {
    return apiErrorResponse(error, "Registration failed");
  }
}
