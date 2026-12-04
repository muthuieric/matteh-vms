import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { sendOtp } from "@/lib/visitor-verification";
import { normalizeKenyanPhone } from "@/lib/validation";
import { checkAuthRateLimit, rateLimitHeaders } from "@/lib/security/rate-limit";

export async function POST(request: Request) {
  const rate = checkAuthRateLimit(request);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again later." },
      { status: 429, headers: rateLimitHeaders(rate) }
    );
  }

  try {
    const { companyId, phone } = await request.json();
    if (!companyId || !phone) {
      return NextResponse.json(
        { error: "companyId and phone are required" },
        { status: 400 }
      );
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const normalized = normalizeKenyanPhone(phone);
    const result = await sendOtp(supabaseAdmin, companyId, normalized);

    return NextResponse.json({
      success: true,
      message: "OTP sent",
      expiresAt: result.expiresAt,
    });
  } catch (error: any) {
    console.error("Send OTP error:", error);
    return NextResponse.json(
      { error: "Failed to send OTP" },
      { status: 500 }
    );
  }
}