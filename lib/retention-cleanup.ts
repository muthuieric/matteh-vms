import { SupabaseClient } from "@supabase/supabase-js";
import { encryptField, hashField, last4 } from "@/lib/crypto-fields";
import { logAudit } from "@/lib/audit-log";

export async function anonymizeVisitor(
  supabase: SupabaseClient,
  visitorId: string
): Promise<void> {
  const nowIso = new Date().toISOString();
  const basePayload = {
    name: "Anonymized Visitor",
    phone: null,
    id_number: null,
    vehicle_reg: null,
    phone_encrypted: null,
    id_number_encrypted: null,
    vehicle_reg_encrypted: null,
    phone_hash: null,
    id_number_hash: null,
    vehicle_reg_hash: null,
    phone_last4: null,
    id_number_last4: null,
    vehicle_reg_last4: null,
    photo_url: null,
    custom_data: {},
    otp_code: null,
    pass_token: null,
    pass_code: null,
    anonymized: true,
    anonymized_at: nowIso,
  };

  const { error } = await supabase
    .from("visitors")
    .update(basePayload)
    .eq("id", visitorId);

  // Fallback if anonymized_at column has not been migrated yet
  if (error) {
    const { anonymized_at: _omit, ...compatPayload } = basePayload;
    void _omit;
    await supabase.from("visitors").update(compatPayload).eq("id", visitorId);
  }
}

export async function runRetentionCleanup(
  supabase: SupabaseClient,
  companyId?: string
): Promise<{
  anonymized: number;
  photos: number;
  redFlags: number;
  expiredOtps: number;
  expiredPasses: number;
  oldSessions: number;
}> {
  const now = new Date().toISOString();
  let anonymized = 0;
  let photos = 0;
  let redFlags = 0;
  let expiredOtps = 0;
  let expiredPasses = 0;
  let oldSessions = 0;

  // 1. Anonymize expired visitor PII (batch in loops up to 1000 per run)
  for (let batch = 0; batch < 5; batch++) {
    let expiredQuery = supabase
      .from("visitors")
      .select("id")
      .lte("retention_delete_at", now)
      .eq("anonymized", false)
      .limit(200);
    if (companyId) expiredQuery = expiredQuery.eq("company_id", companyId);

    const { data: expired } = await expiredQuery;
    if (!expired || expired.length === 0) break;

    for (const v of expired) {
      await anonymizeVisitor(supabase, v.id);
      anonymized++;
    }
    if (expired.length < 200) break;
  }

  // 2. Remove old visitor photos respecting each company's photo_delete_after setting
  let companiesQuery = supabase.from("companies").select("id, photo_delete_after");
  if (companyId) companiesQuery = companiesQuery.eq("id", companyId);
  const { data: companies } = await companiesQuery;

  for (const company of companies || []) {
    const photoDays = Math.max(1, Number(company.photo_delete_after ?? 7));
    const cutoff = new Date(Date.now() - photoDays * 24 * 60 * 60 * 1000).toISOString();
    const { data: cleared } = await supabase
      .from("visitors")
      .update({ photo_url: null })
      .eq("company_id", company.id)
      .not("photo_url", "is", null)
      .lte("created_at", cutoff)
      .select("id");
    photos += (cleared || []).length;
  }

  // 3. Expire red flags
  let flagsQuery = supabase
    .from("red_flags")
    .update({ is_active: false })
    .eq("is_active", true)
    .lte("expires_at", now);
  if (companyId) flagsQuery = flagsQuery.eq("company_id", companyId);
  const { data: flags } = await flagsQuery.select("id");
  redFlags = (flags || []).length;

  // 4. Purge expired OTP codes and old visitor passes (data minimization)
  let otpQuery = supabase.from("otp_codes").delete().lte("expires_at", now);
  if (companyId) otpQuery = otpQuery.eq("company_id", companyId);
  const { data: otps } = await otpQuery.select("id");
  expiredOtps = (otps || []).length;

  let passQuery = supabase
    .from("visitor_passes")
    .update({ status: "expired" })
    .eq("status", "pending")
    .lte("expires_at", now);
  if (companyId) passQuery = passQuery.eq("company_id", companyId);
  const { data: passes } = await passQuery.select("id");
  expiredPasses = (passes || []).length;

  // 5. Purge session telemetry older than 90 days (global cleanup only)
  if (!companyId) {
    const sessionCutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const { data: sessions } = await supabase
      .from("user_sessions")
      .delete()
      .lte("created_at", sessionCutoff)
      .select("id");
    oldSessions = (sessions || []).length;
  }

  await logAudit(supabase, {
    company_id: companyId || null,
    actor_role: "system",
    action: "RETENTION_CLEANUP_RUN",
    resource_type: "retention",
    metadata: {
      anonymized,
      photos,
      redFlags,
      expiredOtps,
      expiredPasses,
      oldSessions,
    },
  });

  return { anonymized, photos, redFlags, expiredOtps, expiredPasses, oldSessions };
}

export function computeRetentionDate(
  createdAt: Date,
  deleteAfterDays: number
): string {
  const d = new Date(createdAt);
  d.setDate(d.getDate() + Math.max(1, deleteAfterDays));
  return d.toISOString();
}

export { encryptField, hashField, last4 };
