import crypto from "crypto";
import { SupabaseClient } from "@supabase/supabase-js";
import { sendSms } from "@/lib/sms";

export type VerificationMethod = "qr_pass" | "sms_otp";

export function resolveVerificationMethod(
  companyMethod: string | null | undefined
): VerificationMethod {
  return companyMethod === "sms_otp" ? "sms_otp" : "qr_pass";
}

export function isPremiumVerification(method: VerificationMethod): boolean {
  return method === "sms_otp";
}

export async function sendOtp(
  supabase: SupabaseClient,
  companyId: string,
  phone: string
): Promise<{ code: string; expiresAt: string }> {
  const code = String(crypto.randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  const { error: insertError } = await supabase.from("otp_codes").insert({
    company_id: companyId,
    phone,
    code,
    purpose: "visitor_checkin",
    expires_at: expiresAt,
  });

  if (insertError) {
    throw new Error(`Failed to store OTP: ${insertError.message}`);
  }

  await sendSms(
    phone,
    `Your matteh-vms verification code is ${code}. Valid for 5 minutes.`
  );

  return { code, expiresAt };
}

const OTP_MAX_ATTEMPTS = 5;
const OTP_LOCKOUT_MINUTES = 15;

export async function verifyOtp(
  supabase: SupabaseClient,
  phone: string,
  code: string
): Promise<boolean> {
  // Fetch the most recent unverified OTP for this phone (+purpose).
  const { data } = await supabase
    .from("otp_codes")
    .select("id, code, verified, expires_at, attempts, locked_until")
    .eq("phone", phone)
    .eq("purpose", "visitor_checkin")
    .eq("verified", false)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data) return false;

  // Lockout: reject while locked_until is in the future.
  if (data.locked_until && new Date(data.locked_until) > new Date()) {
    return false;
  }

  const now = new Date();

  // Expired code: still counts as a failed attempt.
  if (new Date(data.expires_at) < now) {
    await supabase
      .from("otp_codes")
      .update({ attempts: (data.attempts ?? 0) + 1 })
      .eq("id", data.id);
    return false;
  }

  // Wrong code: increment attempts, lock out at threshold.
  if (data.code !== code) {
    const newAttempts = (data.attempts ?? 0) + 1;
    const update: Record<string, unknown> = { attempts: newAttempts };
    if (newAttempts >= OTP_MAX_ATTEMPTS) {
      update.locked_until = new Date(
        Date.now() + OTP_LOCKOUT_MINUTES * 60 * 1000
      ).toISOString();
    }
    await supabase.from("otp_codes").update(update).eq("id", data.id);
    return false;
  }

  // Success: mark verified, reset attempts, clear lockout.
  await supabase
    .from("otp_codes")
    .update({ verified: true, attempts: 0, locked_until: null })
    .eq("id", data.id);
  return true;
}
