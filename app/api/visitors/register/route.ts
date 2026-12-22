import { NextResponse } from "next/server";
import { requireRequestAuth, getBearerToken, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { distributedRateLimit, getClientIp, rateLimitHeaders } from "@/lib/rate-limit";
import { isUuid, normalizeKenyanPhone, isValidKenyanPhone } from "@/lib/validation";
import { encryptField, hashField, last4 } from "@/lib/crypto-fields";
import { computeRetentionDate } from "@/lib/retention-cleanup";
import { incrementUsage } from "@/lib/billing/usage";
import { createPass } from "@/lib/visitor-pass";
import { resolveVerificationMethod, sendOtp } from "@/lib/visitor-verification";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const token = getBearerToken(request);
    let supabaseAdmin = getSupabaseAdmin();
    let companyId: string | null = null;
    let isPublicFlow = false;

    if (token) {
      const auth = await requireRequestAuth(request, { requireCompany: true });
      supabaseAdmin = auth.supabaseAdmin;
      const requestedCompanyId =
        typeof body.companyId === "string" && isUuid(body.companyId) ? body.companyId : null;
      companyId = requestedCompanyId || auth.ctx.companyId;
      if (!companyId) {
        return NextResponse.json({ error: "Company context required" }, { status: 403 });
      }
      assertCompanyAccess(auth.ctx, companyId);
    } else {
      isPublicFlow = true;
      const ip = getClientIp(request);
      const rate = await distributedRateLimit(`visitor-register:${ip}`, 20, 60_000);
      if (!rate.allowed) {
        return NextResponse.json(
          { error: "Too many registration attempts. Please try again shortly." },
          { status: 429, headers: rateLimitHeaders(rate) }
        );
      }

      if (!isUuid(body.companyId)) {
        return NextResponse.json({ error: "Invalid company ID" }, { status: 400 });
      }
      companyId = body.companyId;
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const idNumber = typeof body.idNumber === "string" ? body.idNumber.trim() : "";
    const vehicleReg = typeof body.vehicleReg === "string" ? body.vehicleReg.trim() : "";
    const hostName = typeof body.hostName === "string" ? body.hostName.trim() : null;
    const hostId = typeof body.hostId === "string" && isUuid(body.hostId) ? body.hostId : null;
    const purpose = typeof body.purpose === "string" ? body.purpose.trim() : null;
    const gateId = typeof body.gateId === "string" && isUuid(body.gateId) ? body.gateId : null;
    const photoUrl = typeof body.photoUrl === "string" ? body.photoUrl.trim() : null;
    const customData =
      body.customData && typeof body.customData === "object" && !Array.isArray(body.customData)
        ? (body.customData as Record<string, unknown>)
        : {};
    const isPreRegister = Boolean(body.visitDate) || isPublicFlow;

    if (!name) {
      return NextResponse.json({ error: "name is required" }, { status: 400 });
    }

    const { data: company } = await supabaseAdmin
      .from("companies")
      .select(
        "id, is_locked, hard_locked, deleted_at, ask_phone, ask_id, ask_host, ask_purpose, ask_vehicle, custom_fields, visitor_verification_method, delete_after"
      )
      .eq("id", companyId)
      .is("deleted_at", null)
      .maybeSingle();

    if (!company) {
      return NextResponse.json({ error: "Company not found" }, { status: 404 });
    }

    if (company.is_locked || company.hard_locked) {
      return NextResponse.json(
        { error: "Visitor registration is currently paused for this building." },
        { status: 403 }
      );
    }

    const method = resolveVerificationMethod(company.visitor_verification_method);

    if (company.ask_phone && !phone) {
      return NextResponse.json({ error: "Phone number is required" }, { status: 400 });
    }
    if (company.ask_id && !idNumber && !isPreRegister) {
      return NextResponse.json({ error: "ID number is required" }, { status: 400 });
    }

    const normalizedPhone = phone ? normalizeKenyanPhone(phone) : null;
    if (normalizedPhone && !isValidKenyanPhone(normalizedPhone)) {
      return NextResponse.json({ error: "Invalid Kenyan phone number" }, { status: 400 });
    }

    const phoneHash = normalizedPhone ? hashField(normalizedPhone) : null;
    const idHash = idNumber ? hashField(idNumber) : null;
    const vehHash = vehicleReg ? hashField(vehicleReg) : null;

    // Server-side red-flag enforcement before creating visitor record
    const orConditions: string[] = [];
    if (phoneHash) orConditions.push(`phone_hash.eq.${phoneHash}`);
    if (idHash) orConditions.push(`id_number_hash.eq.${idHash}`);
    if (vehHash) orConditions.push(`vehicle_reg_hash.eq.${vehHash}`);

    if (orConditions.length > 0) {
      const { data: flags } = await supabaseAdmin
        .from("red_flags")
        .select("action, expires_at")
        .eq("company_id", companyId)
        .eq("is_active", true)
        .or(orConditions.join(","));

      const activeFlags = (flags || []).filter(
        (f) => !f.expires_at || new Date(f.expires_at) > new Date()
      );
      if (activeFlags.some((f) => f.action === "deny_entry")) {
        return NextResponse.json(
          { error: "Access restricted by building security policy." },
          { status: 403 }
        );
      }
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
        host_name: hostName,
        host_id: hostId,
        purpose,
        gate_id: gateId,
        photo_url: photoUrl,
        custom_data: customData,
        status: body.visitDate ? "pre_registered" : "pending",
        verification_method: method,
        phone_encrypted: phoneEnc,
        id_number_encrypted: idEnc,
        vehicle_reg_encrypted: vehEnc,
        phone_hash: phoneHash,
        id_number_hash: idHash,
        vehicle_reg_hash: vehHash,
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
    } else if (method === "sms_otp" && normalizedPhone && !body.visitDate) {
      await sendOtp(supabaseAdmin, companyId, normalizedPhone).catch((e) =>
        console.error("sendOtp failed:", e)
      );
    }

    const sanitizedVisitor = {
      id: visitor.id,
      company_id: visitor.company_id,
      name: visitor.name,
      purpose: visitor.purpose,
      status: visitor.status,
      pass_code: pass?.code || visitor.pass_code || null,
      created_at: visitor.created_at,
    };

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
