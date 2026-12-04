import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { encryptField, hashField } from "@/lib/crypto-fields";
import { incrementUsage } from "@/lib/billing/usage";
import { createPass } from "@/lib/visitor-pass";
import { getBearerToken, getAuthContextFromToken, assertCompanyAccess } from "@/lib/api-auth";

export async function POST(request: Request) {
  try {
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const token = getBearerToken(request);
    const ctx = token ? await getAuthContextFromToken(supabaseAdmin, token) : null;
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["host", "company_admin", "super_admin"].includes(ctx.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const {
      hostId,
      companyId,
      name,
      phone,
      idNumber,
      vehicleReg,
      purpose,
      visitDate,
      gateId,
    } = body;

    if (!hostId || !companyId || !name) {
      return NextResponse.json(
        { error: "hostId, companyId and name are required" },
        { status: 400 }
      );
    }

    try {
      assertCompanyAccess(ctx, companyId);
    } catch {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Verify the host belongs to the same company
    const { data: hostRecord } = await supabaseAdmin
      .from("hosts")
      .select("company_id")
      .eq("id", hostId)
      .maybeSingle();
    if (!hostRecord || hostRecord.company_id !== companyId) {
      return NextResponse.json({ error: "Host not found in this company" }, { status: 403 });
    }

    const { data: visitor, error } = await supabaseAdmin
      .from("visitors")
      .insert({
        company_id: companyId,
        name,
        phone,
        id_number: idNumber,
        vehicle_reg: vehicleReg,
        purpose,
        host_id: hostId,
        gate_id: gateId || null,
        status: "pre_registered",
        pre_registered_by: hostId,
        phone_encrypted: phone ? encryptField(phone) : null,
        id_number_encrypted: idNumber ? encryptField(idNumber) : null,
        vehicle_reg_encrypted: vehicleReg ? encryptField(vehicleReg) : null,
        phone_hash: phone ? hashField(phone) : null,
        id_number_hash: idNumber ? hashField(idNumber) : null,
        vehicle_reg_hash: vehicleReg ? hashField(vehicleReg) : null,
      })
      .select()
      .single();

    if (error) throw error;

    await incrementUsage(supabaseAdmin, companyId).catch(() => {});

    const pass = await createPass(supabaseAdmin, visitor.id, companyId).catch(
      () => null
    );

    return NextResponse.json({ success: true, visitor, pass });
  } catch (error: any) {
    console.error("Host pre-register error:", error);
    return NextResponse.json(
      { error: error.message || "Pre-registration failed" },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  try {
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const token = getBearerToken(request);
    const ctx = token ? await getAuthContextFromToken(supabaseAdmin, token) : null;
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["host", "company_admin", "super_admin"].includes(ctx.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const hostId = searchParams.get("hostId");
    if (!hostId) {
      return NextResponse.json(
        { error: "hostId is required" },
        { status: 400 }
      );
    }

    // Verify the host belongs to the caller's company
    const { data: hostRecord } = await supabaseAdmin
      .from("hosts")
      .select("company_id")
      .eq("id", hostId)
      .maybeSingle();
    if (!hostRecord) {
      return NextResponse.json({ error: "Host not found" }, { status: 404 });
    }
    try {
      assertCompanyAccess(ctx, hostRecord.company_id);
    } catch {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { data, error } = await supabaseAdmin
      .from("visitors")
      .select("*")
      .eq("host_id", hostId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) throw error;
    return NextResponse.json({ success: true, visitors: data });
  } catch (error: any) {
    return NextResponse.json(
      { error: "Failed to fetch host visitors" },
      { status: 500 }
    );
  }
}