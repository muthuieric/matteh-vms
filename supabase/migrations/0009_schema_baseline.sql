-- 0009_schema_baseline.sql
-- Adds every column and table the application uses that no earlier migration created,
-- moves legacy role and billing-status spellings to one form, and restores the indexes
-- 0003 dropped although payment lookups and tenant filters need them.
--
-- BEFORE RUNNING on a live database, check for duplicate idempotency keys (see
-- README.md). The unique index cannot be created while duplicates exist, and the whole
-- migration then rolls back.

BEGIN;

-- ---------- 1. Columns used by code ----------
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS contact_name text,
  ADD COLUMN IF NOT EXISTS contact_email text,
  ADD COLUMN IF NOT EXISTS contact_phone text,
  ADD COLUMN IF NOT EXISTS logo_url text,
  ADD COLUMN IF NOT EXISTS require_photo boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS ask_phone boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS ask_id boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS ask_host boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS ask_purpose boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS ask_vehicle boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS custom_fields jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS visitor_verification_method text DEFAULT 'qr_pass',
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now(),
  -- End of the free trial. Set at the first payment; visitors before it are never billed.
  ADD COLUMN IF NOT EXISTS usage_billable_from timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by uuid;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false;

ALTER TABLE public.visitors
  ADD COLUMN IF NOT EXISTS document_type text,
  ADD COLUMN IF NOT EXISTS host_name text,
  ADD COLUMN IF NOT EXISTS host_confirmed boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS purpose text,
  ADD COLUMN IF NOT EXISTS custom_data jsonb,
  ADD COLUMN IF NOT EXISTS photo_url text,
  ADD COLUMN IF NOT EXISTS checked_in_at timestamptz,
  ADD COLUMN IF NOT EXISTS checked_out_at timestamptz;

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS plan_code text,
  ADD COLUMN IF NOT EXISTS billing_months integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS initiated_by uuid,
  -- SHA-256 of the random token in this payment's callback URL.
  ADD COLUMN IF NOT EXISTS callback_token_hash text,
  ADD COLUMN IF NOT EXISTS failure_reason text,
  -- Exact subscription time this payment added, so a reversal removes the same amount.
  ADD COLUMN IF NOT EXISTS credited_from timestamptz,
  ADD COLUMN IF NOT EXISTS credited_until timestamptz;

COMMENT ON COLUMN public.transactions.provider_reference IS
  'PayHero''s own payment reference. This is what the PayHero status API accepts.';
COMMENT ON COLUMN public.transactions.checkout_request_id IS
  'M-Pesa CheckoutRequestID (ws_CO_...). Not accepted by the PayHero status API.';

