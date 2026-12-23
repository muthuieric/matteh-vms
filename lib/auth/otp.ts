import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export const OTP_TTL_SECONDS = 10 * 60;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const OTP_COOKIE_TTL_SECONDS = 12 * 60 * 60;
export const OTP_COOKIE_NAME = "matteh_admin_otp_verified";

export function isAdminEmailOtpEnabled(): boolean {
  const value = process.env.ADMIN_EMAIL_OTP_ENABLED?.trim().toLowerCase();
  return value !== "false" && value !== "0";
}

/** Roles that must pass the email code. Expects a canonical role. */
export function isAdminRole(role?: string | null): boolean {
  return role === "company_admin" || role === "super_admin";
}

function getOtpSecrets(): { hashSecret: string; cookieSecret: string } {
  const hashSecret = process.env.OTP_HASH_SECRET;
  const cookieSecret = process.env.OTP_COOKIE_SECRET;

  if (!hashSecret || Buffer.byteLength(hashSecret) < 32) {
    throw new Error("OTP_HASH_SECRET must contain at least 32 bytes.");
  }
  if (!cookieSecret || Buffer.byteLength(cookieSecret) < 32) {
    throw new Error("OTP_COOKIE_SECRET must contain at least 32 bytes.");
  }
  if (hashSecret === cookieSecret) {
    throw new Error("OTP_HASH_SECRET and OTP_COOKIE_SECRET must be different values.");
  }

  return { hashSecret, cookieSecret };
}

export function isAdminOtpConfigured(): boolean {
  try {
    getOtpSecrets();
    return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL);
  } catch {
    return false;
  }
}

export function generateOtpCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function hashOtpCode(userId: string, code: string): string {
  const { hashSecret } = getOtpSecrets();
  return createHmac("sha256", hashSecret).update(`${userId}:${code.trim()}`).digest("hex");
}

export function timingSafeHexEqual(a: string, b: string): boolean {
  if (!/^[\da-f]{64}$/i.test(a) || !/^[\da-f]{64}$/i.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

export function signOtpCookieValue(
  userId: string,
  sessionId: string,
  expUnixSec: number
): string {
  const { cookieSecret } = getOtpSecrets();
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, sid: sessionId, exp: expUnixSec })
  ).toString("base64url");
  const signature = createHmac("sha256", cookieSecret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function getOtpCookieValue(request: Request): string | undefined {
  const cookies = request.headers.get("cookie");
  if (!cookies) return undefined;

  for (const cookie of cookies.split(";")) {
    const [name, ...valueParts] = cookie.trim().split("=");
    if (name === OTP_COOKIE_NAME) return valueParts.join("=");
  }
  return undefined;
}

export function verifyOtpCookieValue(
  cookieValue: string | undefined,
  expectedUserId: string,
  expectedSessionId: string | null
): boolean {
  if (!cookieValue || !expectedSessionId) return false;

  const [payload, signature, ...extraParts] = cookieValue.split(".");
  if (
    !payload ||
    !signature ||
    extraParts.length > 0 ||
    !/^[\da-zA-Z_-]+$/.test(payload) ||
    !/^[\da-zA-Z_-]+$/.test(signature)
  ) {
    return false;
  }

  try {
    const { cookieSecret } = getOtpSecrets();
    const expectedSignature = createHmac("sha256", cookieSecret)
      .update(payload)
      .digest("base64url");
    const actual = Buffer.from(signature);
    const expected = Buffer.from(expectedSignature);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;

    const parsed: { uid?: unknown; sid?: unknown; exp?: unknown } = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    );
    return (
      parsed.uid === expectedUserId &&
      parsed.sid === expectedSessionId &&
      typeof parsed.exp === "number" &&
      Number.isSafeInteger(parsed.exp) &&
      parsed.exp > Math.floor(Date.now() / 1000)
    );
  } catch {
    return false;
  }
}

type AdminIdentity = { userId: string; sessionId: string | null };

/**
 * True when this browser holds a valid cookie for the current sign-in session
 * and that session has not been revoked on the server.
 */
export async function hasVerifiedAdminOtp(
  supabaseAdmin: SupabaseClient,
  request: Request,
  { userId, sessionId }: AdminIdentity
): Promise<boolean> {
  if (!verifyOtpCookieValue(getOtpCookieValue(request), userId, sessionId)) return false;

  const { data, error } = await supabaseAdmin
    .from("admin_otp_sessions")
    .select("session_id")
    .eq("session_id", sessionId)
    .eq("user_id", userId)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

/** Ends the user's verified sessions, optionally keeping the current one. */
export async function revokeAdminOtpSessions(
  supabaseAdmin: SupabaseClient,
  userId: string,
  keepSessionId?: string | null
): Promise<void> {
  let query = supabaseAdmin
    .from("admin_otp_sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("revoked_at", null);
  if (keepSessionId) query = query.neq("session_id", keepSessionId);
  const { error } = await query;
  if (error) throw error;
}

export function otpCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "strict" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}
