import type { SupabaseClient } from "@supabase/supabase-js";
import { hashField } from "@/lib/crypto-fields";
import { normalizeKenyanPhone } from "@/lib/validation";

export type RedFlagMatch = {
  id: string;
  name: string;
  reason: string | null;
  action: string;
};

type FlagRow = RedFlagMatch & {
  expires_at: string | null;
  phone_hash: string | null;
  id_number_hash: string | null;
};

type Identity = {
  name?: string | null;
  phone?: string | null;
  idNumber?: string | null;
  vehicleReg?: string | null;
};

function hashAll(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].map(hashField);
}

// Flags created by earlier releases were hashed as typed, so the common
// spellings are checked as well as the normalized one.
export function phoneHashes(raw: string): string[] {
  const typed = raw.trim();
  if (!typed) return [];
  const normalized = normalizeKenyanPhone(typed);
  return hashAll([normalized, normalized.replace(/^\+/, ""), typed, typed.replace(/\D/g, "")]);
}

export function compactHashes(raw: string): string[] {
  const typed = raw.trim();
  return typed ? hashAll([typed, typed.replace(/\s+/g, "")]) : [];
}

/**
 * Finds the company's active flags for a person. A name alone matches only when
 * no identifier contradicts it. Throws when the check cannot be completed, so
 * callers must refuse entry.
 */
export async function findRedFlags(
  supabase: SupabaseClient,
  companyId: string,
  identity: Identity
): Promise<RedFlagMatch[]> {
  const phones = phoneHashes(identity.phone ?? "");
  const ids = compactHashes(identity.idNumber ?? "");
  const vehicles = compactHashes(identity.vehicleReg ?? "");
  const name = identity.name?.trim() ?? "";
  return queryRedFlags(supabase, companyId, { phones, ids, vehicles, name });
}

/** Same check for a stored visitor, using the hashes on the row. */
export async function queryRedFlags(
  supabase: SupabaseClient,
  companyId: string,
  hashes: { phones: string[]; ids: string[]; vehicles: string[]; name: string }
): Promise<RedFlagMatch[]> {
  const columns = "id, name, reason, action, expires_at, phone_hash, id_number_hash";
  const activeFlags = () =>
    supabase.from("red_flags").select(columns).eq("company_id", companyId).eq("is_active", true);

  const conditions = [
    ...hashes.phones.map((h) => `phone_hash.eq.${h}`),
    ...hashes.ids.map((h) => `id_number_hash.eq.${h}`),
    ...hashes.vehicles.map((h) => `vehicle_reg_hash.eq.${h}`),
  ];

  const [byIdentifier, byName] = await Promise.all([
    conditions.length ? activeFlags().or(conditions.join(",")).limit(50) : null,
    hashes.name
      ? activeFlags().ilike("name", hashes.name.replace(/[\\%_]/g, "\\$&")).limit(50)
      : null,
  ]);
  if (byIdentifier?.error) throw byIdentifier.error;
  if (byName?.error) throw byName.error;

  const nameMatches = ((byName?.data ?? []) as FlagRow[]).filter((flag) => {
    const otherId =
      flag.id_number_hash && hashes.ids.length > 0 && !hashes.ids.includes(flag.id_number_hash);
    const otherPhone =
      flag.phone_hash && hashes.phones.length > 0 && !hashes.phones.includes(flag.phone_hash);
    return !otherId && !otherPhone;
  });

  const now = Date.now();
  const matches = new Map<string, RedFlagMatch>();
  for (const flag of [...((byIdentifier?.data ?? []) as FlagRow[]), ...nameMatches]) {
    if (flag.expires_at && Date.parse(flag.expires_at) <= now) continue;
    matches.set(flag.id, {
      id: flag.id,
      name: flag.name,
      reason: flag.reason,
      action: flag.action || "deny_entry",
    });
  }
  return [...matches.values()];
}

/** Every flag stops entry unless an admin marked it as "note only". */
export function blocksEntry(flags: RedFlagMatch[]): boolean {
  return flags.some((flag) => flag.action !== "flag_only");
}
