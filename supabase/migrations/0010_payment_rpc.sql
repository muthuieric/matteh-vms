-- 0010_payment_rpc.sql
-- The only two ways a payment may change a company's subscription. Each runs in one
-- transaction with the audit row, so a crash cannot leave a paid transaction without its
-- credit, or a credit without a record.
--
-- Lock order is always transactions, then companies. Service role only.

BEGIN;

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
  v_months integer;
  v_from timestamptz;
  v_until timestamptz;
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
  -- customer's money has then moved.
  IF tx.status NOT IN ('pending', 'failed', 'cancelled') THEN
    RETURN jsonb_build_object('outcome', 'rejected_status', 'status', tx.status);
  END IF;

  IF p_provider_amount IS NOT NULL AND round(p_provider_amount) <> round(tx.amount) THEN
    IF tx.failure_reason IS DISTINCT FROM 'amount_mismatch' THEN
      UPDATE public.transactions SET
        status = 'failed', failure_reason = 'amount_mismatch',
        raw_callback_payload = coalesce(p_payload, raw_callback_payload), updated_at = v_now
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

  -- One M-Pesa payment may settle one transaction.
  IF tx.provider_reference IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.transactions o
    WHERE o.provider = 'payhero' AND o.id <> tx.id
      AND o.provider_reference = tx.provider_reference
      AND o.status IN ('paid', 'reversed')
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
    mpesa_receipt_number = coalesce(nullif(p_receipt, ''), mpesa_receipt_number),
    raw_callback_payload = coalesce(p_payload, raw_callback_payload),
    billing_period_key = to_char(v_now AT TIME ZONE 'UTC', 'YYYY-MM'),
    billing_period_start = v_from,
    billing_period_end = v_until,
    credited_from = v_from,
    credited_until = v_until,
    current_balance = 0,
    updated_at = v_now
  WHERE id = tx.id;

  UPDATE public.companies SET
    -- A payment never lifts an administrator's hard lock or skips approval.
    is_locked = CASE
      WHEN coalesce(co.hard_locked, false) OR co.subscription_status = 'pending_approval'
      THEN co.is_locked ELSE false END,
    subscription_status = CASE
      WHEN co.subscription_status = 'pending_approval' THEN co.subscription_status ELSE 'paid' END,
    subscription_ends_at = v_until,
    usage_billable_from = coalesce(co.usage_billable_from, CASE
      WHEN co.subscription_status = 'trial' THEN least(v_now, co.subscription_ends_at) END),
    billing_period_start = v_from,
    billing_period_end = v_until,
    current_balance = 0,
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
       'previous_status', tx.status, 'subscription_ends_at', v_until, 'source', p_source));

  RETURN jsonb_build_object('outcome', 'credited', 'status', 'paid', 'subscription_ends_at', v_until);
END $$;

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
    raw_callback_payload = coalesce(p_payload, raw_callback_payload), updated_at = v_now
  WHERE id = tx.id;

  IF tx.status = 'paid' THEN
    SELECT * INTO STRICT co FROM public.companies WHERE id = tx.company_id FOR UPDATE;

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
      current_balance = coalesce(co.current_balance, 0) + tx.amount,
      subscription_status = CASE
        WHEN v_active OR co.subscription_status = 'pending_approval'
        THEN co.subscription_status ELSE 'unpaid' END,
      is_locked = co.is_locked OR NOT v_active,
      updated_at = v_now
    WHERE id = co.id;
  END IF;

  INSERT INTO public.audit_logs
    (company_id, actor_id, actor_role, action, resource_type, resource_id, metadata)
  VALUES
    (tx.company_id, p_actor_id, CASE WHEN p_actor_id IS NULL THEN 'system' END,
     'PAYMENT_REVERSED', 'transaction', tx.id::text,
     jsonb_build_object('amount', tx.amount, 'previous_status', tx.status,
       'was_credited', tx.status = 'paid', 'subscription_ends_at', v_ends, 'source', p_source));

  RETURN jsonb_build_object('outcome', 'reversed', 'status', 'reversed', 'subscription_ends_at', v_ends);
END $$;

REVOKE ALL ON FUNCTION public.mark_payhero_payment_paid(uuid, text, numeric, text, jsonb, uuid)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reverse_payhero_payment(uuid, text, jsonb, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_payhero_payment_paid(uuid, text, numeric, text, jsonb, uuid)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.reverse_payhero_payment(uuid, text, jsonb, uuid) TO service_role;

COMMIT;
