-- 0008_lock_down_client_writes.sql
-- Release 1 hotfix. Fixes C1/C2 and the missing RLS switch on support_tickets.
--
-- Before this migration every signed-in user held table-level INSERT/UPDATE/DELETE
-- on tenant tables, and the FOR ALL policies from 0001 only checked company_id. A
-- guard could therefore edit billing, hosts.user_id or red flags from the browser.
--
-- After it: browsers may only SELECT from these tables. All writes go through API
-- routes using the service role (which bypasses RLS and keeps its own grants).
-- Two client writes remain, both on companies:
--   * company_admin may update building-rule columns of their own company;
--   * super_admin may insert a company.

BEGIN;

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

-- ---------- 1. Revoke client writes ----------
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'hosts', 'transactions', 'billing_usage', 'red_flags', 'otp_codes', 'api_keys',
    'gates', 'departments', 'incident_reports', 'support_tickets', 'user_sessions',
    'profiles',
    -- Not named in the audit list, but they have the same FOR ALL policy and no
    -- browser code writes to them.
    'custom_fields', 'visitor_passes'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.%I FROM PUBLIC, anon, authenticated',
      t
    );
  END LOOP;
END $$;

-- Secrets: no browser code reads these, so remove reads as well.
REVOKE ALL ON public.otp_codes, public.api_keys, public.visitor_passes
  FROM PUBLIC, anon, authenticated;

-- ---------- 2. Replace FOR ALL policies with SELECT-only policies ----------
-- role is cast to text because the live column may be text or the user_role enum,
-- and the legacy spelling 'superadmin' is not a member of that enum.
DROP POLICY IF EXISTS "otp_codes_company" ON public.otp_codes;
DROP POLICY IF EXISTS "api_keys_company" ON public.api_keys;
DROP POLICY IF EXISTS "visitor_passes_company" ON public.visitor_passes;

-- Any member of the company, or a super admin.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'hosts', 'gates', 'departments', 'incident_reports', 'support_tickets', 'custom_fields'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_company', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_company_select', t);
    EXECUTE format($p$
      CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (
        EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = (SELECT auth.uid())
            AND (p.role::text IN ('super_admin', 'superadmin') OR p.company_id = %I.company_id)
        )
      )$p$, t || '_company_select', t, t);
  END LOOP;
END $$;

-- Company admins and super admins only.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['transactions', 'billing_usage', 'red_flags']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_company', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_admin_select', t);
    EXECUTE format($p$
      CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (
        EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = (SELECT auth.uid())
            AND (
              p.role::text IN ('super_admin', 'superadmin')
              OR (p.role::text = 'company_admin' AND p.company_id = %I.company_id)
            )
        )
      )$p$, t || '_admin_select', t, t);
  END LOOP;
END $$;

DROP POLICY IF EXISTS "user_sessions_company" ON public.user_sessions;
DROP POLICY IF EXISTS "user_sessions_own_select" ON public.user_sessions;
CREATE POLICY "user_sessions_own_select" ON public.user_sessions
  FOR SELECT TO authenticated USING (
    user_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role::text IN ('super_admin', 'superadmin')
    )
  );

-- ---------- 3. companies ----------
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.companies
  FROM PUBLIC, anon, authenticated;

-- Column allow-list: a column added later is not client-writable by default, and
-- lock, balance, subscription and plan columns are never listed.
DO $$
DECLARE
  c text;
BEGIN
  FOR c IN
    SELECT column_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'companies'
      AND column_name IN ('require_photo', 'ask_host', 'ask_purpose', 'ask_vehicle', 'custom_fields')
  LOOP
    EXECUTE format('GRANT UPDATE (%I) ON public.companies TO authenticated', c);
  END LOOP;
END $$;
GRANT INSERT ON public.companies TO authenticated;

DROP POLICY IF EXISTS "companies_company" ON public.companies;
DROP POLICY IF EXISTS "companies_select" ON public.companies;
DROP POLICY IF EXISTS "companies_admin_update_rules" ON public.companies;
DROP POLICY IF EXISTS "companies_super_admin_insert" ON public.companies;

CREATE POLICY "companies_select" ON public.companies
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND (p.role::text IN ('super_admin', 'superadmin') OR p.company_id = companies.id)
    )
  );

CREATE POLICY "companies_admin_update_rules" ON public.companies
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role::text = 'company_admin' AND p.company_id = companies.id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role::text = 'company_admin' AND p.company_id = companies.id
    )
  );

CREATE POLICY "companies_super_admin_insert" ON public.companies
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role::text IN ('super_admin', 'superadmin')
    )
  );

COMMIT;
