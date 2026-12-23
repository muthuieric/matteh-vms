// "pre_registered" is left out on purpose: a database whose visit_status type is older than
// migration 0001 does not have it, and rejects any query that names it. Visits that an earlier
// release closed by itself are stored as "auto_checked_out"; staff see them as checked out.
export type VisitStatus =
  | "pending"
  | "checked_in"
  | "checked_out"
  | "denied";

/** Shortest time between two SMS codes for one visitor. */
export const RESEND_COOLDOWN_SECONDS = 15;

/** Required details the guard must add before a waiting visitor may enter. */
export type MissingDetail = "idNumber" | "photo" | "host";

/** A visitor as signed-in staff see it. */
export type GateVisitor = {
  id: string;
  name: string;
  status: VisitStatus;
  phone: string | null;
  /** False when the visitor has no phone our SMS provider can reach. */
  can_receive_code: boolean;
  id_number: string | null;
  vehicle_reg: string | null;
  document_type: string | null;
  host_name: string | null;
  host_confirmed: boolean;
  purpose: string | null;
  gate_id: string | null;
  /** Only in the lists of the guard and the company admin. */
  gate_name?: string | null;
  /** Expires after 15 minutes. */
  photo_url: string | null;
  custom_data: Record<string, string>;
  visit_date: string | null;
  created_at: string;
  checked_in_at: string | null;
  checked_out_at: string | null;
};

export type PublicCompanyConfig = {
  rules: {
    name: string;
    requirePhoto: boolean;
    askPhone: boolean;
    askId: boolean;
    askHost: boolean;
    askPurpose: boolean;
    askVehicle: boolean;
    customFields: { id: string; label: string }[];
  };
  departments: { id: string; name: string }[];
  hosts: { id: string; name: string; department_id: string }[];
  token: string;
};
