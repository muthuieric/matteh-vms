# Supabase migrations

Run each file **once, in numeric order**. Record which files have been applied to each
database. Do not re-run old files.

| File | Purpose |
| --- | --- |
| `0000_base_tables.sql` | Tables that were first made in the dashboard. New databases only; a no-op elsewhere. |
| `0001_supabase_migration.sql` | Enums, feature tables, columns, indexes, first RLS policies, Realtime. |
| `0002_supabase_fix_linter.sql` | Foreign-key indexes, function grants, scoped `profiles` policy. |
| `0003_supabase_drop_unused_indexes.sql` | Drops indexes the linter called unused. `0009` restores the needed ones. |
| `0004_data_protection_retention.sql` | Retention columns. |
| `0005_audit_logs_immutable.sql` | Removes client writes on `audit_logs`. |
| `0006_otp_attempt_limits.sql` | Attempt and lockout fields for visitor OTP codes. |
| `0007_admin_email_otp.sql` | Hashed admin email-verification challenges. |
| `0008_lock_down_client_writes.sql` | Removes browser writes on tenant tables; column allow-list on `companies`. |
| `0009_schema_baseline.sql` | Columns, tables and indexes the code needs; one spelling for roles and billing status. |
| `0010_payment_rpc.sql` | Atomic `mark_payhero_payment_paid` and `reverse_payhero_payment`. |
| `0011_otp_sessions.sql` | Revocable admin code sessions; atomic attempt counting; hashed visitor codes. |
| `0012_privacy.sql` | Photo keys, retention dates, erasure functions, append-only audit trail. |
| `0013_client_reads.sql` | Removes browser reads of personal data; ids-only Realtime tables. |
| `0014_drop_plaintext.sql` | Drops the plain-text and legacy columns. **Cannot be undone.** |
| `0015_billing_hardening.sql` | Stricter payment crediting, debt of reversed payments, one open M-Pesa prompt per company. |
| `0016_erase_open_visits.sql` | Retention also erases visits that were never checked out; `erase_visitor` no longer sets `auto_checked_out`. |
| `0017_single_price.sql` | Moves companies on Premium or Custom to the single price per visitor, without charging past visitors. |

## Order for an existing database

`0013` breaks the old application and `0014` deletes data, so the release goes in between.

1. Take a backup and run the checks below.
2. Apply `0008` to `0012`, then `0015`. It does not depend on `0013` or `0014`, and the new
   application cannot show or take a payment without it. Follow
   `docs/runbooks/billing-0015-checklist.md`.
3. `node --env-file=<file> scripts/backfill-visitor-privacy.mjs` counts what needs
   encrypting. Repeat with `--apply`.
4. Deploy the application.
5. Repeat step 3, for rows the old application wrote in the meantime.
6. Apply `0013`.
7. When everything works, apply `0014`. It stops without changing anything if a row is
   not converted yet.
8. Apply `0016`, after `0014` and before the release that stops automatic check-out.
9. Deploy the release with the single price, then apply `0017`, after `0015`. Until then that
   release does not bill companies on Premium or Custom at all. So **before** deploying,
   look at who is affected, tell them, and let them pay what they owe on the old billing page:
   neither the new release nor `0017` charges for that time.

   ```sql
   -- Read-only.
   SELECT id, name, plan_tier, subscription_status, subscription_ends_at, usage_billable_from
   FROM public.companies
   WHERE lower(btrim(plan_tier::text)) IN ('premium', 'custom') AND deleted_at IS NULL;
   ```

## Do not re-run old files

- `0001` drops **every** policy in the `public` schema and recreates broad `FOR ALL`
  policies. Re-running it would undo `0002`, `0005`, `0008` and everything after them. It
  now stops with an error if it finds the `0008` policies.
- `0003` drops indexes that `0009` restores.

If the `0001` file in this repository differs from what was run on a live database, the
live database is not changed by that edit. Check it with the query below.

```sql
-- Read-only. Any row with cmd = 'ALL' on a tenant table means 0008 is missing or undone.
SELECT tablename, policyname, cmd, roles, qual
FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename, policyname;
```

## Checks before running on a live database

All of these only read.

```sql
-- 0009: must return no rows, or the unique index cannot be created.
-- (Fails with "column does not exist" when the column is missing: then there is nothing to check.)
SELECT company_id, provider, idempotency_key, count(*)
FROM public.transactions WHERE idempotency_key IS NOT NULL
GROUP BY 1, 2, 3 HAVING count(*) > 1;

-- 0009: status values the migration does not map. Rows listed here cannot be updated afterwards.
SELECT status, count(*) FROM public.transactions
WHERE lower(status) NOT IN ('pending','queued','processing','paid','completed','success',
  'successful','failed','cancelled','canceled','reversed')
GROUP BY 1;

-- Rows the backfill must convert (before 0014 every count must be 0).
SELECT count(*) FILTER (WHERE phone <> '' AND phone_encrypted IS NULL) AS phones,
       count(*) FILTER (WHERE id_number <> '' AND id_number_encrypted IS NULL) AS id_numbers,
       count(*) FILTER (WHERE vehicle_reg <> '' AND vehicle_reg_encrypted IS NULL) AS vehicles
FROM public.visitors;

-- Visitors the first nightly run will erase for good. Check delete_after with the
-- companies before switching the schedule on.
SELECT v.company_id, c.delete_after, count(*) FROM public.visitors v
JOIN public.companies c ON c.id = v.company_id
WHERE COALESCE(v.retention_delete_at,
               v.created_at + make_interval(days => COALESCE(c.delete_after, 180))) <= now()
GROUP BY 1, 2;

-- Accounts the new sign-in checks will refuse.
SELECT id, role, company_id, is_archived, is_compromised, must_change_password
FROM public.profiles WHERE is_archived OR is_compromised OR must_change_password;

-- 0000: compare live column types with the file.
SELECT table_name, column_name, data_type, is_nullable FROM information_schema.columns
WHERE table_schema = 'public' ORDER BY table_name, ordinal_position;
```

## Access model

- Browsers use the `authenticated` role, and RLS limits which rows it can read.
- API routes use the service role, which bypasses RLS. Authorization for them lives in
  `lib/api-auth.ts`.
- New tables need `ENABLE ROW LEVEL SECURITY` and an explicit
  `REVOKE ALL ... FROM PUBLIC, anon, authenticated` before any grant.
