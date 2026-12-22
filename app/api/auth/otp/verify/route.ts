import { NextResponse } from "next/server";
import { apiErrorResponse, requireRequestAuth } from "@/lib/api-auth";
import { logAudit } from "@/lib/audit-log";
import {
  getOtpCookieValue,
  hashOtpCode,
  isAdminEmailOtpEnabled,
  isAdminOtpConfigured,
  isAdminRole,
  OTP_COOKIE_NAME,
  OTP_COOKIE_TTL_SECONDS,
  signOtpCookieValue,
  timingSafeHexEqual,
  verifyOtpCookieValue,
} from "@/lib/auth/otp";
import { checkAuthRateLimit, rateLimitHeaders } from "@/lib/security/rate-limit";

const OTP_CODE_REGEX = /^\d{6}$/;

export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
      skipAdminOtp: true,
    });

    if (!isAdminRole(ctx.role)) {
      return NextResponse.json(
        { error: "Email verification is only required for admin accounts." },
        { status: 403 }
      );
    }

    if (!isAdminEmailOtpEnabled()) {
      return NextResponse.json({ success: true, disabled: true });
    }

    if (!isAdminOtpConfigured()) {
      return NextResponse.json(
        { error: "Admin email verification is not configured on the server." },
        { status: 503 }
      );
    }

    const rate = checkAuthRateLimit(request);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many verification attempts. Try again later." },
        { status: 429, headers: rateLimitHeaders(rate) }
      );
    }

    if (verifyOtpCookieValue(getOtpCookieValue(request), ctx.userId)) {
      return NextResponse.json({ success: true, alreadyVerified: true });
    }

    const body: unknown = await request.json().catch(() => null);
    const code =
      body && typeof body === "object" && "code" in body && typeof body.code === "string"
        ? body.code.trim()
        : "";
    if (!OTP_CODE_REGEX.test(code)) {
      return NextResponse.json(
        { error: "Enter a valid 6-digit verification code." },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const { data: challenge, error: fetchError } = await supabaseAdmin
      .from("admin_otp_challenges")
      .select("id, code_hash, attempts, max_attempts")
      .eq("user_id", ctx.userId)
      .is("consumed_at", null)
      .gt("expires_at", nowIso)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (fetchError) throw fetchError;
    if (!challenge) {
      return NextResponse.json(
        { error: "Verification code expired or not found. Request a new code." },
        { status: 400 }
      );
    }

    if (challenge.attempts >= challenge.max_attempts) {
      return NextResponse.json(
        { error: "Too many invalid attempts. Request a new code." },
        { status: 429 }
      );
    }

    const candidateHash = hashOtpCode(ctx.userId, code);
    if (!timingSafeHexEqual(candidateHash, challenge.code_hash)) {
      const nextAttempts = challenge.attempts + 1;
      const { data: updated, error: updateError } = await supabaseAdmin
        .from("admin_otp_challenges")
        .update({
          attempts: nextAttempts,
          consumed_at: nextAttempts >= challenge.max_attempts ? nowIso : null,
        })
        .eq("id", challenge.id)
        .eq("attempts", challenge.attempts)
        .is("consumed_at", null)
        .select("id");

      if (updateError) throw updateError;
      if (!updated?.length) {
        return NextResponse.json(
          { error: "Verification code changed. Please try again." },
          { status: 409 }
        );
      }

      return NextResponse.json(
        {
          error:
            nextAttempts >= challenge.max_attempts
              ? "Maximum attempts reached. Request a new code."
              : "Invalid verification code.",
        },
        { status: 400 }
      );
    }

    const expiresAt = Math.floor(Date.now() / 1000) + OTP_COOKIE_TTL_SECONDS;
    const cookieValue = signOtpCookieValue(ctx.userId, expiresAt);
    const { data: claimed, error: claimError } = await supabaseAdmin
      .from("admin_otp_challenges")
      .update({ consumed_at: nowIso })
      .eq("id", challenge.id)
      .is("consumed_at", null)
      .select("id");

    if (claimError) throw claimError;
    if (!claimed?.length) {
      return NextResponse.json(
        { error: "Verification code has already been used." },
        { status: 409 }
      );
    }

    await logAudit(supabaseAdmin, {
      company_id: ctx.companyId,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "ADMIN_OTP_VERIFIED",
      resource_type: "admin_otp_challenge",
      resource_id: challenge.id,
      metadata: { channel: "email_resend" },
    });

    const response = NextResponse.json({ success: true, expiresAt: expiresAt * 1000 });
    response.cookies.set(OTP_COOKIE_NAME, cookieValue, {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: OTP_COOKIE_TTL_SECONDS,
    });
    return response;
  } catch (error) {
    return apiErrorResponse(error, "Could not verify code.");
  }
}
