import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiAuthError } from "@/lib/api-auth";
import { companyLock } from "@/lib/company-access";

export type CustomField = { id: string; label: string };

export type CompanyRules = {
  name: string;
  requirePhoto: boolean;
  askPhone: boolean;
  askId: boolean;
  askHost: boolean;
  askPurpose: boolean;
  askVehicle: boolean;
  customFields: CustomField[];
};

/** Loads what a visitor form needs. Refuses closed and hard-locked companies. */
export async function loadCompanyRules(
  supabase: SupabaseClient,
  companyId: string
): Promise<CompanyRules> {
  const { data: company, error } = await supabase
    .from("companies")
    .select(
      "name, is_locked, hard_locked, subscription_status, require_photo, ask_phone, ask_id, ask_host, ask_purpose, ask_vehicle, custom_fields"
    )
    .eq("id", companyId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  if (!company) throw new ApiAuthError("Company not found.", 404);
  // In a soft lock the gates keep working.
  if (companyLock(company) === "hard") {
    throw new ApiAuthError("Visitor registration is paused for this building.", 423);
  }

  const fields = Array.isArray(company.custom_fields)
    ? (company.custom_fields as { id?: unknown; label?: unknown; active?: unknown }[])
    : [];
  return {
    name: company.name,
    requirePhoto: Boolean(company.require_photo),
    askPhone: company.ask_phone !== false,
    askId: company.ask_id !== false,
    askHost: Boolean(company.ask_host),
    askPurpose: Boolean(company.ask_purpose),
    askVehicle: Boolean(company.ask_vehicle),
    customFields: fields
      .filter((field) => field.active && field.id)
      .map((field) => ({ id: String(field.id), label: String(field.label ?? "") })),
  };
}
