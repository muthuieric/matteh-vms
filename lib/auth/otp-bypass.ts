import type { SupabaseClient } from "@supabase/supabase-js";
import { logAudit } from "@/lib/audit-log";

export const OTP_DISABLED_WARNING =
  "[SECURITY ALERT] ADMIN_EMAIL_OTP_ENABLED is off: company admins and super admins sign in " +
  "with a password only. This is a break-glass setting. Turn it back on and redeploy " +
  "(docs/runbooks/admin-otp-break-glass.md).";

const reportedSessions = new Set<string>();

/** Logs and audits each admin session that works while the email code is switched off. */
export async function reportOtpBypass(
  supabaseAdmin: SupabaseClient,
  actor: { userId: string; role: string; companyId: string | null; sessionId: string | null }
): Promise<void> {
  const key = `${actor.userId}:${actor.sessionId ?? ""}`;
  if (reportedSessions.has(key)) return;
  if (reportedSessions.size > 5000) reportedSessions.clear();
  reportedSessions.add(key);

  console.error(OTP_DISABLED_WARNING, { userId: actor.userId, role: actor.role });
  await logAudit(supabaseAdmin, {
    company_id: actor.companyId,
    actor_id: actor.userId,
    actor_role: actor.role,
    action: "ADMIN_OTP_BYPASSED",
    resource_type: "security",
    metadata: { reason: "ADMIN_EMAIL_OTP_ENABLED=false" },
  });
}
