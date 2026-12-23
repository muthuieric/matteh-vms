import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  apiErrorResponse,
  assertAdminOtp,
  getBearerToken,
  requireRequestAuth,
} from "@/lib/api-auth";
import { requireAudit } from "@/lib/audit-log";
import { revokeAdminOtpSessions } from "@/lib/auth/otp";
import { validatePassword } from "@/lib/policy";
import { distributedRateLimit, rateLimitHeaders } from "@/lib/rate-limit";

// Sessions opened from an emailed link already prove control of the mailbox.
const EMAIL_LINK_METHODS = ["recovery", "otp", "magiclink"];

/**
 * Checks a password without touching the caller's own session. It uses the service key
 * because Supabase skips CAPTCHA only for that key; this route has its own limit, below.
 */
async function isCurrentPassword(email: string, password: string): Promise<boolean> {
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) return false;
  await client.auth.signOut({ scope: "local" });
  return true;
}

export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      skipAdminOtp: true,
      allowLockedCompany: true,
      allowPasswordChangeRequired: true,
    });

    const rate = await distributedRateLimit(`password:${ctx.userId}`, 5, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many attempts. Try again in a minute." },
        { status: 429, headers: rateLimitHeaders(rate) }
      );
    }

    const body = await request.json().catch(() => null);
    const password = typeof body?.password === "string" ? body.password : "";
    const currentPassword = typeof body?.currentPassword === "string" ? body.currentPassword : "";

    const check = validatePassword(password);
    if (!check.valid) return NextResponse.json({ error: check.error }, { status: 400 });
    if (!ctx.email) {
      return NextResponse.json({ error: "This account has no email address." }, { status: 400 });
    }

    const fromEmailLink = EMAIL_LINK_METHODS.includes(ctx.authMethod ?? "");
    if (!fromEmailLink && !ctx.mustChangePassword) {
      await assertAdminOtp(supabaseAdmin, request, ctx);
      if (!currentPassword || !(await isCurrentPassword(ctx.email, currentPassword))) {
        return NextResponse.json({ error: "Your current password is incorrect." }, { status: 400 });
      }
    }
    if (await isCurrentPassword(ctx.email, password)) {
      return NextResponse.json(
        { error: "Choose a password you are not already using." },
        { status: 400 }
      );
    }

    await requireAudit(supabaseAdmin, {
      company_id: ctx.companyId,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "PASSWORD_CHANGED",
      resource_type: "profile",
      resource_id: ctx.userId,
    });

    const { error: passwordError } = await supabaseAdmin.auth.admin.updateUserById(ctx.userId, {
      password,
    });
    if (passwordError) throw passwordError;

    const { error: profileError } = await supabaseAdmin
      .from("profiles")
      .update({ must_change_password: false })
      .eq("id", ctx.userId);
    if (profileError) throw profileError;

    // Anyone else who was using the old password is signed out.
    const { error: signOutError } = await supabaseAdmin.auth.admin.signOut(
      getBearerToken(request)!,
      "others"
    );
    if (signOutError) throw signOutError;
    await revokeAdminOtpSessions(supabaseAdmin, ctx.userId, ctx.sessionId);

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, "Your password could not be changed. Please try again.");
  }
}
