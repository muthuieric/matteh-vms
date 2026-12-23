import { NextResponse } from "next/server";
import { apiErrorResponse, requireRequestAuth } from "@/lib/api-auth";
import {
  hasVerifiedAdminOtp,
  isAdminEmailOtpEnabled,
  isAdminOtpConfigured,
} from "@/lib/auth/otp";

function maskEmail(email: string | null): string | null {
  if (!email) return null;
  const [localPart, domain] = email.split("@");
  if (!localPart || !domain) return null;
  return `${localPart[0]}${"*".repeat(Math.max(1, localPart.length - 1))}@${domain}`;
}

export async function GET(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
      skipAdminOtp: true,
      allowLockedCompany: true,
    });

    if (!isAdminEmailOtpEnabled()) {
      return NextResponse.json({ verified: true, required: false });
    }

    return NextResponse.json({
      required: true,
      configured: isAdminOtpConfigured(),
      verified: await hasVerifiedAdminOtp(supabaseAdmin, request, ctx),
      email: maskEmail(ctx.email),
    });
  } catch (error) {
    return apiErrorResponse(error, "Could not check admin verification status.");
  }
}
