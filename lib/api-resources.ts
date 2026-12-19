import { SupabaseClient } from "@supabase/supabase-js";
import { ApiAuthError, AuthContext, assertCompanyAccess } from "@/lib/api-auth";

export async function assertResourceCompanyAccess(
  supabase: SupabaseClient,
  ctx: AuthContext,
  resourceType: string,
  resourceId: string
): Promise<string> {
  const tableMap: Record<string, string> = {
    gate: "gates",
    gates: "gates",
    department: "departments",
    departments: "departments",
    host: "hosts",
    hosts: "hosts",
    red_flag: "red_flags",
    red_flags: "red_flags",
    visitor: "visitors",
    visitors: "visitors",
    support_ticket: "support_tickets",
    incident_report: "incident_reports",
  };
  const table = tableMap[resourceType];
  if (!table) throw new ApiAuthError(`Unknown resource type: ${resourceType}`, 400);

  const { data, error } = await supabase
    .from(table)
    .select("company_id")
    .eq("id", resourceId)
    .maybeSingle();

  if (error || !data) {
    throw new ApiAuthError(`${resourceType} not found`, 404);
  }
  assertCompanyAccess(ctx, data.company_id);
  return data.company_id;
}
