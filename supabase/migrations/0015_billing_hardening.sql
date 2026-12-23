-- 0015_billing_hardening.sql
-- Closes the gaps found in the billing audit:
--   * a payment is credited only when PayHero states the exact amount and our own
--     external reference;
--   * two rows can never be credited for the same PayHero reference or M-Pesa receipt;
--   * usage left unpaid by a reversed payment stays owed until a later payment covers it;
--   * one company can have only one M-Pesa prompt open at a time, whatever the number of tabs.
--
-- Needs 0010. Independent of 0013 and 0014. Apply BEFORE the matching application release.
-- Function signatures from 0010 are unchanged. Lock order stays: transactions, companies.

BEGIN;

-- ---------- 1. Debt left by reversed payments ----------
ALTER TABLE public.transactions
  -- Part of this bill that repays reversed payments.
  ADD COLUMN IF NOT EXISTS arrears_amount numeric NOT NULL DEFAULT 0,
  -- The reversed payments that arrears_amount repays.
  ADD COLUMN IF NOT EXISTS settles_transaction_ids uuid[] NOT NULL DEFAULT '{}',
  -- On a reversed payment: what is owed again. Set once, by reverse_payhero_payment.
  ADD COLUMN IF NOT EXISTS reversal_debt numeric NOT NULL DEFAULT 0,
  -- On a reversed payment: the paid transaction that covered it. NULL means still owed.
  ADD COLUMN IF NOT EXISTS arrears_settled_by uuid REFERENCES public.transactions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_open_reversals ON public.transactions(company_id)
  WHERE status = 'reversed' AND arrears_settled_by IS NULL;
CREATE INDEX IF NOT EXISTS idx_transactions_arrears_settled_by ON public.transactions(arrears_settled_by)
  WHERE arrears_settled_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_transactions_receipt ON public.transactions(mpesa_receipt_number)
  WHERE mpesa_receipt_number IS NOT NULL;

COMMENT ON COLUMN public.companies.usage_billable_from IS
  'Visitors before this time are never billed: end of the trial, or the last plan change (allowed only when nothing was owed).';

-- Reversals from before this migration owe their usage. The plan price is not owed, because
-- the reversal took the bought time back.
UPDATE public.transactions
SET reversal_debt = greatest(0, amount - coalesce(base_price, 0))
WHERE status = 'reversed' AND paid_at IS NOT NULL AND reversed_at IS NOT NULL
  AND reversal_debt = 0;

-- Old reversals followed by another payment are treated as covered, so that nobody is
-- billed for them without a person looking first (see docs/runbooks/billing-0015-checklist.md).
UPDATE public.transactions r
SET arrears_settled_by = (
  SELECT p.id FROM public.transactions p
  WHERE p.company_id = r.company_id AND p.status = 'paid' AND p.created_at > r.reversed_at
  ORDER BY p.created_at LIMIT 1
)
WHERE r.status = 'reversed' AND r.paid_at IS NOT NULL AND r.reversed_at IS NOT NULL
  AND r.arrears_settled_by IS NULL;

CREATE OR REPLACE FUNCTION public.reversed_payment_debt(p_company_id uuid)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT coalesce(sum(t.reversal_debt), 0)
  FROM public.transactions t
  WHERE t.company_id = p_company_id AND t.status = 'reversed'
    AND t.paid_at IS NOT NULL AND t.reversed_at IS NOT NULL AND t.arrears_settled_by IS NULL;
$$;

