import { NextResponse } from "next/server";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { sendOtp } from "@/lib/visitor-verification";
import { normalizeKenyanPhone } from "@/lib/validation";
import { checkAuthRateLimit, rateLimitHeaders } from "@/lib/security/rate-limit";
import { isUuid } from "@/lib/validation";

export async function POST(request: Request) {
  const rate = checkAuthRateLimit(request);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again later." },
      { status: 429, headers: rateLimitHeaders(rate) }
    );
  }

  try {
    // Require authenticated staff of the target company.
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["guard", "company_admin", "super_admin", "host"],
      requireCompany: true,
    });

    const body = await request.json().catch(() => null);
    const bodyCompanyId = typeof body?.companyId === "string" ? body.companyId : "";
    const phone = typeof body?.phone === "string" ? body.phone : "";

    if (!isUuid(bodyCompanyId) || !phone) {
      return NextResponse.json(
        { error: "companyId and phone are required" },
        { status: 400 }
      );
    }

    // Never trust client-supplied companyId; use the caller's own company.
    const companyId = ctx.companyId;
    if (!companyId) {
      return NextResponse.json({ error: "Company context required" }, { status: 403 });
    }
    assertCompanyAccess(ctx, bodyCompanyId);

    const normalized = normalizeKenyanPhone(phone);
    const result = await sendOtp(supabaseAdmin, companyId, normalized);

    return NextResponse.json({
      success: true,
      message: "OTP sent",
      expiresAt: result.expiresAt,
    });
  } catch (error) {
    return apiErrorResponse(error, "Failed to send OTP");
  }
}
