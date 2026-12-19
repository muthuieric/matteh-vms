import { NextResponse } from "next/server";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { verifyOtp } from "@/lib/visitor-verification";
import { normalizeKenyanPhone } from "@/lib/validation";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { isUuid } from "@/lib/validation";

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

    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["guard", "company_admin", "super_admin"],
      requireCompany: true,
    });

    const body = await request.json().catch(() => null);
    const bodyCompanyId = typeof body?.companyId === "string" ? body.companyId : "";
    const phone = typeof body?.phone === "string" ? body.phone : "";
    const code = typeof body?.code === "string" ? body.code : "";

    if (!phone || !code) {
      return NextResponse.json(
        { error: "phone and code are required" },
        { status: 400 }
      );
    }

    const companyId = ctx.companyId;
    if (!companyId) {
      return NextResponse.json({ error: "Company context required" }, { status: 403 });
    }
    if (bodyCompanyId && bodyCompanyId !== companyId) {
      return NextResponse.json({ error: "companyId does not match your company" }, { status: 403 });
    }
    assertCompanyAccess(ctx, companyId);

    const normalized = normalizeKenyanPhone(phone);
    const ok = await verifyOtp(supabaseAdmin, normalized, String(code).trim());

    if (!ok) {
      return NextResponse.json({ error: "Invalid or expired code" }, { status: 400 });
    }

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
  } catch (error) {
    return apiErrorResponse(error, "Verification failed");
  }
}
