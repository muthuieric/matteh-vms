import { NextResponse } from "next/server";
import { apiErrorResponse, requireRequestAuth } from "@/lib/api-auth";
import { logAudit } from "@/lib/audit-log";
import {
  hashOtpCode,
  hasVerifiedAdminOtp,
  isAdminEmailOtpEnabled,
  isAdminOtpConfigured,
  OTP_COOKIE_NAME,
  OTP_COOKIE_TTL_SECONDS,
  otpCookieOptions,
  signOtpCookieValue,
  timingSafeHexEqual,
} from "@/lib/auth/otp";
import { distributedRateLimit, getClientIp, rateLimitHeaders } from "@/lib/rate-limit";

const OTP_CODE_REGEX = /^\d{6}$/;

export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
      skipAdminOtp: true,
      allowLockedCompany: true,
    });

    if (!isAdminEmailOtpEnabled()) {
      return NextResponse.json({ success: true, disabled: true });
    }

    if (!isAdminOtpConfigured()) {
      return NextResponse.json(
        { error: "Admin email verification is not configured on the server." },
        { status: 503 }
      );
    }

    const rate = await distributedRateLimit(
      `otp-verify:${ctx.userId}:${getClientIp(request)}`,
      10,
      60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many verification attempts. Try again later." },
        { status: 429, headers: rateLimitHeaders(rate) }
      );
    }

    if (!ctx.sessionId) {
      return NextResponse.json({ error: "Sign in again to continue." }, { status: 401 });
    }
    if (await hasVerifiedAdminOtp(supabaseAdmin, request, ctx)) {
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

    // The attempt is counted in SQL before the code is compared.
    const { data: attempts, error: attemptError } = await supabaseAdmin.rpc(
      "consume_admin_otp_attempt",
      { p_user_id: ctx.userId }
    );
    if (attemptError) throw attemptError;

    const attempt = (
      attempts as { challenge_id: string; code_hash: string; attempts_left: number }[] | null
    )?.[0];
    if (!attempt) {
      return NextResponse.json(
        { error: "This code has expired or was tried too often. Request a new code." },
        { status: 400 }
      );
    }
    if (!timingSafeHexEqual(hashOtpCode(ctx.userId, code), attempt.code_hash)) {
      return NextResponse.json(
        {
          error:
            attempt.attempts_left > 0
              ? "Invalid verification code."
              : "Maximum attempts reached. Request a new code.",
        },
        { status: 400 }
      );
    }

    const expiresAt = Math.floor(Date.now() / 1000) + OTP_COOKIE_TTL_SECONDS;
    const cookieValue = signOtpCookieValue(ctx.userId, ctx.sessionId, expiresAt);
    const { data: opened, error: openError } = await supabaseAdmin.rpc("open_admin_otp_session", {
      p_challenge_id: attempt.challenge_id,
      p_user_id: ctx.userId,
      p_session_id: ctx.sessionId,
      p_expires_at: new Date(expiresAt * 1000).toISOString(),
    });
    if (openError) throw openError;
    if (!opened) {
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
      resource_id: attempt.challenge_id,
      metadata: { channel: "email_resend" },
    });

    const response = NextResponse.json({ success: true, expiresAt: expiresAt * 1000 });
    response.cookies.set(OTP_COOKIE_NAME, cookieValue, otpCookieOptions(OTP_COOKIE_TTL_SECONDS));
    return response;
  } catch (error) {
    return apiErrorResponse(error, "Could not verify code.");
  }
}
