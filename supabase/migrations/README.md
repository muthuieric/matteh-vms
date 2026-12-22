# Supabase Migrations

This directory contains the SQL schema/migration scripts for the Karibu VMS platform, organized by execution order.

## Execution Order

Run the files in numeric order against the target Supabase project (via Supabase Dashboard → SQL Editor, or the Supabase CLI):

1. **`0001_supabase_migration.sql`** — Complete schema migration. Creates enums, tables, columns, indexes, RLS policies, security-definer function hardening, and Realtime publication entries.
2. **`0002_supabase_fix_linter.sql`** — Adds covering indexes on unindexed foreign keys, revokes EXECUTE on security-definer functions from `anon`/`authenticated`, and tightens the `profiles` RLS policy.
3. **`0003_supabase_drop_unused_indexes.sql`** — Drops indexes flagged by the Supabase database linter as unused (rule `0005_unused_index`).
4. **`0004_data_protection_retention.sql`** — Adds data-protection retention support.
5. **`0005_audit_logs_immutable.sql`** — Restricts audit-log writes to service-role routes.
6. **`0006_otp_attempt_limits.sql`** — Adds attempt and lockout fields to visitor OTP codes.
7. **`0007_admin_email_otp.sql`** — Stores hashed admin email-verification challenges with service-role-only access.

## Idempotency

The numbered scripts are designed to be idempotent and safe to run multiple times:

- `0001` uses `CREATE TYPE ... EXCEPTION WHEN duplicate_object`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, and `DROP POLICY IF EXISTS` / `CREATE POLICY` pairs.
- `0002` uses `CREATE INDEX IF NOT EXISTS` and `DROP POLICY IF EXISTS` / `CREATE POLICY`; the `REVOKE`/`GRANT` statements are safe to re-run.
- `0003` uses `DROP INDEX IF EXISTS` throughout.
- `0007` uses `CREATE TABLE/INDEX IF NOT EXISTS`.

Admin email verification also requires `RESEND_API_KEY`, `RESEND_FROM_EMAIL`,
`OTP_HASH_SECRET`, and `OTP_COOKIE_SECRET`. Generate two distinct secrets of at least
32 random bytes (for example, run `openssl rand -base64 32` twice); do not use the same
value for the OTP hash and cookie secrets.

Do not alter the SQL table, column, or policy definitions unless needed for clarity — these files mirror the live database contract used by the application layer.

## Notes

- These scripts were relocated from the repository root (`supabase-migration.sql`, `supabase-fix-linter.sql`, `supabase-drop-unused-indexes.sql`) into `supabase/migrations/` for organization. No runtime API behavior, table definition, or policy was changed by the move.
- `profiles` RLS is intentionally enabled with a permissive read policy; company-scoped access is enforced at the application layer via `lib/api-auth.ts` (`assertCompanyAccess` / `requireRole`) and per-table policies on data tables.
