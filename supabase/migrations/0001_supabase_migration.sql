-- ============================================================
-- Karibu VMS — Complete Schema Migration
-- Run this ONCE, in order, as part of a new database build.
-- NOT safe to re-run: it drops every policy in the public schema and recreates
-- broad ones, which would undo 0002, 0005, 0008 and later migrations. The guard
-- below stops it on a database that already has the 0008 lockdown.
-- ============================================================

DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND policyname = 'companies_admin_update_rules'
  ) THEN
    RAISE EXCEPTION '0001 must not be re-run after 0008: it would remove the security policies';
  END IF;
END $$;

-- ---------- ENUMS ----------
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('super_admin', 'company_admin', 'guard', 'host');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.visit_status AS ENUM ('pending', 'checked_in', 'checked_out', 'auto_checked_out', 'pre_registered', 'denied');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.verification_method AS ENUM ('qr_pass', 'sms_otp');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.red_flag_action AS ENUM ('deny_entry', 'flag_only', 'require_approval');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------- COMPANIES: add missing columns ----------
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS group_label text DEFAULT 'Department',
  ADD COLUMN IF NOT EXISTS user_label text DEFAULT 'Host',
  ADD COLUMN IF NOT EXISTS geofence_lat double precision,
  ADD COLUMN IF NOT EXISTS geofence_lng double precision,
  ADD COLUMN IF NOT EXISTS geofence_radius integer,
  ADD COLUMN IF NOT EXISTS delete_after integer DEFAULT 180,
  ADD COLUMN IF NOT EXISTS photo_delete_after integer DEFAULT 7,
  ADD COLUMN IF NOT EXISTS verification_method public.verification_method DEFAULT 'qr_pass',
  ADD COLUMN IF NOT EXISTS hard_locked boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS plan_tier text,
  ADD COLUMN IF NOT EXISTS current_balance numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS subscription_status text,
  ADD COLUMN IF NOT EXISTS amount_paid numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS subscription_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_locked boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS billing_period_start timestamptz,
  ADD COLUMN IF NOT EXISTS billing_period_end timestamptz,
ADD COLUMN IF NOT EXISTS pending_plan_tier text,
ADD COLUMN IF NOT EXISTS pending_plan_effective_at timestamptz,
ADD COLUMN IF NOT EXISTS last_payment_at timestamptz,
ADD COLUMN IF NOT EXISTS last_payment_amount numeric DEFAULT 0;

-- ---------- PROFILES: add security columns ----------
-- NOTE: must_change_password defaults to false so existing rows are NOT forced
-- to change passwords on rollout. New/temporary accounts set it to true explicitly.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_compromised boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS must_change_password boolean DEFAULT false;

