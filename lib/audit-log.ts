import { SupabaseClient } from "@supabase/supabase-js";

export type AuditEntry = {
  company_id?: string | null;
  actor_id?: string | null;
  actor_role?: string | null;
  action: string;
  resource_type?: string | null;
  resource_id?: string | null;
  metadata?: Record<string, unknown>;
};

const DEDUP_WINDOW_MS = 5000;
const recent = new Map<string, number>();

export async function logAudit(
  supabase: SupabaseClient,
  entry: AuditEntry
): Promise<void> {
  const key = `${entry.actor_id || "sys"}:${entry.action}:${
    entry.resource_id || ""
  }`;
  const now = Date.now();
  const last = recent.get(key);
  if (last && now - last < DEDUP_WINDOW_MS) return;
  recent.set(key, now);

  try {
    await supabase.from("audit_logs").insert({
      company_id: entry.company_id || null,
      actor_id: entry.actor_id || null,
      actor_role: entry.actor_role || null,
      action: entry.action,
      resource_type: entry.resource_type || null,
      resource_id: entry.resource_id || null,
      metadata: entry.metadata || {},
    });
  } catch {
    // Audit logging must never break the request
  }
}