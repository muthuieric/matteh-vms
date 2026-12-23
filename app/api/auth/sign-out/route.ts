import { NextResponse } from "next/server";
import { getAuthContextFromToken, getBearerToken } from "@/lib/api-auth";
import { OTP_COOKIE_NAME, otpCookieOptions, revokeAdminOtpSessions } from "@/lib/auth/otp";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

/**
 * Ends the admin email verification. The browser signs out of Supabase itself.
 * The cookie is always cleared, even when the token has already expired.
 */
export async function POST(request: Request) {
  let revoked = true;
  try {
    const token = getBearerToken(request);
    if (token) {
      const supabaseAdmin = getSupabaseAdmin();
      const ctx = await getAuthContextFromToken(supabaseAdmin, token);
      if (ctx) await revokeAdminOtpSessions(supabaseAdmin, ctx.userId);
    }
  } catch (error) {
    console.error("Admin OTP sessions could not be revoked on sign-out:", error);
    revoked = false;
  }

  const response = NextResponse.json({ success: revoked }, { status: revoked ? 200 : 500 });
  response.cookies.set(OTP_COOKIE_NAME, "", otpCookieOptions(0));
  return response;
}
