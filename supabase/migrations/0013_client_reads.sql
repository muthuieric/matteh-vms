-- 0013: browsers stop reading personal, billing and platform data (item 18).
-- Apply AFTER the matching application release is live: older releases read
-- these tables from the browser. All of it now goes through API routes, which
-- check the role, the company lock and the admin email code.
--
-- What a signed-in browser can still read directly:
--   profiles          its own row
--   companies         the display columns of its own company
--   visitor_status    ids and a status, own company (guards and admins)
--   company_activity  company ids, super admins

BEGIN;

-- ---------- Realtime carries ids only ----------
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN
    SELECT tablename FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime' AND schemaname = 'public'
       AND tablename IN ('visitors', 'red_flags', 'incident_reports', 'user_sessions',
                         'transactions', 'companies', 'profiles', 'hosts', 'audit_logs',
                         'support_tickets', 'otp_codes', 'visitor_passes')
  LOOP
    EXECUTE format('ALTER PUBLICATION supabase_realtime DROP TABLE public.%I', t);
  END LOOP;
END $$;

-- ---------- No direct access ----------
DO $$
DECLARE
  t text;
  p record;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'visitors', 'transactions', 'billing_usage', 'red_flags', 'incident_reports',
    'user_sessions', 'audit_logs', 'support_tickets', 'hosts', 'gates', 'departments',
    'custom_fields'
  ]
  LOOP
    FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, t);
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
END $$;

-- ---------- profiles: own row ----------
DO $$
DECLARE
  p record;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' LOOP
    EXECUTE format('DROP POLICY %I ON public.profiles', p.policyname);
  END LOOP;
END $$;
REVOKE ALL ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.profiles TO authenticated;
CREATE POLICY "profiles_own_select" ON public.profiles
  FOR SELECT TO authenticated USING (id = (SELECT auth.uid()));

-- ---------- companies: display columns of the own company ----------
-- Rule changes and new companies now go through the API as well, so an admin
-- who has not entered the email code cannot make them.
DROP POLICY IF EXISTS "companies_select" ON public.companies;
DROP POLICY IF EXISTS "companies_admin_update_rules" ON public.companies;
DROP POLICY IF EXISTS "companies_super_admin_insert" ON public.companies;
DROP POLICY IF EXISTS "companies_own_select" ON public.companies;
REVOKE ALL ON public.companies FROM PUBLIC, anon, authenticated;
DO $$
DECLARE
  c text;
BEGIN
  -- Table-level REVOKE does not remove the column grants made by 0008.
  FOR c IN SELECT column_name FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'companies' LOOP
    EXECUTE format('REVOKE ALL (%I) ON public.companies FROM PUBLIC, anon, authenticated', c);
  END LOOP;
END $$;
GRANT SELECT (id, name, address, logo_url, is_locked, hard_locked, require_photo, ask_phone,
              ask_id, ask_host, ask_purpose, ask_vehicle, custom_fields)
  ON public.companies TO authenticated;
CREATE POLICY "companies_own_select" ON public.companies
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.company_id = companies.id
    )
  );

COMMIT;