CREATE TABLE IF NOT EXISTS public.billing_plans (
  code text PRIMARY KEY,
  name text NOT NULL,
  amount_kes numeric NOT NULL CHECK (amount_kes > 0),
  duration_months integer NOT NULL DEFAULT 1 CHECK (duration_months > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.billing_plans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.billing_plans FROM PUBLIC, anon, authenticated;

-- ---------- 2. One spelling per role and billing status ----------
UPDATE public.profiles SET role = 'super_admin' WHERE lower(role::text) = 'superadmin';
UPDATE public.profiles SET role = 'company_admin'
  WHERE lower(role::text) IN ('company-admin', 'companyadmin', 'admin');

UPDATE public.transactions SET status = 'paid'
  WHERE status <> 'paid' AND lower(status) IN ('paid', 'completed', 'success', 'successful');
UPDATE public.transactions SET status = 'pending'
  WHERE status <> 'pending' AND lower(status) IN ('pending', 'queued', 'processing');
UPDATE public.transactions SET status = 'cancelled'
  WHERE status <> 'cancelled' AND lower(status) IN ('cancelled', 'canceled');
UPDATE public.transactions SET status = lower(status)
  WHERE status <> lower(status) AND lower(status) IN ('failed', 'reversed');

-- NOT VALID: checks new and changed rows without failing on an unknown old one.
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_status_check;
ALTER TABLE public.transactions ADD CONSTRAINT transactions_status_check
  CHECK (status IN ('pending', 'paid', 'failed', 'cancelled', 'reversed')) NOT VALID;

-- The payment code wrote 'active' while every screen looked for 'paid'.
UPDATE public.companies SET subscription_status = 'paid'
  WHERE lower(subscription_status) IN ('paid', 'active', 'basic', 'settled')
    AND subscription_status <> 'paid';
UPDATE public.companies SET subscription_status = 'unpaid'
  WHERE lower(subscription_status) = 'pending_payment'
     OR (lower(subscription_status) = 'locked' AND is_locked);

-- ---------- 3. Separate the two PayHero references on old rows ----------
-- Old code stored CheckoutRequestID in both columns. PayHero's reference survives only
-- where the initiation response was not overwritten by a later callback.
UPDATE public.transactions
SET provider_reference = raw_callback_payload->>'reference'
WHERE provider = 'payhero'
  AND provider_reference = checkout_request_id
  AND coalesce(raw_callback_payload->>'reference', '') NOT IN ('', checkout_request_id);

-- ---------- 4. Indexes ----------
CREATE UNIQUE INDEX IF NOT EXISTS uq_transactions_idempotency
  ON public.transactions(company_id, provider, idempotency_key);
CREATE UNIQUE INDEX IF NOT EXISTS uq_transactions_callback_token
  ON public.transactions(callback_token_hash);

-- Payment references
CREATE INDEX IF NOT EXISTS idx_transactions_provider_reference ON public.transactions(provider_reference);
CREATE INDEX IF NOT EXISTS idx_transactions_checkout_request_id ON public.transactions(checkout_request_id);
CREATE INDEX IF NOT EXISTS idx_transactions_external_reference ON public.transactions(external_reference);
CREATE INDEX IF NOT EXISTS idx_transactions_company ON public.transactions(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_provider_status ON public.transactions(provider, status, created_at DESC);

-- Tenant filters and foreign keys (an unindexed FK makes each parent delete a full scan)
CREATE INDEX IF NOT EXISTS idx_profiles_company_id ON public.profiles(company_id);
CREATE INDEX IF NOT EXISTS idx_profiles_gate_id ON public.profiles(gate_id);
CREATE INDEX IF NOT EXISTS idx_gates_company_id ON public.gates(company_id);
CREATE INDEX IF NOT EXISTS idx_departments_company_id ON public.departments(company_id);
CREATE INDEX IF NOT EXISTS idx_hosts_company_id ON public.hosts(company_id);
CREATE INDEX IF NOT EXISTS idx_hosts_department_id ON public.hosts(department_id);
CREATE INDEX IF NOT EXISTS idx_hosts_user_id ON public.hosts(user_id);
CREATE INDEX IF NOT EXISTS idx_visitors_host_id ON public.visitors(host_id);
CREATE INDEX IF NOT EXISTS idx_visitors_gate_id ON public.visitors(gate_id);
CREATE INDEX IF NOT EXISTS idx_visitors_guard_id ON public.visitors(guard_id);
CREATE INDEX IF NOT EXISTS idx_visitors_company_created ON public.visitors(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_visitors_company_checked_in ON public.visitors(company_id, checked_in_at)
  WHERE checked_in_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_red_flags_phone_hash ON public.red_flags(company_id, phone_hash);
CREATE INDEX IF NOT EXISTS idx_red_flags_id_hash ON public.red_flags(company_id, id_number_hash);
CREATE INDEX IF NOT EXISTS idx_red_flags_vehicle_hash ON public.red_flags(company_id, vehicle_reg_hash);
CREATE INDEX IF NOT EXISTS idx_support_tickets_company_id ON public.support_tickets(company_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_created_by ON public.support_tickets(created_by);
CREATE INDEX IF NOT EXISTS idx_incident_reports_visitor_id ON public.incident_reports(visitor_id);
CREATE INDEX IF NOT EXISTS idx_incident_reports_gate_id ON public.incident_reports(gate_id);
CREATE INDEX IF NOT EXISTS idx_incident_reports_red_flag_id ON public.incident_reports(red_flag_id);
CREATE INDEX IF NOT EXISTS idx_incident_reports_reported_by ON public.incident_reports(reported_by);
CREATE INDEX IF NOT EXISTS idx_incident_reports_reviewed_by ON public.incident_reports(reviewed_by);
CREATE INDEX IF NOT EXISTS idx_visitor_passes_company_id ON public.visitor_passes(company_id);
CREATE INDEX IF NOT EXISTS idx_otp_codes_company_id ON public.otp_codes(company_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_company_id ON public.api_keys(company_id);
CREATE INDEX IF NOT EXISTS idx_custom_fields_company ON public.custom_fields(company_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON public.user_sessions(user_id, created_at DESC);
-- Not restored: idx_companies_id, idx_passes_token, idx_api_keys_hash and
-- idx_billing_usage_company repeat a primary key or UNIQUE constraint, and
-- audit_logs(company_id, created_at) was recreated by 0004.

COMMIT;
