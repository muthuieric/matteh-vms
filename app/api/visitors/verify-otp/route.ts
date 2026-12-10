import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { verifyOtp } from "@/lib/visitor-verification";
import { normalizeKenyanPhone } from "@/lib/validation";
import { getBearerToken, getAuthContextFromToken, assertCompanyAccess } from "@/lib/api-auth";
import { rateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    // Rate limit per IP to prevent OTP brute-force
    const ip = getClientIp(request);
    const rate = rateLimit(`verify-otp:${ip}`, 10, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many verification attempts. Try again later." },
        { status: 429 }
      );
    }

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

    const { companyId, phone, code } = await request.json();
    if (!companyId || !phone || !code) {
      return NextResponse.json(
        { error: "companyId, phone and code are required" },
        { status: 400 }
      );
    }

    try {
      assertCompanyAccess(ctx, companyId);
    } catch {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const normalized = normalizeKenyanPhone(phone);
    const ok = await verifyOtp(supabaseAdmin, normalized, String(code).trim());

    if (!ok) {
      return NextResponse.json(
        { error: "Invalid or expired code" },
        { status: 400 }
      );
    }

    // Advance the visitor to checked_in so the guard dashboard reflects arrival.
    const nowIso = new Date().toISOString();
    const { data: pendingVisitor } = await supabaseAdmin
      .from("visitors")
      .select("id")
      .eq("company_id", companyId)
      .eq("phone", normalized)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (pendingVisitor?.id) {
      await supabaseAdmin
        .from("visitors")
        .update({ status: "checked_in", checked_in_at: nowIso, check_in_time: nowIso })
        .eq("id", pendingVisitor.id);
    }

    return NextResponse.json({ success: true, verified: true });
  } catch (error: any) {
    console.error("Verify OTP error:", error);
    return NextResponse.json(
      { error: "Verification failed" },
      { status: 500 }
    );
  }
}