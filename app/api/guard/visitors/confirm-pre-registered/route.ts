import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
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
    if (!["guard", "company_admin", "super_admin"].includes(ctx.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { visitorId, guardId, checkInTime } = await request.json();
    if (!visitorId) {
      return NextResponse.json(
        { error: "visitorId is required" },
        { status: 400 }
      );
    }

    // Ensure the visitor belongs to the caller's company (guards can only confirm their own building)
    const { data: target } = await supabaseAdmin
      .from("visitors")
      .select("company_id")
      .eq("id", visitorId)
      .maybeSingle();
    if (!target) {
      return NextResponse.json({ error: "Visitor not found" }, { status: 404 });
    }
    try {
      assertCompanyAccess(ctx, target.company_id);
    } catch {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const checkIn = checkInTime || new Date().toISOString();

    const { data: visitor, error } = await supabaseAdmin
      .from("visitors")
      .update({
        status: "checked_in",
        checked_in_at: checkIn,
        check_in_time: checkIn,
        guard_id: guardId || null,
      })
      .eq("id", visitorId)
      .eq("status", "pre_registered")
      .select()
      .single();

    if (error) throw error;
    if (!visitor) {
      return NextResponse.json(
        { error: "Visitor not found or not pre-registered" },
        { status: 404 }
      );
    }

    // Notify host of arrival (look up host contact via profiles.user_id)
    if (visitor.host_id) {
      const { data: hostRecord } = await supabaseAdmin
        .from("hosts")
        .select("user_id")
        .eq("id", visitor.host_id)
        .maybeSingle();
      if (hostRecord?.user_id) {
        const { data: hostProfile } = await supabaseAdmin
          .from("profiles")
          .select("phone")
          .eq("id", hostRecord.user_id)
          .maybeSingle();
        const hostPhone = hostProfile?.phone || null;
        if (hostPhone) {
          await fetch("/api/sms", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              phone: hostPhone,
              message: `Visitor ${visitor.name} has arrived at reception.`,
            }),
          }).catch(() => {});
        }
      }
    }

    return NextResponse.json({ success: true, visitor });
  } catch (error: any) {
    console.error("Confirm pre-registered error:", error);
    return NextResponse.json(
      { error: error.message || "Confirmation failed" },
      { status: 500 }
    );
  }
}