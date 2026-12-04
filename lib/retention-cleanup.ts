import { SupabaseClient } from "@supabase/supabase-js";
import { encryptField, hashField, last4 } from "@/lib/crypto-fields";

export async function anonymizeVisitor(
  supabase: SupabaseClient,
  visitorId: string
): Promise<void> {
  const scrub = (v: string | null) =>
    v ? encryptField("") || "" : "";
  await supabase
    .from("visitors")
    .update({
      phone: scrub(null),
      id_number: scrub(null),
      vehicle_reg: scrub(null),
      photo_url: null,
      custom_data: {},
      anonymized: true,
    })
    .eq("id", visitorId);
}

export async function runRetentionCleanup(
  supabase: SupabaseClient
): Promise<{ anonymized: number; photos: number; redFlags: number }> {
  const now = new Date().toISOString();
  let anonymized = 0;
  let photos = 0;
  let redFlags = 0;

  // 1. Anonymize expired visitor PII
  const { data: expired } = await supabase
    .from("visitors")
    .select("id")
    .lte("retention_delete_at", now)
    .eq("anonymized", false)
    .limit(200);
  for (const v of expired || []) {
    await anonymizeVisitor(supabase, v.id);
    anonymized++;
  }

  // 2. Remove old photos (> photo_delete_after days)
  const photoCutoff = new Date(
    Date.now() - 7 * 24 * 60 * 60 * 1000
  ).toISOString();
  const { data: oldPhotos } = await supabase
    .from("visitors")
    .select("id")
    .not("photo_url", "is", null)
    .lte("created_at", photoCutoff)
    .limit(200);
  for (const v of oldPhotos || []) {
    await supabase
      .from("visitors")
      .update({ photo_url: null })
      .eq("id", v.id);
    photos++;
  }

  // 3. Expire red flags
  const { data: flags } = await supabase
    .from("red_flags")
    .update({ is_active: false })
    .eq("is_active", true)
    .lte("expires_at", now)
    .select("id");
  redFlags = (flags || []).length;

  return { anonymized, photos, redFlags };
}

export function computeRetentionDate(
  createdAt: Date,
  deleteAfterDays: number
): string {
  const d = new Date(createdAt);
  d.setDate(d.getDate() + deleteAfterDays);
  return d.toISOString();
}

export { encryptField, hashField, last4 };