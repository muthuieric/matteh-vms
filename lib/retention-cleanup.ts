import type { SupabaseClient } from "@supabase/supabase-js";
import { logAudit } from "@/lib/audit-log";
import { deletePhotos, listPhotosBefore } from "@/lib/storage";
import { eraseVisitor } from "@/lib/visitors/erasure";
import { closeStaleVisits } from "@/lib/visitors/service";

const DAY_MS = 24 * 60 * 60 * 1000;
const SESSION_LOG_DAYS = 90;
const BATCH = 200;

type Step = (supabase: SupabaseClient, deadline: number) => Promise<number>;

export type CleanupResult = {
  counts: Record<string, number>;
  /** Steps that failed. The others still ran; the next run repeats all of them. */
  failed: string[];
};

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

/** Rows whose retention date has passed. */
const eraseExpiredVisitors: Step = async (supabase, deadline) => {
  let erased = 0;
  while (Date.now() < deadline) {
    const { data, error } = await supabase
      .from("visitors")
      .select("id, photo_key, status")
      .eq("anonymized", false)
      .neq("status", "checked_in")
      .lte("retention_delete_at", new Date().toISOString())
      .order("retention_delete_at")
      .limit(BATCH);
    if (error) throw error;

    for (const visitor of data) {
      if (Date.now() >= deadline) break;
      if ((await eraseVisitor(supabase, visitor, "retention_period_ended")) === "erased") erased++;
    }
    if (data.length < BATCH) break;
  }
  return erased;
};

/** Photos have their own, shorter period. The file goes first, then the key. */
const deleteExpiredPhotos: Step = async (supabase, deadline) => {
  let deleted = 0;
  while (Date.now() < deadline) {
    const { data, error } = await supabase.rpc("visitor_photos_due", { p_limit: BATCH });
    if (error) throw error;
    const due = (data ?? []) as { visitor_id: string; photo_key: string }[];
    if (due.length === 0) break;

    await deletePhotos(due.map((row) => row.photo_key));
    const { error: updateError } = await supabase
      .from("visitors")
      .update({ photo_key: null })
      .in(
        "id",
        due.map((row) => row.visitor_id)
      );
    if (updateError) throw updateError;
    deleted += due.length;
    if (due.length < BATCH) break;
  }
  return deleted;
};

/** Photos uploaded for a registration that was never completed. */
const deleteOrphanPhotos: Step = async (supabase, deadline) => {
  let deleted = 0;
  let next: string | undefined;
  do {
    const page = await listPhotosBefore(new Date(Date.now() - DAY_MS), next);
    for (let i = 0; i < page.keys.length; i += BATCH) {
      const { data, error } = await supabase.rpc("unreferenced_photo_keys", {
        p_keys: page.keys.slice(i, i + BATCH),
      });
      if (error) throw error;
      const orphans = (data ?? []) as string[];
      await deletePhotos(orphans);
      deleted += orphans.length;
    }
    next = page.next;
  } while (next && Date.now() < deadline);
  return deleted;
};

const expireRedFlags: Step = async (supabase) => {
  const { count, error } = await supabase
    .from("red_flags")
    .update({ is_active: false }, { count: "exact" })
    .eq("is_active", true)
    .lte("expires_at", new Date().toISOString());
  if (error) throw error;
  return count ?? 0;
};

function deleteOlderThan(table: string, column: string, ageMs: number): Step {
  return async (supabase) => {
    const { count, error } = await supabase
      .from(table)
      .delete({ count: "exact" })
      .lte(column, ago(ageMs));
    if (error) throw error;
    return count ?? 0;
  };
}

const STEPS: Record<string, Step> = {
  // First, so that a visit left open does not escape the steps below.
  closed_visits: (supabase) => closeStaleVisits(supabase),
  erased_visitors: eraseExpiredVisitors,
  photos: deleteExpiredPhotos,
  orphan_photos: deleteOrphanPhotos,
  expired_restrictions: expireRedFlags,
  visitor_codes: deleteOlderThan("otp_codes", "expires_at", 0),
  // These hold an email address and an IP address.
  admin_codes: deleteOlderThan("admin_otp_challenges", "expires_at", DAY_MS),
  admin_sessions: deleteOlderThan("admin_otp_sessions", "expires_at", DAY_MS),
  // Signals for open dashboards; they reload on their own anyway.
  status_signals: deleteOlderThan("visitor_status", "updated_at", 2 * DAY_MS),
  login_history: deleteOlderThan("user_sessions", "created_at", SESSION_LOG_DAYS * DAY_MS),
};

/** The nightly clean-up. Work left when the time is up is done by the next run. */
export async function runRetentionCleanup(
  supabase: SupabaseClient,
  budgetMs: number
): Promise<CleanupResult> {
  const deadline = Date.now() + budgetMs;
  const counts: Record<string, number> = {};
  const failed: string[] = [];

  for (const [name, step] of Object.entries(STEPS)) {
    try {
      counts[name] = await step(supabase, deadline);
    } catch (error) {
      console.error(`[RETENTION FAILURE] ${name}:`, error);
      failed.push(name);
    }
  }

  await logAudit(supabase, {
    actor_role: "system",
    action: failed.length ? "RETENTION_CLEANUP_INCOMPLETE" : "RETENTION_CLEANUP_RUN",
    resource_type: "retention",
    metadata: { ...counts, failed },
  });
  return { counts, failed };
}
