import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiAuthError } from "@/lib/api-auth";

/**
 * metadata may hold ids, hashes, codes and counts only. Never put a name, phone
 * number, email address or free text in it: the table cannot be edited later.
 */
export type AuditEntry = {
  company_id?: string | null;
  actor_id?: string | null;
  actor_role?: string | null;
  action: string;
  resource_type?: string | null;
  resource_id?: string | null;
  metadata?: Record<string, unknown>;
};

async function insertAudit(supabase: SupabaseClient, entry: AuditEntry): Promise<unknown> {
  try {
    const { error } = await supabase.from("audit_logs").insert({
      company_id: entry.company_id ?? null,
      actor_id: entry.actor_id ?? null,
      actor_role: entry.actor_role ?? null,
      action: entry.action,
      resource_type: entry.resource_type ?? null,
      resource_id: entry.resource_id ?? null,
      metadata: entry.metadata ?? {},
    });
    return error;
  } catch (error) {
    return error;
  }
}

/** Records something that has happened. A failure is logged but does not undo it. */
export async function logAudit(supabase: SupabaseClient, entry: AuditEntry): Promise<void> {
  const error = await insertAudit(supabase, entry);
  if (error) console.error(`[AUDIT FAILURE] ${entry.action} was not recorded:`, error);
}

/**
 * Records a billing, access, role or erasure change. Call it BEFORE making the
 * change: when the row cannot be written this throws and the change must not
 * happen. A row therefore means the change was authorised and attempted.
 */
export async function requireAudit(supabase: SupabaseClient, entry: AuditEntry): Promise<void> {
  const error = await insertAudit(supabase, entry);
  if (!error) return;
  console.error(`[AUDIT FAILURE] ${entry.action} was refused because it was not recorded:`, error);
  throw new ApiAuthError("This action could not be recorded, so it was not carried out.", 503);
}
