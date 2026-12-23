// Encrypts and hashes identifiers that older releases stored as plain text, and
// turns old signed photo links into object keys. It never removes the plain
// text: migration 0014 does that, and refuses while anything is unconverted.
//
//   node --env-file=<file> scripts/backfill-visitor-privacy.mjs            counts only
//   node --env-file=<file> scripts/backfill-visitor-privacy.mjs --apply    writes
//
// Needs Node 23.6 or newer. The file must hold NEXT_PUBLIC_SUPABASE_URL,
// SUPABASE_SERVICE_ROLE_KEY and the SAME FIELD_ENCRYPTION_KEY and FIELD_HASH_SALT
// as the application. Safe to repeat. Output holds counts, never personal data.
import { createClient } from "@supabase/supabase-js";
import { decryptField, encryptField, hashField, last4 } from "../lib/crypto-fields.ts";
import { normalizeKenyanPhone } from "../lib/validation.ts";

const APPLY = process.argv.includes("--apply");
const PAGE = 500;
const PARALLEL = 10;

for (const name of [
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "FIELD_ENCRYPTION_KEY",
  "FIELD_HASH_SALT",
]) {
  if (!process.env[name]) throw new Error(`${name} is not set.`);
}
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

// The same spellings the application stores (lib/visitors/service.ts, red-flags route).
const canonical = {
  phone: (value) => normalizeKenyanPhone(value),
  id_number: (value) => value.trim(),
  vehicle_reg: (value) => value.toUpperCase().replace(/\s+/g, ""),
};
const FIELDS = Object.keys(canonical);

/** Columns to write for one row. Throws when an existing value cannot be decrypted. */
function missingCopies(row, { last4: withLast4, rehash }) {
  const changes = {};
  for (const field of FIELDS) {
    const encrypted = row[`${field}_encrypted`];
    const plain = row[field]?.trim() || (encrypted ? decryptField(encrypted) : "");
    if (encrypted && !decryptField(encrypted)) {
      throw new Error(`${field} was encrypted with a different FIELD_ENCRYPTION_KEY`);
    }
    if (!plain) continue;

    let value = canonical[field](plain);
    // Restrictions are matched without spaces.
    if (rehash) value = value.replace(/\s+/g, "");
    if (!encrypted) changes[`${field}_encrypted`] = encryptField(value);
    if (!row[`${field}_hash`] || (rehash && row[`${field}_hash`] !== hashField(value))) {
      changes[`${field}_hash`] = hashField(value);
    }
    if (withLast4 && row[`${field}_last4`] == null) changes[`${field}_last4`] = last4(value);
  }
  return changes;
}

/** visitor-photos/<company>/<file> from an old signed link of the same company. */
function photoKey(row) {
  if (row.photo_key || !row.photo_url) return null;
  const match = /visitor-photos\/[0-9a-f-]{36}\/[\w-]+\.(?:jpg|png|webp)/i.exec(
    decodeURIComponent(row.photo_url)
  );
  return match?.[0].startsWith(`visitor-photos/${row.company_id}/`) ? match[0] : null;
}

async function backfill(table, columns, changesFor) {
  const counts = { read: 0, changed: 0, failed: 0 };
  let after = "00000000-0000-0000-0000-000000000000";
  for (;;) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .gt("id", after)
      .order("id")
      .limit(PAGE);
    if (error) throw new Error(`${table}: ${error.message}`);
    if (data.length === 0) break;
    after = data[data.length - 1].id;
    counts.read += data.length;

    for (let i = 0; i < data.length; i += PARALLEL) {
      await Promise.all(
        data.slice(i, i + PARALLEL).map(async (row) => {
          try {
            const changes = changesFor(row);
            if (Object.keys(changes).length === 0) return;
            if (APPLY) {
              const { error: updateError } = await supabase
                .from(table)
                .update(changes)
                .eq("id", row.id);
              if (updateError) throw new Error(updateError.message);
            }
            counts.changed++;
          } catch (rowError) {
            counts.failed++;
            console.error(`${table} ${row.id}: ${rowError.message}`);
          }
        })
      );
    }
  }
  console.log(
    `${table}: ${counts.read} read, ${counts.changed} ${APPLY ? "updated" : "to update"}, ${counts.failed} failed`
  );
  return counts.failed;
}

const copies = FIELDS.flatMap((field) => [field, `${field}_encrypted`, `${field}_hash`]).join(", ");
console.log(`Database: ${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host}`);
console.log(APPLY ? "Writing changes." : "Counting only. Add --apply to write.");

let failed = await backfill(
  "visitors",
  `id, company_id, anonymized, photo_url, photo_key, ${copies}, ${FIELDS.map((f) => `${f}_last4`).join(", ")}`,
  (row) => {
    if (row.anonymized) return {};
    const key = photoKey(row);
    return { ...missingCopies(row, { last4: true }), ...(key ? { photo_key: key } : {}) };
  }
);
failed += await backfill("red_flags", `id, ${copies}`, (row) =>
  missingCopies(row, { rehash: true })
);
process.exitCode = failed ? 1 : 0;
