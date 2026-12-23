import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { runAfterResponse } from "@/lib/after-response";

export const SMS_CODE_TTL_MS = 5 * 60 * 1000;
/** How long a verified code keeps working for host confirmation and check-out. */
const VISIT_CODE_TTL_MS = 24 * 60 * 60 * 1000;

function hashVisitorCode(companyId: string, code: string): string {
  const secret = process.env.OTP_HASH_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("OTP_HASH_SECRET must contain at least 32 bytes.");
  }
  return createHmac("sha256", secret).update(`visitor:${companyId}:${code}`).digest("hex");
}

/** Accepts what people type: spaces and dashes are ignored. */
export function cleanVisitorCode(value: unknown): string {
  const digits = typeof value === "string" ? value.replace(/[\s-]/g, "") : "";
  return /^\d{6}$/.test(digits) ? digits : "";
}

/**
 * Creates the visitor's single live code and returns it once. Only a keyed hash
 * is stored. The code is unique among the company's live codes so that it can
 * identify the visit at check-out. Earlier codes stop working at once, because
 * only the newest one can be used; their rows are removed after the response.
 */
export async function issueVisitorCode(
  supabase: SupabaseClient,
  input: { companyId: string; visitorId: string; purpose: "sms" | "pass"; expiresAt: Date }
): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const codeHash = hashVisitorCode(input.companyId, code);

    const { data: taken, error: lookupError } = await supabase
      .from("otp_codes")
      .select("id")
      .eq("company_id", input.companyId)
      .eq("code_hash", codeHash)
      .gt("expires_at", new Date().toISOString())
      .limit(1);
    if (lookupError) throw lookupError;
    if (taken?.length) continue;

    const { data: created, error: insertError } = await supabase
      .from("otp_codes")
      .insert({
        company_id: input.companyId,
        visitor_id: input.visitorId,
        code_hash: codeHash,
        purpose: input.purpose,
        expires_at: input.expiresAt.toISOString(),
      })
      .select("created_at")
      .single();
    if (insertError) throw insertError;

    runAfterResponse("Removal of replaced visitor codes", async () => {
      const { error } = await supabase
        .from("otp_codes")
        .delete()
        .eq("visitor_id", input.visitorId)
        .lt("created_at", created.created_at);
      if (error) throw error;
    });
    return code;
  }
  throw new Error("No free visitor code could be generated.");
}

export type CodeCheck = { ok: true } | { ok: false; error: string };

/** Counts the attempt in SQL first, then compares the code. */
export async function verifyVisitorCode(
  supabase: SupabaseClient,
  input: { companyId: string; visitorId: string; code: string }
): Promise<CodeCheck> {
  const { data, error } = await supabase.rpc("consume_visitor_otp_attempt", {
    p_company_id: input.companyId,
    p_visitor_id: input.visitorId,
  });
  if (error) throw error;

  const attempt = (data as { otp_id: string; code_hash: string; attempts_left: number }[] | null)?.[0];
  if (!attempt?.code_hash) {
    return { ok: false, error: "This code has expired or was tried too often. Send a new code." };
  }

  const expected = Buffer.from(attempt.code_hash, "hex");
  const actual = Buffer.from(hashVisitorCode(input.companyId, input.code), "hex");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return {
      ok: false,
      error:
        attempt.attempts_left > 0
          ? "The verification code is incorrect."
          : "Too many wrong codes. Send a new code.",
    };
  }

  const { data: claimed, error: claimError } = await supabase
    .from("otp_codes")
    .update({
      verified: true,
      verified_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + VISIT_CODE_TTL_MS).toISOString(),
    })
    .eq("id", attempt.otp_id)
    .not("verified", "is", true)
    .select("id");
  if (claimError) throw claimError;
  return claimed?.length ? { ok: true } : { ok: false, error: "This code was already used." };
}

async function newestCode(supabase: SupabaseClient, companyId: string, visitorId: string) {
  const { data, error } = await supabase
    .from("otp_codes")
    .select("id, purpose, created_at, expires_at")
    .eq("company_id", companyId)
    .eq("visitor_id", visitorId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data as { id: string; purpose: string; created_at: string; expires_at: string } | null;
}

/** When the visitor was last sent a code by SMS, in milliseconds. */
export async function lastSmsCodeAt(
  supabase: SupabaseClient,
  companyId: string,
  visitorId: string
): Promise<number | null> {
  const newest = await newestCode(supabase, companyId, visitorId);
  return newest?.purpose === "sms" ? Date.parse(newest.created_at) : null;
}

/**
 * For a visitor admitted by a scanned pass: their code was not typed at the
 * gate, but must still work for host confirmation and check-out.
 */
export async function acceptCodeWithoutEntry(
  supabase: SupabaseClient,
  companyId: string,
  visitorId: string
): Promise<void> {
  const newest = await newestCode(supabase, companyId, visitorId);
  if (!newest || Date.parse(newest.expires_at) <= Date.now()) return;
  const { error } = await supabase
    .from("otp_codes")
    .update({
      verified: true,
      verified_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + VISIT_CODE_TTL_MS).toISOString(),
    })
    .eq("id", newest.id);
  if (error) throw error;
}

/** Finds the checked-in visit a verified code belongs to. */
export async function findVisitorIdByCode(
  supabase: SupabaseClient,
  companyId: string,
  code: string
): Promise<string | null> {
  const { data, error } = await supabase
    .from("otp_codes")
    .select("visitor_id")
    .eq("company_id", companyId)
    .eq("code_hash", hashVisitorCode(companyId, code))
    .is("verified", true)
    .gt("expires_at", new Date().toISOString())
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data?.visitor_id ?? null;
}

export async function deleteVisitorCodes(
  supabase: SupabaseClient,
  visitorId: string
): Promise<void> {
  const { error } = await supabase.from("otp_codes").delete().eq("visitor_id", visitorId);
  if (error) throw error;
}
