import type { SupabaseClient } from "@supabase/supabase-js";
import { deletePhotos } from "@/lib/storage";

/** Reasons are codes, because they are kept in the audit trail. */
export const ERASURE_REASONS = [
  "data_subject_request",
  "recorded_in_error",
  "consent_withdrawn",
] as const;

export type ErasureReason = (typeof ERASURE_REASONS)[number] | "retention_period_ended";
export type ErasureResult = "erased" | "already_erased" | "still_inside" | "not_found";

/**
 * Erases one visitor: the photo file, then everything personal in the database.
 * If the file cannot be deleted this throws and the record is left complete, so
 * the erasure can be repeated and never reports success with a photo left over.
 */
export async function eraseVisitor(
  supabase: SupabaseClient,
  visitor: { id: string; photo_key: string | null; status: string },
  reason: ErasureReason,
  actor?: { userId: string; role: string }
): Promise<ErasureResult> {
  // Only the retention date may erase a visit that was never checked out (migration 0016).
  if (visitor.status === "checked_in" && reason !== "retention_period_ended") return "still_inside";
  await deletePhotos([visitor.photo_key]);
  const { data, error } = await supabase.rpc("erase_visitor", {
    p_visitor_id: visitor.id,
    p_reason: reason,
    p_actor_id: actor?.userId ?? null,
    p_actor_role: actor?.role ?? "system",
  });
  if (error) throw error;
  return data as ErasureResult;
}
