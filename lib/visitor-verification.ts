import crypto from "crypto";
import { SupabaseClient } from "@supabase/supabase-js";

export type VerificationMethod = "qr_pass" | "sms_otp";

export function resolveVerificationMethod(
  companyMethod: string | null | undefined
): VerificationMethod {
  return companyMethod === "sms_otp" ? "sms_otp" : "qr_pass";
}

export function isPremiumVerification(method: VerificationMethod): boolean {
  return method === "sms_otp";
}

import { getAppUrl } from "@/lib/app-url";

export async function sendOtp(
  supabase: SupabaseClient,
  companyId: string,
  phone: string
): Promise<{ code: string; expiresAt: string }> {
  const code = String(crypto.randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  await supabase.from("otp_codes").insert({
    company_id: companyId,
    phone,
    code,
    purpose: "visitor_checkin",
    expires_at: expiresAt,
  });

  // Send via SMS gateway (Onfon / Africa's Talking)
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(`${getAppUrl()}/api/sms`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
    },
    body: JSON.stringify({
      phone,
      message: `Your Karibu VMS verification code is ${code}. Valid for 5 minutes.`,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`SMS gateway failed (${res.status}): ${body}`);
  }

  return { code, expiresAt };
}

export async function verifyOtp(
  supabase: SupabaseClient,
  phone: string,
  code: string
): Promise<boolean> {
  const { data } = await supabase
    .from("otp_codes")
    .select("id, verified, expires_at")
    .eq("phone", phone)
    .eq("code", code)
    .eq("purpose", "visitor_checkin")
    .eq("verified", false)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data) return false;
  if (new Date(data.expires_at) < new Date()) return false;

  await supabase
    .from("otp_codes")
    .update({ verified: true })
    .eq("id", data.id);
  return true;
}