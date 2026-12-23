import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptField, openCustomData } from "@/lib/crypto-fields";
import { visitorPhotoUrl } from "@/lib/storage";
import { kenyaDayStart } from "@/lib/visitors/dates";
import { canReceiveSms } from "@/lib/visitors/service";
import type { GateVisitor, VisitStatus } from "@/lib/visitors/types";

export const VISITOR_COLUMNS =
  "id, name, status, document_type, host_id, host_name, host_confirmed, purpose, gate_id, photo_key, custom_data, visit_date, created_at, checked_in_at, checked_out_at, phone_encrypted, id_number_encrypted, vehicle_reg_encrypted";

export type VisitorRow = {
  id: string;
  name: string;
  status: string;
  document_type: string | null;
  host_id: string | null;
  host_name: string | null;
  host_confirmed: boolean | null;
  purpose: string | null;
  gate_id: string | null;
  photo_key: string | null;
  /** Sealed; read it with openCustomData. */
  custom_data: unknown;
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
  const answers = openCustomData(row.custom_data);
  if (!answers) console.error("Visitor answers could not be decrypted:", row.id);
  return {
    id: row.id,
    name: row.name,
    status: (row.status === "auto_checked_out" ? "checked_out" : row.status) as VisitStatus,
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
    custom_data: answers ?? {},
    visit_date: row.visit_date,
    created_at: row.created_at,
    checked_in_at: row.checked_in_at,
    checked_out_at: row.checked_out_at,
  };
}

/** Rows for signed-in staff, each with the name of its gate. */
export async function withGateNames(
  supabase: SupabaseClient,
  companyId: string,
  rows: VisitorRow[]
): Promise<GateVisitor[]> {
  const [visitors, gates] = await Promise.all([
    Promise.all(rows.map(toGateVisitor)),
    supabase.from("gates").select("id, name").eq("company_id", companyId),
  ]);
  // The list is still useful without the names, so this does not fail it.
  if (gates.error) console.error("Gate names could not be loaded:", gates.error);
  const names = new Map((gates.data ?? []).map((gate) => [gate.id, gate.name as string]));
  return visitors.map((visitor) => ({
    ...visitor,
    gate_name: visitor.gate_id ? (names.get(visitor.gate_id) ?? null) : null,
  }));
}

/**
 * PostgREST filter for a waiting visitor: registered today, Kenyan time, and not let in yet.
 * The gate list and the admin dashboard's count both use it, so they cannot disagree.
 */
export function waitingToday(): string {
  return `and(status.eq.pending,created_at.gte.${kenyaDayStart().toISOString()})`;
}

/**
 * Visitors a gate has to deal with: registered today and waiting, or inside since any
 * day, because only a check-out closes a visit. It makes no difference whether the guard
 * or the visitor filled in the form.
 * A guard assigned to a gate sees that gate plus visits without a gate.
 */
export async function listGateVisitors(
  supabase: SupabaseClient,
  companyId: string,
  gateId: string | null
): Promise<GateVisitor[]> {
  let query = supabase
    .from("visitors")
    .select(VISITOR_COLUMNS)
    .eq("company_id", companyId)
    .or(`status.eq.checked_in,${waitingToday()}`)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (gateId) query = query.or(`gate_id.eq.${gateId},gate_id.is.null`);

  const { data, error } = await query;
  if (error) throw error;
  return withGateNames(supabase, companyId, (data ?? []) as VisitorRow[]);
}
