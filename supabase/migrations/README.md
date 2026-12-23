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
