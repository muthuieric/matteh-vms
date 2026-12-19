import { NextResponse } from "next/server";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { encryptField, hashField } from "@/lib/crypto-fields";
import { incrementUsage } from "@/lib/billing/usage";
import { createPass } from "@/lib/visitor-pass";
import { isUuid, normalizeKenyanPhone } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["host", "company_admin", "super_admin"],
      requireCompany: true,
    });

    const body = await request.json();
    const {
      hostId,
      bodyCompanyId,
      name,
      phone,
      idNumber,
      vehicleReg,
      purpose,
      visitDate,
      gateId,
    } = body;

    const companyId = ctx.companyId;
    if (!companyId || !isUuid(companyId)) {
      return NextResponse.json({ error: "Company context required" }, { status: 403 });
    }
    if (bodyCompanyId && bodyCompanyId !== companyId) {
      return NextResponse.json({ error: "companyId does not match your company" }, { status: 403 });
    }
    assertCompanyAccess(ctx, companyId);

    if (!hostId || !isUuid(hostId) || !name) {
      return NextResponse.json(
        { error: "hostId, companyId and name are required" },
        { status: 400 }
      );
    }

    const { data: hostRecord } = await supabaseAdmin
      .from("hosts")
      .select("company_id")
      .eq("id", hostId)
      .maybeSingle();
    if (!hostRecord || hostRecord.company_id !== companyId) {
      return NextResponse.json({ error: "Host not found in this company" }, { status: 403 });
    }

    const normalizedPhone = phone ? normalizeKenyanPhone(phone) : null;

    const { data: visitor, error } = await supabaseAdmin
      .from("visitors")
      .insert({
        company_id: companyId,
        name,
        phone: normalizedPhone,
        id_number: idNumber || null,
        vehicle_reg: vehicleReg || null,
        purpose,
        host_id: hostId,
        gate_id: gateId || null,
        status: "pre_registered",
        pre_registered_by: hostId,
        phone_encrypted: normalizedPhone ? encryptField(normalizedPhone) : null,
        id_number_encrypted: idNumber ? encryptField(idNumber) : null,
        vehicle_reg_encrypted: vehicleReg ? encryptField(vehicleReg) : null,
        phone_hash: normalizedPhone ? hashField(normalizedPhone) : null,
        id_number_hash: idNumber ? hashField(idNumber) : null,
        vehicle_reg_hash: vehicleReg ? hashField(vehicleReg) : null,
      })
      .select()
      .single();

    if (error) throw error;

    await incrementUsage(supabaseAdmin, companyId).catch(() => {});

    const pass = await createPass(supabaseAdmin, visitor.id, companyId).catch(() => null);

    return NextResponse.json({ success: true, visitor, pass });
  } catch (error) {
    return apiErrorResponse(error, "Pre-registration failed");
  }
}

export async function GET(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["host", "company_admin", "super_admin"],
      requireCompany: true,
    });

    const { searchParams } = new URL(request.url);
    const hostId = searchParams.get("hostId");
    if (!hostId || !isUuid(hostId)) {
      return NextResponse.json({ error: "hostId is required" }, { status: 400 });
    }

    const companyId = ctx.companyId;
    if (!companyId) {
      return NextResponse.json({ error: "Company context required" }, { status: 403 });
    }

    const { data: hostRecord } = await supabaseAdmin
      .from("hosts")
      .select("company_id")
      .eq("id", hostId)
      .maybeSingle();
    if (!hostRecord) {
      return NextResponse.json({ error: "Host not found" }, { status: 404 });
    }
    assertCompanyAccess(ctx, hostRecord.company_id);

    const { data, error } = await supabaseAdmin
      .from("visitors")
      .select("id, name, phone, id_number, vehicle_reg, status, created_at, checked_in_at, checked_out_at, photo_url")
      .eq("host_id", hostId)
      .eq("company_id", companyId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) throw error;
    return NextResponse.json({ success: true, visitors: data });
  } catch (error) {
    return apiErrorResponse(error, "Failed to fetch host visitors");
  }
}