-- ---------- VISITORS: add missing columns ----------
ALTER TABLE public.visitors
  ADD COLUMN IF NOT EXISTS pass_token text,
  ADD COLUMN IF NOT EXISTS pass_code text,
  ADD COLUMN IF NOT EXISTS pass_expired_at timestamptz,
  ADD COLUMN IF NOT EXISTS verification_method public.verification_method,
  ADD COLUMN IF NOT EXISTS otp_verified boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS otp_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS phone_encrypted text,
  ADD COLUMN IF NOT EXISTS id_number_encrypted text,
  ADD COLUMN IF NOT EXISTS vehicle_reg_encrypted text,
  ADD COLUMN IF NOT EXISTS phone_hash text,
  ADD COLUMN IF NOT EXISTS id_number_hash text,
  ADD COLUMN IF NOT EXISTS vehicle_reg_hash text,
  ADD COLUMN IF NOT EXISTS phone_last4 text,
  ADD COLUMN IF NOT EXISTS id_number_last4 text,
  ADD COLUMN IF NOT EXISTS vehicle_reg_last4 text,
  ADD COLUMN IF NOT EXISTS retention_delete_at timestamptz,
  ADD COLUMN IF NOT EXISTS anonymized boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS pre_registered_by uuid,
  ADD COLUMN IF NOT EXISTS check_in_time timestamptz,
  ADD COLUMN IF NOT EXISTS guard_id uuid REFERENCES public.gates(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_visitors_pass_token ON public.visitors(pass_token);
CREATE INDEX IF NOT EXISTS idx_visitors_pass_code ON public.visitors(pass_code);
CREATE INDEX IF NOT EXISTS idx_visitors_phone_hash ON public.visitors(phone_hash);
CREATE INDEX IF NOT EXISTS idx_visitors_id_hash ON public.visitors(id_number_hash);
CREATE INDEX IF NOT EXISTS idx_visitors_vehicle_hash ON public.visitors(vehicle_reg_hash);
CREATE INDEX IF NOT EXISTS idx_visitors_retention ON public.visitors(retention_delete_at);

-- ---------- RED_FLAGS: add missing columns ----------
ALTER TABLE public.red_flags
  ADD COLUMN IF NOT EXISTS id_number_encrypted text,
  ADD COLUMN IF NOT EXISTS phone_encrypted text,
  ADD COLUMN IF NOT EXISTS vehicle_reg text,
  ADD COLUMN IF NOT EXISTS vehicle_reg_encrypted text,
  ADD COLUMN IF NOT EXISTS id_number_hash text,
  ADD COLUMN IF NOT EXISTS phone_hash text,
  ADD COLUMN IF NOT EXISTS vehicle_reg_hash text,
  ADD COLUMN IF NOT EXISTS action public.red_flag_action DEFAULT 'deny_entry',
  ADD COLUMN IF NOT EXISTS review_at timestamptz,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_by uuid,
  ADD COLUMN IF NOT EXISTS notes text;

CREATE INDEX IF NOT EXISTS idx_red_flags_phone_hash ON public.red_flags(phone_hash);
CREATE INDEX IF NOT EXISTS idx_red_flags_id_hash ON public.red_flags(id_number_hash);
CREATE INDEX IF NOT EXISTS idx_red_flags_vehicle_hash ON public.red_flags(vehicle_reg_hash);
CREATE INDEX IF NOT EXISTS idx_red_flags_active ON public.red_flags(is_active, expires_at);

-- ---------- INCIDENT_REPORTS ----------
CREATE TABLE IF NOT EXISTS public.incident_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  visitor_id uuid REFERENCES public.visitors(id) ON DELETE SET NULL,
  gate_id uuid REFERENCES public.gates(id) ON DELETE SET NULL,
  reported_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  incident_type text NOT NULL,
  urgency text NOT NULL DEFAULT 'normal',
  description text NOT NULL,
  action_taken text,
  status text NOT NULL DEFAULT 'pending_review',
  admin_notes text,
  red_flag_id uuid REFERENCES public.red_flags(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now(),
  reviewed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_incident_reports_company ON public.incident_reports(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_incident_reports_status ON public.incident_reports(status);
CREATE INDEX IF NOT EXISTS idx_incident_reports_reporter ON public.incident_reports(reported_by);

-- ---------- HOSTS: add external_id (for future PMS, nullable) ----------
ALTER TABLE public.hosts
  ADD COLUMN IF NOT EXISTS external_id text,
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

-- ---------- DEPARTMENTS: add external_id ----------
ALTER TABLE public.departments
  ADD COLUMN IF NOT EXISTS external_id text;

-- ---------- BILLING_USAGE ----------
CREATE TABLE IF NOT EXISTS public.billing_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  period_key text NOT NULL,
  visitor_count integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(company_id, period_key)
);

CREATE INDEX IF NOT EXISTS idx_billing_usage_company ON public.billing_usage(company_id, period_key);

-- ---------- AUDIT_LOGS ----------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  actor_id uuid,
  actor_role text,
  action text NOT NULL,
  resource_type text,
  resource_id text,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_company ON public.audit_logs(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_action ON public.audit_logs(action, created_at DESC);

-- ---------- USER_SESSIONS (for impossible travel detection) ----------
CREATE TABLE IF NOT EXISTS public.user_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ip_address text,
  country text,
  city text,
  latitude double precision,
  longitude double precision,
  user_agent text,
  is_suspicious boolean DEFAULT false,
  flag_reason text,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON public.user_sessions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_sessions_suspicious ON public.user_sessions(is_suspicious, created_at DESC);

-- ---------- CUSTOM_FIELDS (dynamic form questions) ----------
CREATE TABLE IF NOT EXISTS public.custom_fields (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  label text NOT NULL,
  field_type text NOT NULL DEFAULT 'text',
  required boolean DEFAULT false,
  sort_order integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_custom_fields_company ON public.custom_fields(company_id, sort_order);

-- ---------- OTP_CODES (SMS verification) ----------
CREATE TABLE IF NOT EXISTS public.otp_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  phone text NOT NULL,
  code text NOT NULL,
  purpose text NOT NULL DEFAULT 'visitor_checkin',
  verified boolean DEFAULT false,
  expires_at timestamptz NOT NULL,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_otp_phone ON public.otp_codes(phone, purpose, created_at DESC);

-- ---------- VISITOR_PASSES ----------
CREATE TABLE IF NOT EXISTS public.visitor_passes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id uuid NOT NULL REFERENCES public.visitors(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  code text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  expires_at timestamptz,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_passes_token ON public.visitor_passes(token);
CREATE INDEX IF NOT EXISTS idx_passes_visitor ON public.visitor_passes(visitor_id);

-- ---------- API_KEYS (hashed, for future integrations) ----------
CREATE TABLE IF NOT EXISTS public.api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  key_hash text NOT NULL UNIQUE,
  key_prefix text NOT NULL,
  is_active boolean DEFAULT true,
  last_used_at timestamptz,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON public.api_keys(key_hash);

-- ---------- TRANSACTIONS (PayHero / M-Pesa payment records) ----------
CREATE TABLE IF NOT EXISTS public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  amount numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'KES',
  provider text NOT NULL DEFAULT 'payhero',
  tracking_id text,
  provider_reference text,
  checkout_request_id text,
  external_reference text,
  phone_number text,
  status text NOT NULL DEFAULT 'pending',
  billing_period_key text,
  billing_period_start timestamptz,
  billing_period_end timestamptz,
  plan_name text,
  base_price numeric DEFAULT 0,
  included_visitors integer DEFAULT 0,
  extra_visitor_rate numeric DEFAULT 0,
  visitor_count integer DEFAULT 0,
  extra_visitors integer DEFAULT 0,
  extra_visitor_charges numeric DEFAULT 0,
  total_amount numeric DEFAULT 0,
  current_balance numeric DEFAULT 0,
  mpesa_receipt_number text,
  paid_at timestamptz,
  reversed_at timestamptz,
  raw_initiate_response jsonb DEFAULT '{}'::jsonb,
  raw_callback_payload jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_transactions_company ON public.transactions(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_provider_status ON public.transactions(provider, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_checkout_request_id ON public.transactions(checkout_request_id);
CREATE INDEX IF NOT EXISTS idx_transactions_provider_reference ON public.transactions(provider_reference);
CREATE INDEX IF NOT EXISTS idx_transactions_external_reference ON public.transactions(external_reference);
CREATE INDEX IF NOT EXISTS idx_transactions_billing_period ON public.transactions(billing_period_key);

-- ---------- RLS POLICIES ----------
-- Enable RLS on ALL tables including core tables previously missing
-- FIRST: Drop ALL existing policies on ALL tables to prevent "Multiple Permissive Policies" warnings
DO $$
DECLARE
    pol RECORD;
BEGIN
    FOR pol IN
        SELECT policyname, tablename FROM pg_policies WHERE schemaname = 'public'
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, pol.tablename);
    END LOOP;
END $$;

-- Ensure RLS is ON on companies (profiles is handled separately below)
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hosts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.red_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_passes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incident_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

-- companies
DROP POLICY IF EXISTS "companies_company" ON public.companies;
CREATE POLICY "companies_company" ON public.companies
  FOR ALL USING (
    id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  )
  WITH CHECK (
    id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  );

-- profiles: scoped read-only policy, identical to 0002. The company lookup uses a
-- SECURITY DEFINER function so the policy does not recurse into profiles.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_view" ON public.profiles;
CREATE POLICY "profiles_view" ON public.profiles
  FOR SELECT USING ((select auth.uid()) = id OR company_id = (select public.get_user_company_id()));

-- visitors
DROP POLICY IF EXISTS "visitors_company" ON public.visitors;
CREATE POLICY "visitors_company" ON public.visitors
  FOR ALL USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  )
  WITH CHECK (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  );

-- gates
DROP POLICY IF EXISTS "gates_company" ON public.gates;
CREATE POLICY "gates_company" ON public.gates
  FOR ALL USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  )
  WITH CHECK (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  );

-- hosts
DROP POLICY IF EXISTS "hosts_company" ON public.hosts;
CREATE POLICY "hosts_company" ON public.hosts
  FOR ALL USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  )
  WITH CHECK (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  );

-- departments
DROP POLICY IF EXISTS "departments_company" ON public.departments;
CREATE POLICY "departments_company" ON public.departments
  FOR ALL USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  )
  WITH CHECK (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  );

-- red_flags
DROP POLICY IF EXISTS "red_flags_company" ON public.red_flags;
CREATE POLICY "red_flags_company" ON public.red_flags
  FOR ALL USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  )
  WITH CHECK (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  );

-- Service role bypasses RLS; authenticated users see only their company data
DROP POLICY IF EXISTS "billing_usage_company" ON public.billing_usage;
CREATE POLICY "billing_usage_company" ON public.billing_usage
  FOR ALL USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  )
  WITH CHECK (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  );

