import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { hashField } from "@/lib/crypto-fields";

export async function POST(request: Request) {
  try {
    const { companyId, phone, idNumber, vehicleReg } = await request.json();
    if (!companyId) {
      return NextResponse.json(
        { error: "companyId is required" },
        { status: 400 }
      );
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const phoneHash = phone ? hashField(phone) : null;
    const idHash = idNumber ? hashField(idNumber) : null;
    const vehHash = vehicleReg ? hashField(vehicleReg) : null;

    // Match against active red flags by any identifier
    let query = supabaseAdmin
      .from("red_flags")
      .select("*")
      .eq("company_id", companyId)
      .eq("is_active", true);

    const orConditions: string[] = [];
    if (phoneHash) orConditions.push(`phone_hash.eq.${phoneHash}`);
    if (idHash) orConditions.push(`id_number_hash.eq.${idHash}`);
    if (vehHash) orConditions.push(`vehicle_reg_hash.eq.${vehHash}`);

    if (orConditions.length === 0) {
      return NextResponse.json({ matched: false, flags: [] });
    }

    query = query.or(orConditions.join(","));
    const { data, error } = await query;

    if (error) throw error;

    const flags = (data || []).filter((f: any) => {
      if (!f.expires_at) return true;
      return new Date(f.expires_at) > new Date();
    });

    return NextResponse.json({
      matched: flags.length > 0,
      flags,
      action: flags[0]?.action || "deny_entry",
    });
  } catch (error: any) {
    console.error("Red flag check error:", error);
    return NextResponse.json(
      { error: "Check failed" },
      { status: 500 }
    );
  }
}