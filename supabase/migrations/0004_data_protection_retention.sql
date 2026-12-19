-- 0004_data_protection_retention.sql
-- Data Protection Act (Kenya) compliance: data minimization, retention,
-- anonymization, and audit trail hardening.
-- Run this in the Supabase SQL Editor. All changes are additive (IF NOT EXISTS /
-- ADD COLUMN IF NOT EXISTS) and safe to re-run.

-- ---------- VISITORS: anonymization timestamp ----------
-- retention-cleanup.ts writes anonymized_at; add it so the primary UPDATE path works.
ALTER TABLE public.visitors
  ADD COLUMN IF NOT EXISTS anonymized_at timestamptz;

-- ---------- COMPANIES: retention defaults ----------
-- delete_after = days before visitor PII is anonymized (default 180 per DPA minimization).
-- photo_delete_after = days before visitor photos are removed (default 7).
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS delete_after integer DEFAULT 180,
  ADD COLUMN IF NOT EXISTS photo_delete_after integer DEFAULT 7;

-- ---------- AUDIT LOG: immutable, append-only ----------
-- audit_logs already exists with RLS. Ensure no DELETE/INSERT/UPDATE policies
-- exist for authenticated roles so logs cannot be tampered with client-side.
-- Service-role API routes still write via the service key (bypasses RLS).
-- NOTE: audit_logs.company_id is uuid, so we match through public.profiles
-- (p.id = auth.uid()) rather than comparing company_id directly to auth.uid().
DROP POLICY IF EXISTS "audit_logs_company" ON public.audit_logs;
DROP POLICY IF EXISTS "audit_logs_company_select" ON public.audit_logs;
CREATE POLICY "audit_logs_company_select" ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (
          p.role = 'super_admin'
          OR (p.company_id IS NOT NULL AND p.company_id::uuid = public.audit_logs.company_id::uuid)
        )
    )
  );

-- ---------- INDEXES: support retention + DPA queries ----------
CREATE INDEX IF NOT EXISTS idx_visitors_anonymized ON public.visitors(anonymized, retention_delete_at);
CREATE INDEX IF NOT EXISTS idx_visitors_company_retention ON public.visitors(company_id, retention_delete_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_company_created ON public.audit_logs(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_red_flags_company_active ON public.red_flags(company_id, is_active, expires_at);

-- ---------- COMMENT: document purpose ----------
COMMENT ON COLUMN public.visitors.anonymized_at IS 'Timestamp when visitor PII was anonymized per retention policy.';
COMMENT ON COLUMN public.visitors.retention_delete_at IS 'Date after which visitor PII should be anonymized (data minimization).';
COMMENT ON COLUMN public.companies.delete_after IS 'Default days to retain visitor PII before anonymization.';
COMMENT ON COLUMN public.companies.photo_delete_after IS 'Default days to retain visitor photos before removal.';