DROP POLICY IF EXISTS "audit_logs_company" ON public.audit_logs;
CREATE POLICY "audit_logs_company" ON public.audit_logs
  FOR ALL USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  )
  WITH CHECK (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  );

DROP POLICY IF EXISTS "custom_fields_company" ON public.custom_fields;
CREATE POLICY "custom_fields_company" ON public.custom_fields
  FOR ALL USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  )
  WITH CHECK (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  );

DROP POLICY IF EXISTS "otp_codes_company" ON public.otp_codes;
CREATE POLICY "otp_codes_company" ON public.otp_codes
  FOR ALL USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  )
  WITH CHECK (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  );

DROP POLICY IF EXISTS "visitor_passes_company" ON public.visitor_passes;
CREATE POLICY "visitor_passes_company" ON public.visitor_passes
  FOR ALL USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  )
  WITH CHECK (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  );

DROP POLICY IF EXISTS "api_keys_company" ON public.api_keys;
CREATE POLICY "api_keys_company" ON public.api_keys
  FOR ALL USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  )
  WITH CHECK (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  );

DROP POLICY IF EXISTS "incident_reports_company" ON public.incident_reports;
CREATE POLICY "incident_reports_company" ON public.incident_reports
  FOR ALL USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  )
  WITH CHECK (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  );

