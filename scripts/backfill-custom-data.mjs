// Encrypts visitors' answers to custom questions that were stored as plain text.
//
//   node --env-file=<file> scripts/backfill-custom-data.mjs            counts only
//   node --env-file=<file> scripts/backfill-custom-data.mjs --apply    writes
//
// Run it AFTER the release that reads encrypted answers is live: older releases show the
// encrypted text instead of the answers. Take a database backup first. The file must hold
// NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and the SAME FIELD_ENCRYPTION_KEY as
// the application. Needs Node 23.6 or newer. Safe to repeat. Output holds ids and counts,
// never answers.
import { createClient } from "@supabase/supabase-js";
import { isDeepStrictEqual } from "node:util";
import { isSealedCustomData, openCustomData, sealCustomData } from "../lib/crypto-fields.ts";

const APPLY = process.argv.includes("--apply");
const PAGE = 500;

for (const name of [
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "FIELD_ENCRYPTION_KEY",
]) {
  if (!process.env[name]) throw new Error(`${name} is not set.`);
}
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

console.log(`Database: ${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host}`);
console.log(APPLY ? "Writing changes." : "Counting only. Add --apply to write.");

const counts = { read: 0, plain: 0, updated: 0, skipped: 0, failed: 0 };
let after = "00000000-0000-0000-0000-000000000000";
for (;;) {
  const { data, error } = await supabase
    .from("visitors")
    .select("id, custom_data")
    .eq("anonymized", false)
    .gt("id", after)
    .order("id")
    .limit(PAGE);
  if (error) throw new Error(error.message);
  if (data.length === 0) break;
  after = data[data.length - 1].id;
  counts.read += data.length;

  for (const row of data) {
    try {
      const stored = row.custom_data;
      if (isSealedCustomData(stored)) {
        // Written by the application with another key: stop before mixing two keys.
        if (!openCustomData(stored)) throw new Error("encrypted with a different FIELD_ENCRYPTION_KEY");
        continue;
      }
      if (!stored || Object.keys(stored).length === 0) continue;
      if (typeof stored !== "object" || Array.isArray(stored)) throw new Error("unexpected format");
      counts.plain++;

      const sealed = sealCustomData(stored);
      if (!isDeepStrictEqual(openCustomData(sealed), stored)) throw new Error("check failed");
      if (!APPLY) continue;
      // An erasure that happened since the read wins.
      const { data: updated, error: updateError } = await supabase
        .from("visitors")
        .update({ custom_data: sealed })
        .eq("id", row.id)
        .eq("anonymized", false)
        .select("id");
      if (updateError) throw new Error(updateError.message);
      if (updated.length) counts.updated++;
      else counts.skipped++;
    } catch (rowError) {
      counts.failed++;
      console.error(`visitor ${row.id}: ${rowError.message}`);
    }
  }
}
console.log(
  `${counts.read} read, ${counts.plain} in plain text, ${counts.updated} encrypted, ${counts.skipped} erased meanwhile, ${counts.failed} failed`
);
process.exitCode = counts.failed ? 1 : 0;
