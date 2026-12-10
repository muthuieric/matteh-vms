import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getAuthContextFromToken, getBearerToken, assertCompanyAccess } from "@/lib/api-auth";
import { normalizeKenyanPhone, isValidKenyanPhone } from "@/lib/validation";
import { encryptField, hashField, last4 } from "@/lib/crypto-fields";
import { computeRetentionDate } from "@/lib/retention-cleanup";
import { incrementUsage } from "@/lib/billing/usage";
import { createPass } from "@/lib/visitor-pass";
import { resolveVerificationMethod, sendOtp } from "@/lib/visitor-verification";

async function authedCompany(request: Request): Promise<{ supabase: any; companyId: string } | { error: string; status: number }> {
  const token = getBearerToken(request);
  if (!token) {
    return { error: "Missing Authorization header", status: 401 };
  }
  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
  const ctx = await getAuthContextFromToken(supabaseAdmin, token);
  if (!ctx) {
    return { error: "Unauthorized", status: 401 };
  }
  if (!ctx.companyId) {
    return { error: "Company context required", status: 403 };
  }
  return { supabase: supabaseAdmin, companyId: ctx.companyId };
}

export async function POST(request: Request) {
  try {
    const auth = await authedCompany(request);
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const { supabase: supabaseAdmin, companyId } = auth;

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
      return NextResponse.json(
        { error: "name is required" },
        { status: 400 }
      );
    }

    // Load company settings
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

    const method = resolveVerificationMethod(
      company.visitor_verification_method
    );

    // Validate required fields per company config
    if (company.ask_phone && !phone) {
      return NextResponse.json(
        { error: "Phone number is required" },
        { status: 400 }
      );
    }
    if (company.ask_id && !idNumber) {
      return NextResponse.json(
        { error: "ID number is required" },
        { status: 400 }
      );
    }

    let normalizedPhone = phone ? normalizeKenyanPhone(phone) : null;
    if (normalizedPhone && !isValidKenyanPhone(normalizedPhone)) {
      return NextResponse.json(
        { error: "Invalid Kenyan phone number" },
        { status: 400 }
      );
    }

    // Encrypt PII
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
        phone: normalizedPhone,
        id_number: idNumber,
        vehicle_reg: vehicleReg,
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

    // Track billing usage
    await incrementUsage(supabaseAdmin, companyId).catch(() => {});

    // Generate pass or send OTP based on method
    let pass: { token: string; code: string } | null = null;
    if (method === "qr_pass") {
      pass = await createPass(supabaseAdmin, visitor.id, companyId).catch(
        () => null
      );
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
      phone_encrypted: _phone_encrypted,
      id_number_encrypted: _id_number_encrypted,
      vehicle_reg_encrypted: _vehicle_reg_encrypted,
      phone_hash: _phone_hash,
      id_number_hash: _id_number_hash,
      vehicle_reg_hash: _vehicle_reg_hash,
      phone_last4: _phone_last4,
      id_number_last4: _id_number_last4,
      vehicle_reg_last4: _vehicle_reg_last4,
      ...sanitizedVisitor
    } = visitor;

    return NextResponse.json({
      success: true,
      visitor: sanitizedVisitor,
      pass,
      verificationMethod: method,
    });
  } catch (error: any) {
    console.error("Visitor register error:", error);
    return NextResponse.json(
      { error: "Registration failed" },
      { status: 500 }
    );
  }
}