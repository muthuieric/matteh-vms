import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export const OTP_TTL_SECONDS = 10 * 60;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const OTP_COOKIE_TTL_SECONDS = 12 * 60 * 60;
export const OTP_COOKIE_NAME = "matteh_admin_otp_verified";

export function isAdminEmailOtpEnabled(): boolean {
  const value = process.env.ADMIN_EMAIL_OTP_ENABLED?.trim().toLowerCase();
  return value !== "false" && value !== "0";
}

export function isAdminRole(role?: string | null): boolean {
  const normalized = (role || "").trim().toLowerCase();
  return normalized === "company_admin" || normalized === "admin";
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

export function signOtpCookieValue(userId: string, expUnixSec: number): string {
  const { cookieSecret } = getOtpSecrets();
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: expUnixSec })).toString(
    "base64url"
  );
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
  expectedUserId: string
): boolean {
  if (!cookieValue) return false;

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

    const parsed: { uid?: unknown; exp?: unknown } = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    );
    return (
      parsed.uid === expectedUserId &&
      typeof parsed.exp === "number" &&
      Number.isSafeInteger(parsed.exp) &&
      parsed.exp > Math.floor(Date.now() / 1000)
    );
  } catch {
    return false;
  }
}
