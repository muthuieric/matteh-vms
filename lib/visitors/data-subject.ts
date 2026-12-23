import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiAuthError, requireRequestAuth, type AuthContext } from "@/lib/api-auth";
import { isUuid } from "@/lib/validation";

export const DATA_SUBJECT_COLUMNS =
  "id, company_id, name, status, purpose, host_name, document_type, custom_data, photo_key, visit_date, created_at, checked_in_at, checked_out_at, retention_delete_at, anonymized, anonymized_at, phone_encrypted, id_number_encrypted, vehicle_reg_encrypted, phone_hash, id_number_hash, vehicle_reg_hash";

export type DataSubjectRow = {
  id: string;
  company_id: string;
  name: string;
  status: string;
  purpose: string | null;
  host_name: string | null;
  document_type: string | null;
  /** Sealed; read it with openCustomData. */
  custom_data: unknown;
  photo_key: string | null;
  visit_date: string | null;
  created_at: string;
  checked_in_at: string | null;
  checked_out_at: string | null;
  retention_delete_at: string;
  anonymized: boolean;
  anonymized_at: string | null;
  phone_encrypted: string | null;
  id_number_encrypted: string | null;
  vehicle_reg_encrypted: string | null;
  phone_hash: string | null;
  id_number_hash: string | null;
  vehicle_reg_hash: string | null;
};

/**
 * Data-subject requests are handled by an admin, for one visit at a time. A
 * visit of another company is reported as not found.
 */
export async function requireDataSubjectVisit(
  request: Request,
  visitorId: unknown
): Promise<{ ctx: AuthContext; supabaseAdmin: SupabaseClient; visit: DataSubjectRow }> {
  const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
    roles: ["company_admin", "super_admin"],
    requireCompany: true,
  });
  if (!isUuid(visitorId)) throw new ApiAuthError("visitorId is required.", 400);

  let query = supabaseAdmin.from("visitors").select(DATA_SUBJECT_COLUMNS).eq("id", visitorId);
  if (ctx.role !== "super_admin") query = query.eq("company_id", ctx.companyId!);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiAuthError("Visitor not found.", 404);
  return { ctx, supabaseAdmin, visit: data as DataSubjectRow };
}
