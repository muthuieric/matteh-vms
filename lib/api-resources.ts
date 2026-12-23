import { SupabaseClient } from "@supabase/supabase-js";
import { isUuid } from "@/lib/validation";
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

  if (error) throw error;
  if (!data) {
    throw new ApiAuthError(`${resourceType} not found`, 404);
  }
  assertCompanyAccess(ctx, data.company_id);
  return data.company_id;
}

/**
 * Checks an optional reference to another record. A record that is missing and
 * a record of another company are both reported as 404.
 */
export async function assertBelongsToCompany(
  supabase: SupabaseClient,
  table: "visitors" | "gates" | "hosts" | "departments",
  id: unknown,
  companyId: string,
  label: string
): Promise<void> {
  if (id === null || id === undefined || id === "") return;
  if (!isUuid(id)) throw new ApiAuthError(`${label} not found.`, 404);

  const { data, error } = await supabase
    .from(table)
    .select("id")
    .eq("id", id)
    .eq("company_id", companyId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiAuthError(`${label} not found.`, 404);
}
