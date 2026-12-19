import { SupabaseClient } from "@supabase/supabase-js";
import { decryptOrLegacy } from "@/lib/crypto-fields";

export type GuardFilters = {
  companyId: string;
  gateId?: string | null;
  status?: string | null;
  search?: string | null;
};

export type GuardVisitor = {
  id: string;
  company_id: string;
  name: string;
  phone: string;
  id_number: string;
  document_type: string;
  vehicle_reg: string;
  status: string;
  host_name: string | null;
  host_confirmed: boolean;
  purpose: string | null;
  created_at: string;
  checked_in_at: string | null;
  checked_out_at: string | null;
  gate_id: string | null;
  photo_url: string | null;
  custom_data?: Record<string, string>;
};

export function kenyaDayBounds(): { start: string; end: string } {
  const now = new Date();
  const offset = 3 * 60; // EAT = UTC+3
  const local = new Date(now.getTime() + offset * 60000);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  const d = local.getUTCDate();
  const start = new Date(Date.UTC(y, m, d, -offset, 0, 0));
  const end = new Date(Date.UTC(y, m, d + 1, -offset, 0, 0));
  return { start: start.toISOString(), end: end.toISOString() };
}

export async function fetchGuardVisitors(
  supabase: SupabaseClient,
  filters: GuardFilters
): Promise<GuardVisitor[]> {
  const { start, end } = kenyaDayBounds();
  let query = supabase
    .from("visitors")
    .select(
      "id, company_id, name, phone, id_number, document_type, vehicle_reg, status, host_name, host_confirmed, purpose, created_at, checked_in_at, checked_out_at, gate_id, photo_url, custom_data, phone_encrypted, id_number_encrypted, vehicle_reg_encrypted"
    )
    .eq("company_id", filters.companyId)
    .gte("created_at", start)
    .lt("created_at", end)
    .order("created_at", { ascending: false });

  if (filters.gateId) query = query.eq("gate_id", filters.gateId);
  if (filters.status) {
    query = query.eq("status", filters.status);
  } else {
    query = query.in("status", ["pending", "checked_in"]);
  }

  const { data, error } = await query;
  if (error) throw error;

  type RawRow = {
    id: string;
    company_id: string;
    name: string;
    phone: string | null;
    id_number: string | null;
    document_type: string | null;
    vehicle_reg: string | null;
    status: string;
    host_name: string | null;
    host_confirmed: boolean | null;
    purpose: string | null;
    created_at: string;
    checked_in_at: string | null;
    checked_out_at: string | null;
    gate_id: string | null;
    photo_url: string | null;
    custom_data: Record<string, string> | null;
    phone_encrypted: string | null;
    id_number_encrypted: string | null;
    vehicle_reg_encrypted: string | null;
  };

  const rows = (data || []) as RawRow[];

  const hydrated = rows.map((v) => ({
    id: v.id,
    company_id: v.company_id,
    name: v.name,
    phone: decryptOrLegacy(v.phone_encrypted, v.phone),
    id_number: decryptOrLegacy(v.id_number_encrypted, v.id_number),
    document_type: v.document_type || "National ID",
    vehicle_reg: decryptOrLegacy(v.vehicle_reg_encrypted, v.vehicle_reg),
    status: v.status,
    host_name: v.host_name,
    host_confirmed: Boolean(v.host_confirmed),
    purpose: v.purpose,
    created_at: v.created_at,
    checked_in_at: v.checked_in_at,
    checked_out_at: v.checked_out_at,
    gate_id: v.gate_id,
    photo_url: v.photo_url,
    custom_data: v.custom_data || {},
  }));

  if (filters.search) {
    const term = filters.search.toLowerCase();
    return hydrated.filter(
      (v) =>
        v.name.toLowerCase().includes(term) ||
        v.phone.includes(filters.search!) ||
        v.id_number.includes(filters.search!) ||
        (v.host_name || "").toLowerCase().includes(term) ||
        v.vehicle_reg.toLowerCase().includes(term) ||
        (v.purpose || "").toLowerCase().includes(term)
    );
  }

  return hydrated;
}
