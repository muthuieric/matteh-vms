import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptField } from "@/lib/crypto-fields";
import { visitorPhotoUrl } from "@/lib/storage";
import { kenyaDayStart, kenyaToday } from "@/lib/visitors/dates";
import { canReceiveSms } from "@/lib/visitors/service";
import type { GateVisitor } from "@/lib/visitors/types";

export const VISITOR_COLUMNS =
  "id, name, status, document_type, host_id, host_name, host_confirmed, purpose, gate_id, photo_key, custom_data, visit_date, created_at, checked_in_at, checked_out_at, phone_encrypted, id_number_encrypted, vehicle_reg_encrypted";

export type VisitorRow = {
  id: string;
  name: string;
  status: GateVisitor["status"];
  document_type: string | null;
  host_id: string | null;
  host_name: string | null;
  host_confirmed: boolean | null;
  purpose: string | null;
  gate_id: string | null;
  photo_key: string | null;
  custom_data: Record<string, string> | null;
  visit_date: string | null;
  created_at: string;
  checked_in_at: string | null;
  checked_out_at: string | null;
  phone_encrypted: string | null;
  id_number_encrypted: string | null;
  vehicle_reg_encrypted: string | null;
};

/** Decrypts a row for signed-in staff and adds a short-lived photo link. */
export async function toGateVisitor(row: VisitorRow): Promise<GateVisitor> {
  const phone = decryptField(row.phone_encrypted || "");
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    phone: phone || null,
    can_receive_code: canReceiveSms(phone),
    id_number: decryptField(row.id_number_encrypted || "") || null,
    vehicle_reg: decryptField(row.vehicle_reg_encrypted || "") || null,
    document_type: row.document_type,
    host_name: row.host_name,
    host_confirmed: Boolean(row.host_confirmed),
    purpose: row.purpose,
    gate_id: row.gate_id,
    photo_url: await visitorPhotoUrl(row.photo_key).catch((error: unknown) => {
      console.error("Photo link could not be created:", error);
      return null;
    }),
    custom_data: row.custom_data ?? {},
    visit_date: row.visit_date,
    created_at: row.created_at,
    checked_in_at: row.checked_in_at,
    checked_out_at: row.checked_out_at,
  };
}

export async function getGateVisitor(
  supabase: SupabaseClient,
  companyId: string,
  visitorId: string
): Promise<GateVisitor> {
  const { data, error } = await supabase
    .from("visitors")
    .select(VISITOR_COLUMNS)
    .eq("id", visitorId)
    .eq("company_id", companyId)
    .single();
  if (error) throw error;
  return toGateVisitor(data as VisitorRow);
}

/**
 * Visitors a gate has to deal with today: waiting, inside, and booked for today.
 * A guard assigned to a gate sees that gate plus visits without a gate.
 */
export async function listGateVisitors(
  supabase: SupabaseClient,
  companyId: string,
  gateId: string | null
): Promise<GateVisitor[]> {
  const today = kenyaDayStart().toISOString();
  let query = supabase
    .from("visitors")
    .select(VISITOR_COLUMNS)
    .eq("company_id", companyId)
    .or(
      [
        "status.eq.checked_in",
        `and(status.eq.pending,created_at.gte.${today})`,
        `and(status.eq.pre_registered,or(visit_date.eq.${kenyaToday()},visit_date.is.null))`,
      ].join(",")
    )
    .order("created_at", { ascending: false })
    .limit(1000);
  if (gateId) query = query.or(`gate_id.eq.${gateId},gate_id.is.null`);

  const { data, error } = await query;
  if (error) throw error;
  return Promise.all(((data ?? []) as VisitorRow[]).map(toGateVisitor));
}