-- ---------- 2. Open a payment: one at a time per company ----------
-- p_expected_version is companies.updated_at as read by the quote. Every payment, reversal
-- and plan change moves it, so a bill that changed since the quote is refused.
CREATE OR REPLACE FUNCTION public.open_payhero_payment(
  p_company_id uuid,
  p_expected_version timestamptz,
  p_payment jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  co public.companies%ROWTYPE;
  v_id uuid;
BEGIN
  -- Requests for the same company wait here for each other.
  SELECT * INTO co FROM public.companies
  WHERE id = p_company_id AND deleted_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('outcome', 'company_not_found');
  END IF;

  SELECT t.id INTO v_id FROM public.transactions t
  WHERE t.company_id = p_company_id AND t.provider = 'payhero'
    AND t.idempotency_key = p_payment->>'idempotency_key';
  IF FOUND THEN
    RETURN jsonb_build_object('outcome', 'existing', 'transaction_id', v_id);
  END IF;

  -- An M-Pesa prompt lives for about a minute.
  IF EXISTS (
    SELECT 1 FROM public.transactions t
    WHERE t.company_id = p_company_id AND t.provider = 'payhero' AND t.status = 'pending'
      AND t.created_at > now() - interval '2 minutes'
  ) THEN
    RETURN jsonb_build_object('outcome', 'in_progress');
  END IF;

  IF co.updated_at IS DISTINCT FROM p_expected_version THEN
    RETURN jsonb_build_object('outcome', 'stale_quote');
  END IF;

  INSERT INTO public.transactions (
    company_id, provider, status, currency, amount, total_amount, base_price, arrears_amount,
    settles_transaction_ids, visitor_count, included_visitors, extra_visitors,
    extra_visitor_rate, extra_visitor_charges, plan_code, plan_name, billing_months,
    phone_number, idempotency_key, external_reference, tracking_id, callback_token_hash,
    initiated_by, created_at
  )
  SELECT
    p_company_id, 'payhero', 'pending', p.currency, p.amount, p.amount, p.base_price,
    p.arrears_amount, p.settles_transaction_ids, p.visitor_count, p.included_visitors,
    p.extra_visitors, p.extra_visitor_rate, p.extra_visitor_charges, p.plan_code, p.plan_name,
    p.billing_months, p.phone_number, p.idempotency_key, p.external_reference,
    p.external_reference, p.callback_token_hash, p.initiated_by, p.created_at
  FROM jsonb_to_record(p_payment) AS p(
    currency text, amount numeric, base_price numeric, arrears_amount numeric,
    settles_transaction_ids uuid[], visitor_count integer, included_visitors integer,
    extra_visitors integer, extra_visitor_rate numeric, extra_visitor_charges numeric,
    plan_code text, plan_name text, billing_months integer, phone_number text,
    idempotency_key text, external_reference text, callback_token_hash text,
    initiated_by uuid, created_at timestamptz
  )
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('outcome', 'created', 'transaction_id', v_id);
END $$;

-- ---------- 3. Credit a payment ----------
CREATE OR REPLACE FUNCTION public.mark_payhero_payment_paid(
  p_transaction_id uuid,
  p_source text,
  p_provider_amount numeric DEFAULT NULL,
  p_receipt text DEFAULT NULL,
  p_payload jsonb DEFAULT NULL,
  p_actor_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  tx public.transactions%ROWTYPE;
  co public.companies%ROWTYPE;
  v_now timestamptz := now();
  v_receipt text := nullif(btrim(p_receipt), '');
  v_external text := nullif(btrim(coalesce(
    p_payload->>'external_reference', p_payload->>'ExternalReference')), '');
  v_refs text[];
  v_ref text;
  v_months integer;
  v_from timestamptz;
  v_until timestamptz;
  v_debt numeric;
  v_keep_state boolean;
BEGIN
  SELECT * INTO tx FROM public.transactions
  WHERE id = p_transaction_id AND provider = 'payhero'
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('outcome', 'not_found');
  END IF;

  IF tx.status = 'paid' THEN
    RETURN jsonb_build_object('outcome', 'already_paid', 'status', 'paid');
  END IF;
  -- Final: a late or replayed success must not credit a reversed payment again.
  IF tx.status = 'reversed' THEN
    RETURN jsonb_build_object('outcome', 'rejected_reversed', 'status', 'reversed');
  END IF;
  -- failed and cancelled are allowed: M-Pesa can confirm after our own timeout, and the
  -- customer's money has then moved. Every check below still applies.
  IF tx.status NOT IN ('pending', 'failed', 'cancelled') THEN
    RETURN jsonb_build_object('outcome', 'rejected_status', 'status', tx.status);
  END IF;

  -- Is this answer about our payment? Checked before the amount, so that an answer about
  -- another payment cannot mark this one as failed.
  IF v_external IS NULL OR nullif(tx.external_reference, '') IS NULL THEN
    RETURN jsonb_build_object('outcome', 'reference_missing', 'status', tx.status);
  END IF;
  IF v_external <> tx.external_reference THEN
    RETURN jsonb_build_object('outcome', 'reference_mismatch', 'status', tx.status);
  END IF;

  IF p_provider_amount IS NULL THEN
    RETURN jsonb_build_object('outcome', 'amount_missing', 'status', tx.status);
  END IF;
  IF p_provider_amount <> tx.amount THEN
    IF tx.failure_reason IS DISTINCT FROM 'amount_mismatch' THEN
      UPDATE public.transactions SET
        status = 'failed', failure_reason = 'amount_mismatch',
        raw_callback_payload = p_payload, updated_at = v_now
      WHERE id = tx.id;
      INSERT INTO public.audit_logs
        (company_id, actor_id, actor_role, action, resource_type, resource_id, metadata)
      VALUES
        (tx.company_id, p_actor_id, CASE WHEN p_actor_id IS NULL THEN 'system' END,
         'PAYMENT_AMOUNT_MISMATCH', 'transaction', tx.id::text,
         jsonb_build_object('expected', tx.amount, 'received', p_provider_amount, 'source', p_source));
    END IF;
    RETURN jsonb_build_object('outcome', 'amount_mismatch', 'status', 'failed');
  END IF;

  -- One M-Pesa payment may settle one transaction. The locks make a parallel call for
  -- another row with the same reference wait, so that it then sees this one as paid.
  SELECT coalesce(array_agg(DISTINCT r ORDER BY r), '{}') INTO v_refs
  FROM unnest(ARRAY[nullif(btrim(tx.provider_reference), ''), v_receipt]) AS r
  WHERE r IS NOT NULL;
  FOREACH v_ref IN ARRAY v_refs LOOP
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('payhero:' || v_ref, 0));
  END LOOP;
  IF EXISTS (
    SELECT 1 FROM public.transactions o
    WHERE o.provider = 'payhero' AND o.id <> tx.id AND o.status IN ('paid', 'reversed')
      AND (o.provider_reference = ANY (v_refs) OR o.mpesa_receipt_number = ANY (v_refs)
           OR o.external_reference = tx.external_reference)
  ) THEN
    RETURN jsonb_build_object('outcome', 'duplicate_reference', 'status', tx.status);
  END IF;

  SELECT * INTO STRICT co FROM public.companies WHERE id = tx.company_id FOR UPDATE;

  -- 0 is valid: settling extra visitors on a monthly plan buys no additional time.
  v_months := greatest(0, coalesce(tx.billing_months, 1));
  v_from := greatest(v_now, coalesce(co.subscription_ends_at, v_now));
  IF coalesce(tx.base_price, 0) > 0 THEN
    -- Time was bought: add all of it after whatever is left.
    v_until := v_from + make_interval(months => v_months);
  ELSE
    -- Usage-only bill: keeps the account current from today. Not added on top of
    -- remaining time, or many small payments would build up free months.
    v_until := greatest(v_from, v_now + make_interval(months => v_months));
  END IF;

  UPDATE public.transactions SET
    status = 'paid',
    failure_reason = NULL,
    paid_at = v_now,
    mpesa_receipt_number = coalesce(v_receipt, mpesa_receipt_number),
    raw_callback_payload = p_payload,
    billing_period_key = to_char(v_now AT TIME ZONE 'UTC', 'YYYY-MM'),
    billing_period_start = v_from,
    billing_period_end = v_until,
    credited_from = v_from,
    credited_until = v_until,
    current_balance = 0,
    updated_at = v_now
  WHERE id = tx.id;

  -- Only the reversals this bill was calculated with. One that happened later stays owed.
  UPDATE public.transactions SET arrears_settled_by = tx.id
  WHERE id = ANY (tx.settles_transaction_ids) AND company_id = tx.company_id
    AND status = 'reversed' AND arrears_settled_by IS NULL;
  v_debt := public.reversed_payment_debt(tx.company_id);
  v_keep_state := v_debt > 0 OR co.subscription_status = 'pending_approval';

  UPDATE public.companies SET
    -- A payment never lifts an administrator's hard lock, skips approval, or unlocks a
    -- company that still owes for a reversed payment.
    is_locked = CASE
      WHEN v_keep_state OR coalesce(co.hard_locked, false) THEN co.is_locked ELSE false END,
    subscription_status = CASE WHEN v_keep_state THEN co.subscription_status ELSE 'paid' END,
    subscription_ends_at = v_until,
    usage_billable_from = coalesce(co.usage_billable_from, CASE
      WHEN co.subscription_status = 'trial' THEN least(v_now, co.subscription_ends_at) END),
    billing_period_start = v_from,
    billing_period_end = v_until,
    current_balance = v_debt,
    last_payment_at = v_now,
    last_payment_amount = tx.amount,
    amount_paid = coalesce(co.amount_paid, 0) + tx.amount,
    updated_at = v_now
  WHERE id = co.id;

  INSERT INTO public.audit_logs
    (company_id, actor_id, actor_role, action, resource_type, resource_id, metadata)
  VALUES
    (tx.company_id, p_actor_id, CASE WHEN p_actor_id IS NULL THEN 'system' END,
     'PAYMENT_CONFIRMED', 'transaction', tx.id::text,
     jsonb_build_object('amount', tx.amount, 'months', v_months, 'plan_code', tx.plan_code,
       'previous_status', tx.status, 'subscription_ends_at', v_until, 'source', p_source,
       'arrears', tx.arrears_amount, 'still_owed', v_debt));

  RETURN jsonb_build_object('outcome', 'credited', 'status', 'paid', 'subscription_ends_at', v_until);
END $$;

-- ---------- 4. Reverse a payment ----------
CREATE OR REPLACE FUNCTION public.reverse_payhero_payment(
  p_transaction_id uuid,
  p_source text,
  p_payload jsonb DEFAULT NULL,
  p_actor_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  tx public.transactions%ROWTYPE;
  co public.companies%ROWTYPE;
  v_now timestamptz := now();
  v_ends timestamptz;
  v_active boolean;
  v_debt numeric;
BEGIN
  SELECT * INTO tx FROM public.transactions
  WHERE id = p_transaction_id AND provider = 'payhero'
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('outcome', 'not_found');
  END IF;
  IF tx.status = 'reversed' THEN
    RETURN jsonb_build_object('outcome', 'already_reversed', 'status', 'reversed');
  END IF;

  UPDATE public.transactions SET
    status = 'reversed', reversed_at = v_now,
    -- paid_at marks a payment that was credited; very old rows may lack it.
    paid_at = CASE WHEN tx.status = 'paid' THEN coalesce(tx.paid_at, tx.created_at) ELSE tx.paid_at END,
    raw_callback_payload = coalesce(p_payload, raw_callback_payload), updated_at = v_now
  WHERE id = tx.id;

  IF tx.status = 'paid' THEN
    SELECT * INTO STRICT co FROM public.companies WHERE id = tx.company_id FOR UPDATE;

    -- What this bill charged is owed again, except:
    --   * arrears it repaid: those reversals are opened again below;
    --   * a plan price that the next quote asks for anyway (the monthly price, while the
    --     company is still on that plan) or that bought time now taken back (a fixed plan).
    -- After a plan change nothing else would ask for the month that was used.
    UPDATE public.transactions SET reversal_debt = greatest(0, tx.amount - tx.arrears_amount - CASE
      WHEN lower(co.plan_tier::text) = lower(tx.plan_code)
        OR EXISTS (SELECT 1 FROM public.billing_plans b WHERE b.code = tx.plan_code)
      THEN coalesce(tx.base_price, 0) ELSE 0 END)
    WHERE id = tx.id;
    -- Whatever this payment had covered is owed again.
    UPDATE public.transactions SET arrears_settled_by = NULL WHERE arrears_settled_by = tx.id;
    v_debt := public.reversed_payment_debt(tx.company_id);

    -- Rows credited before 0010 have no recorded credit; the old code always gave one
    -- month from paid_at.
    v_ends := co.subscription_ends_at - CASE
      WHEN tx.credited_until IS NOT NULL THEN tx.credited_until - tx.credited_from
      ELSE coalesce(tx.paid_at, tx.created_at) + interval '1 month' - coalesce(tx.paid_at, tx.created_at)
    END;
    v_active := coalesce(v_ends > v_now, false);

    UPDATE public.companies SET
      subscription_ends_at = v_ends,
      amount_paid = greatest(0, coalesce(co.amount_paid, 0) - tx.amount),
      current_balance = v_debt,
      subscription_status = CASE
        WHEN v_active OR co.subscription_status = 'pending_approval'
        THEN co.subscription_status ELSE 'unpaid' END,
      is_locked = coalesce(co.is_locked, false) OR NOT v_active,
      updated_at = v_now
    WHERE id = co.id;
  END IF;

  INSERT INTO public.audit_logs
    (company_id, actor_id, actor_role, action, resource_type, resource_id, metadata)
  VALUES
    (tx.company_id, p_actor_id, CASE WHEN p_actor_id IS NULL THEN 'system' END,
     'PAYMENT_REVERSED', 'transaction', tx.id::text,
     jsonb_build_object('amount', tx.amount, 'previous_status', tx.status,
       'was_credited', tx.status = 'paid', 'subscription_ends_at', v_ends,
       'still_owed', v_debt, 'source', p_source));

  RETURN jsonb_build_object('outcome', 'reversed', 'status', 'reversed', 'subscription_ends_at', v_ends);
END $$;

-- ---------- 5. Service role only ----------
REVOKE ALL ON FUNCTION public.reversed_payment_debt(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.open_payhero_payment(uuid, timestamptz, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mark_payhero_payment_paid(uuid, text, numeric, text, jsonb, uuid)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reverse_payhero_payment(uuid, text, jsonb, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reversed_payment_debt(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.open_payhero_payment(uuid, timestamptz, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_payhero_payment_paid(uuid, text, numeric, text, jsonb, uuid)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.reverse_payhero_payment(uuid, text, jsonb, uuid) TO service_role;

COMMIT;