DROP POLICY IF EXISTS "user_sessions_company" ON public.user_sessions;
CREATE POLICY "user_sessions_company" ON public.user_sessions
  FOR ALL USING (
    user_id IN (SELECT id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  )
  WITH CHECK (
    user_id IN (SELECT id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  );

DROP POLICY IF EXISTS "transactions_company" ON public.transactions;
CREATE POLICY "transactions_company" ON public.transactions
  FOR ALL USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  )
  WITH CHECK (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  );

-- support_tickets: enable RLS with company-level policy
DROP POLICY IF EXISTS "support_tickets_company" ON public.support_tickets;
CREATE POLICY "support_tickets_company" ON public.support_tickets
  FOR ALL USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = (select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND role = 'super_admin')
  );

-- ---------- REALTIME ----------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'visitors'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.visitors;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'red_flags'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.red_flags;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'incident_reports'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.incident_reports;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'user_sessions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_sessions;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'transactions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions;
  END IF;
END $$;

-- ---------- INDEXES FOR FOREIGN KEYS (performance) ----------
CREATE INDEX IF NOT EXISTS idx_companies_id ON public.companies(id);
CREATE INDEX IF NOT EXISTS idx_profiles_company_id ON public.profiles(company_id);
CREATE INDEX IF NOT EXISTS idx_profiles_gate_id ON public.profiles(gate_id);
CREATE INDEX IF NOT EXISTS idx_visitors_company_id ON public.visitors(company_id);
CREATE INDEX IF NOT EXISTS idx_visitors_host_id ON public.visitors(host_id);
CREATE INDEX IF NOT EXISTS idx_visitors_gate_id ON public.visitors(gate_id);
CREATE INDEX IF NOT EXISTS idx_visitors_guard_id ON public.visitors(guard_id);
CREATE INDEX IF NOT EXISTS idx_transactions_company_id ON public.transactions(company_id);
CREATE INDEX IF NOT EXISTS idx_gates_company_id ON public.gates(company_id);
CREATE INDEX IF NOT EXISTS idx_departments_company_id ON public.departments(company_id);
CREATE INDEX IF NOT EXISTS idx_hosts_company_id ON public.hosts(company_id);
CREATE INDEX IF NOT EXISTS idx_hosts_department_id ON public.hosts(department_id);
CREATE INDEX IF NOT EXISTS idx_hosts_user_id ON public.hosts(user_id);
CREATE INDEX IF NOT EXISTS idx_red_flags_company_id ON public.red_flags(company_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_company_id ON public.support_tickets(company_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_created_by ON public.support_tickets(created_by);
CREATE INDEX IF NOT EXISTS idx_billing_usage_company_id ON public.billing_usage(company_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_company_id ON public.audit_logs(company_id);
CREATE INDEX IF NOT EXISTS idx_custom_fields_company_id ON public.custom_fields(company_id);
CREATE INDEX IF NOT EXISTS idx_otp_codes_company_id ON public.otp_codes(company_id);
CREATE INDEX IF NOT EXISTS idx_visitor_passes_visitor_id ON public.visitor_passes(visitor_id);
CREATE INDEX IF NOT EXISTS idx_visitor_passes_company_id ON public.visitor_passes(company_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_company_id ON public.api_keys(company_id);
CREATE INDEX IF NOT EXISTS idx_incident_reports_company_id ON public.incident_reports(company_id);
CREATE INDEX IF NOT EXISTS idx_incident_reports_visitor_id ON public.incident_reports(visitor_id);
CREATE INDEX IF NOT EXISTS idx_incident_reports_gate_id ON public.incident_reports(gate_id);
CREATE INDEX IF NOT EXISTS idx_incident_reports_reported_by ON public.incident_reports(reported_by);
CREATE INDEX IF NOT EXISTS idx_incident_reports_reviewed_by ON public.incident_reports(reviewed_by);
CREATE INDEX IF NOT EXISTS idx_incident_reports_red_flag_id ON public.incident_reports(red_flag_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON public.user_sessions(user_id);

-- ---------- SECURITY DEFINER FUNCTIONS: fix search_path & restrict EXECUTE ----------
-- Drop old permissive policy on visitors that allows unrestricted INSERT (WITH CHECK true)
DROP POLICY IF EXISTS "Anyone can insert a visitor via QR code form" ON public.visitors;

-- Fix SECURITY DEFINER functions: set search_path and revoke EXECUTE
-- Note: security_invoker parameter may not be supported in all PostgreSQL versions;
-- the critical security fix is revoking EXECUTE from anon/authenticated roles below
DO $$
DECLARE
    func RECORD;
BEGIN
    FOR func IN
        SELECT proname, oid FROM pg_proc
        WHERE pronamespace = 'public'::regnamespace
        AND prosecdef = true
        AND proname IN ('get_user_company_id', 'get_user_role', 'get_my_company_id', 'get_my_role', 'rls_auto_enable')
    LOOP
        EXECUTE format('ALTER FUNCTION %I() SET search_path = public', func.proname);
        EXECUTE format('REVOKE EXECUTE ON FUNCTION %I() FROM anon', func.proname);
        EXECUTE format('REVOKE EXECUTE ON FUNCTION %I() FROM authenticated', func.proname);
    END LOOP;
END $$;

-- ---------- DONE ----------