import { SupabaseClient } from "@supabase/supabase-js";
import { decryptField } from "@/lib/crypto-fields";

export type GuardFilters = {
  companyId: string;
  gateId?: string | null;
  status?: string | null;
  search?: string | null;
};

export type GuardVisitor = {
  id: string;
  name: string;
  phone: string;
  id_number: string;
  vehicle_reg: string;
  status: string;
  host_name: string | null;
  purpose: string | null;
  created_at: string;
  checked_in_at: string | null;
  checked_out_at: string | null;
  gate_id: string | null;
  photo_url: string | null;
};

function kenyaDayBounds(): { start: string; end: string } {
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
      "id, name, phone, id_number, vehicle_reg, status, host_name, purpose, created_at, checked_in_at, checked_out_at, gate_id, photo_url, phone_encrypted, id_number_encrypted, vehicle_reg_encrypted"
    )
    .eq("company_id", filters.companyId)
    .gte("created_at", start)
    .lt("created_at", end);

  if (filters.gateId) query = query.eq("gate_id", filters.gateId);
  if (filters.status) query = query.eq("status", filters.status);

  const { data, error } = await query;
  if (error) throw error;

  type RawRow = {
    id: string;
    name: string;
    phone: string | null;
    id_number: string | null;
    vehicle_reg: string | null;
    status: string;
    host_name: string | null;
    purpose: string | null;
    created_at: string;
    checked_in_at: string | null;
    checked_out_at: string | null;
    gate_id: string | null;
    photo_url: string | null;
    phone_encrypted: string | null;
    id_number_encrypted: string | null;
    vehicle_reg_encrypted: string | null;
  };

  let rows = (data || []) as RawRow[];

  if (filters.search) {
    const term = filters.search.toLowerCase();
    rows = rows.filter(
      (v) =>
        (v.name || "").toLowerCase().includes(term) ||
        (v.host_name || "").toLowerCase().includes(term) ||
        (v.purpose || "").toLowerCase().includes(term)
    );
  }

  return rows.map((v) => ({
    id: v.id,
    name: v.name,
    phone: v.phone_encrypted ? decryptField(v.phone_encrypted) : v.phone || "",
    id_number: v.id_number_encrypted
      ? decryptField(v.id_number_encrypted)
      : v.id_number || "",
    vehicle_reg: v.vehicle_reg_encrypted
      ? decryptField(v.vehicle_reg_encrypted)
      : v.vehicle_reg || "",
    status: v.status,
    host_name: v.host_name,
    purpose: v.purpose,
    created_at: v.created_at,
    checked_in_at: v.checked_in_at,
    checked_out_at: v.checked_out_at,
    gate_id: v.gate_id,
    photo_url: v.photo_url,
  }));
}