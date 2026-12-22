import { NextResponse } from "next/server";
import { apiErrorResponse, requireRequestAuth } from "@/lib/api-auth";
import { logAudit } from "@/lib/audit-log";
import {
  generateOtpCode,
  hashOtpCode,
  isAdminEmailOtpEnabled,
  isAdminOtpConfigured,
  isAdminRole,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_SECONDS,
} from "@/lib/auth/otp";
import { sendEmail } from "@/lib/email";
import { checkAuthRateLimit, rateLimitHeaders } from "@/lib/security/rate-limit";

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

    const resendFromEmail = process.env.RESEND_FROM_EMAIL;
    if (!isAdminOtpConfigured() || !resendFromEmail) {
      return NextResponse.json(
        { error: "Admin email verification is not configured on the server." },
        { status: 503 }
      );
    }

    const rate = checkAuthRateLimit(request);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many verification requests. Try again later." },
        { status: 429, headers: rateLimitHeaders(rate) }
      );
    }

    const { data: authUserData, error: userError } = await supabaseAdmin.auth.admin.getUserById(
      ctx.userId
    );
    if (userError) throw userError;

    const recipientEmail = authUserData.user?.email?.trim().toLowerCase();
    if (!recipientEmail) {
      return NextResponse.json(
        { error: "Unable to resolve the admin email address." },
        { status: 400 }
      );
    }

    const { data: recentChallenge, error: recentError } = await supabaseAdmin
      .from("admin_otp_challenges")
      .select("created_at")
      .eq("user_id", ctx.userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recentError) throw recentError;

    if (recentChallenge) {
      const elapsedSeconds = Math.floor(
        (Date.now() - new Date(recentChallenge.created_at).getTime()) / 1000
      );
      if (elapsedSeconds < OTP_RESEND_COOLDOWN_SECONDS) {
        const cooldownSeconds = OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds;
        return NextResponse.json(
          { error: `Please wait ${cooldownSeconds} seconds before requesting another code.` },
          { status: 429, headers: { "Retry-After": String(cooldownSeconds) } }
        );
      }
    }

    const code = generateOtpCode();
    const expiresAt = new Date(Date.now() + OTP_TTL_SECONDS * 1000).toISOString();
    const codeHash = hashOtpCode(ctx.userId, code);
    const requestIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;

    const { error: consumeError } = await supabaseAdmin
      .from("admin_otp_challenges")
      .update({ consumed_at: new Date().toISOString() })
      .eq("user_id", ctx.userId)
      .is("consumed_at", null);
    if (consumeError) throw consumeError;

    const { data: challenge, error: insertError } = await supabaseAdmin
      .from("admin_otp_challenges")
      .insert({
        user_id: ctx.userId,
        email: recipientEmail,
        role: ctx.role,
        code_hash: codeHash,
        expires_at: expiresAt,
        request_ip: requestIp,
      })
      .select("id, expires_at")
      .single();

    if (insertError) throw insertError;

    const emailResult = await sendEmail({
      to: recipientEmail,
      subject: "Matteh VMS Admin Verification Code",
      html: `
        <div style="font-family:sans-serif;max-width:440px;margin:0 auto;padding:24px;">
          <h2 style="margin:0 0 12px;color:#0D2842;">Admin Sign-In Verification</h2>
          <p style="margin:0 0 16px;color:#4A5B70;">Enter this one-time code to confirm your session:</p>
          <div style="font-size:28px;font-weight:700;letter-spacing:6px;padding:14px 18px;background:#F5F7FA;border:1px solid #DCE2EA;border-radius:8px;color:#0D2842;text-align:center;">
            ${code}
          </div>
          <p style="margin:16px 0 0;font-size:12px;color:#64748B;">Expires in 10 minutes. If you did not request this, ignore this email.</p>
        </div>
      `,
    });

    if (!emailResult.success) {
      const { error: revokeError } = await supabaseAdmin
        .from("admin_otp_challenges")
        .update({ consumed_at: new Date().toISOString() })
        .eq("id", challenge.id);
      if (revokeError) throw revokeError;
      return NextResponse.json(
        { error: "Failed to send verification email. Please try again later." },
        { status: 502 }
      );
    }

    await logAudit(supabaseAdmin, {
      company_id: ctx.companyId,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "ADMIN_OTP_SENT",
      resource_type: "admin_otp_challenge",
      resource_id: challenge.id,
      metadata: { channel: "email_resend" },
    });

    return NextResponse.json({
      success: true,
      expiresAt: challenge.expires_at,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    });
  } catch (error) {
    return apiErrorResponse(error, "Could not send verification code.");
  }
}
