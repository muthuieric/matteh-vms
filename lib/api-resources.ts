import { SupabaseClient } from "@supabase/supabase-js";
import { AuthContext, assertCompanyAccess } from "@/lib/api-auth";

export async function assertResourceCompanyAccess(
  supabase: SupabaseClient,
  ctx: AuthContext,
  resourceType: string,
  resourceId: string
): Promise<string> {
  const tableMap: Record<string, string> = {
    gate: "gates",
    department: "departments",
    host: "hosts",
    red_flag: "red_flags",
    visitor: "visitors",
  };
  const table = tableMap[resourceType];
  if (!table) throw new Error(`Unknown resource type: ${resourceType}`);

  const { data, error } = await supabase
    .from(table)
    .select("company_id")
    .eq("id", resourceId)
    .single();

  if (error || !data) throw new Error(`${resourceType} not found`);
  assertCompanyAccess(ctx, data.company_id);
  return data.company_id;
}