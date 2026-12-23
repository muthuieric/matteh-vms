-- Tests for 0015_billing_hardening.sql. SCRATCH OR STAGING DATABASE ONLY, never live.
-- Everything runs in one transaction that is rolled back.
--
--   PGOPTIONS='-c vms.billing_test=scratch' psql "$SCRATCH_DB_URL" -v ON_ERROR_STOP=1 \
--     -f supabase/tests/0015_billing_hardening_test.sql
--
-- Success: the last notice is "0015: all tests passed". Any failure stops with an error.

BEGIN;

DO $$ BEGIN
  IF current_setting('vms.billing_test', true) IS DISTINCT FROM 'scratch' THEN
    RAISE EXCEPTION 'Refused: set vms.billing_test=scratch, on a scratch or staging database only.';
  END IF;
END $$;

-- An open payment as the application saves it.
CREATE FUNCTION pg_temp.new_tx(
  p_company uuid, p_key text, p_amount numeric, p_base numeric DEFAULT 0,
  p_arrears numeric DEFAULT 0, p_settles uuid[] DEFAULT '{}', p_plan text DEFAULT 'basic',
  p_ref text DEFAULT NULL
) RETURNS uuid LANGUAGE sql AS $$
  INSERT INTO public.transactions (company_id, provider, status, currency, amount, total_amount,
    base_price, arrears_amount, settles_transaction_ids, plan_code, billing_months,
    idempotency_key, external_reference, provider_reference, created_at)
  VALUES (p_company, 'payhero', 'pending', 'KES', p_amount, p_amount, p_base, p_arrears,
    p_settles, p_plan, 1, p_key, 'EXT-' || p_key, coalesce(p_ref, 'PH-' || p_key),
    now() - interval '10 minutes')
  RETURNING id
$$;

CREATE FUNCTION pg_temp.pay(p_tx uuid, p_amount numeric, p_ext text, p_receipt text DEFAULT NULL)
RETURNS text LANGUAGE sql AS $$
  SELECT public.mark_payhero_payment_paid(p_tx, 'test', p_amount, p_receipt,
    jsonb_build_object('status', 'SUCCESS', 'external_reference', p_ext))->>'outcome'
$$;

CREATE FUNCTION pg_temp.is(p_name text, p_got text, p_want text) RETURNS void
LANGUAGE plpgsql AS $$ BEGIN
  IF p_got IS DISTINCT FROM p_want THEN
    RAISE EXCEPTION 'FAILED: % (got %, expected %)', p_name, p_got, p_want;
  END IF;
  RAISE NOTICE 'ok: %', p_name;
END $$;

DO $$
DECLARE
  c uuid; t uuid; t2 uuid; t3 uuid; r jsonb; v timestamptz;
  s record;
BEGIN
  -- ---------- D: strict crediting ----------
  INSERT INTO public.companies (name, plan_tier, subscription_status, is_locked, subscription_ends_at)
  VALUES ('billing-test-1', 'basic', 'unpaid', true, now() - interval '1 day') RETURNING id INTO c;
  t := pg_temp.new_tx(c, 'd1', 120);
  PERFORM pg_temp.is('no external reference', pg_temp.pay(t, 120, NULL), 'reference_missing');
  PERFORM pg_temp.is('wrong external reference', pg_temp.pay(t, 120, 'EXT-other'), 'reference_mismatch');
  PERFORM pg_temp.is('no amount', pg_temp.pay(t, NULL, 'EXT-d1'), 'amount_missing');
  SELECT status INTO s FROM public.transactions WHERE id = t;
  PERFORM pg_temp.is('refusals leave it pending', s.status, 'pending');
  PERFORM pg_temp.is('119.60 for 120', pg_temp.pay(t, 119.60, 'EXT-d1'), 'amount_mismatch');
  SELECT is_locked, amount_paid INTO s FROM public.companies WHERE id = c;
  PERFORM pg_temp.is('nothing credited so far', s.is_locked || '/' || coalesce(s.amount_paid, 0)::numeric(12, 0), 'true/0');
  PERFORM pg_temp.is('no amount after a mismatch', pg_temp.pay(t, NULL, 'EXT-d1'), 'amount_missing');
  PERFORM pg_temp.is('late SUCCESS after failed, exact', pg_temp.pay(t, 120, 'EXT-d1'), 'credited');
  PERFORM pg_temp.is('repeated SUCCESS', pg_temp.pay(t, 120, 'EXT-d1'), 'already_paid');
  SELECT is_locked, amount_paid INTO s FROM public.companies WHERE id = c;
  PERFORM pg_temp.is('credited once, unlocked', s.is_locked || '/' || s.amount_paid::numeric(12, 0), 'false/120');

  t2 := pg_temp.new_tx(c, 'd2', 50);
  UPDATE public.transactions SET status = 'cancelled' WHERE id = t2;
  PERFORM pg_temp.is('late SUCCESS after cancelled, wrong reference', pg_temp.pay(t2, 50, 'EXT-x'), 'reference_mismatch');
  PERFORM pg_temp.is('late SUCCESS after cancelled, exact', pg_temp.pay(t2, 50, 'EXT-d2'), 'credited');

  -- ---------- F: one PayHero payment, one credit (one after the other) ----------
  t := pg_temp.new_tx(c, 'f1', 30, p_ref => 'PH-SHARED');
  t2 := pg_temp.new_tx(c, 'f2', 30, p_ref => 'PH-SHARED');
  PERFORM pg_temp.is('shared reference, first', pg_temp.pay(t, 30, 'EXT-f1', 'RCPT-F'), 'credited');
  PERFORM pg_temp.is('shared reference, second', pg_temp.pay(t2, 30, 'EXT-f2'), 'duplicate_reference');
  t3 := pg_temp.new_tx(c, 'f3', 30);
  PERFORM pg_temp.is('same M-Pesa receipt', pg_temp.pay(t3, 30, 'EXT-f3', 'RCPT-F'), 'duplicate_reference');

  -- ---------- C: a reversed debt survives a later payment ----------
  INSERT INTO public.companies (name, plan_tier, subscription_status, is_locked, subscription_ends_at)
  VALUES ('billing-test-2', 'basic', 'unpaid', true, now() - interval '1 day') RETURNING id INTO c;
  t := pg_temp.new_tx(c, 'c1', 120);
  PERFORM pg_temp.pay(t, 120, 'EXT-c1');
  t2 := pg_temp.new_tx(c, 'c2', 30);
  PERFORM pg_temp.pay(t2, 30, 'EXT-c2');
  PERFORM public.reverse_payhero_payment(t, 'test');
  PERFORM pg_temp.is('120 owed after the reversal', public.reversed_payment_debt(c)::numeric(12, 0)::text, '120');
  PERFORM pg_temp.is('reversed is final', pg_temp.pay(t, 120, 'EXT-c1'), 'rejected_reversed');
  UPDATE public.companies SET is_locked = true, subscription_status = 'unpaid' WHERE id = c;

  t3 := pg_temp.new_tx(c, 'c3', 3);
  PERFORM pg_temp.is('a KES 3 bill without the debt', pg_temp.pay(t3, 3, 'EXT-c3'), 'credited');
  SELECT is_locked, subscription_status, current_balance INTO s FROM public.companies WHERE id = c;
  PERFORM pg_temp.is('does not unlock or erase the 120',
    s.is_locked || '/' || s.subscription_status || '/' || s.current_balance::numeric(12, 0), 'true/unpaid/120');

  t2 := pg_temp.new_tx(c, 'c4', 126, p_arrears => 120, p_settles => ARRAY[t]);
  PERFORM pg_temp.pay(t2, 126, 'EXT-c4');
  SELECT is_locked, current_balance INTO s FROM public.companies WHERE id = c;
  PERFORM pg_temp.is('paying the debt unlocks', s.is_locked || '/' || s.current_balance::numeric(12, 0), 'false/0');
  PERFORM public.reverse_payhero_payment(t2, 'test');
  PERFORM pg_temp.is('reversing that payment: 120 + its own 6', public.reversed_payment_debt(c)::numeric(12, 0)::text, '126');
  PERFORM pg_temp.is('second reversal is a no-op', public.reverse_payhero_payment(t2, 'test')->>'outcome', 'already_reversed');

  -- ---------- C: the plan price of a reversed monthly bill ----------
  INSERT INTO public.companies (name, plan_tier, subscription_status, subscription_ends_at)
  VALUES ('billing-test-3', 'premium', 'paid', now()) RETURNING id INTO c;
  t := pg_temp.new_tx(c, 'p1', 530, p_base => 500, p_plan => 'premium');
  PERFORM pg_temp.pay(t, 530, 'EXT-p1');
  PERFORM public.reverse_payhero_payment(t, 'test');
  PERFORM pg_temp.is('still on Premium: only the extras', public.reversed_payment_debt(c)::numeric(12, 0)::text, '30');
  t2 := pg_temp.new_tx(c, 'p2', 530, p_base => 500, p_arrears => 30, p_settles => ARRAY[t], p_plan => 'premium');
  PERFORM pg_temp.pay(t2, 530, 'EXT-p2');
  UPDATE public.companies SET plan_tier = 'basic' WHERE id = c;
  PERFORM public.reverse_payhero_payment(t2, 'test');
  PERFORM pg_temp.is('after a switch: month and extras', public.reversed_payment_debt(c)::numeric(12, 0)::text, '530');

  -- ---------- A hard lock and approval are never lifted by money ----------
  INSERT INTO public.companies (name, plan_tier, subscription_status, is_locked, hard_locked)
  VALUES ('billing-test-4', 'basic', 'unpaid', true, true) RETURNING id INTO c;
  t := pg_temp.new_tx(c, 'h1', 60);
  PERFORM pg_temp.pay(t, 60, 'EXT-h1');
  SELECT is_locked, hard_locked INTO s FROM public.companies WHERE id = c;
  PERFORM pg_temp.is('hard lock stays', s.is_locked || '/' || s.hard_locked, 'true/true');

  -- ---------- E: one open prompt ----------
  INSERT INTO public.companies (name, plan_tier, subscription_status)
  VALUES ('billing-test-5', 'basic', 'unpaid') RETURNING id, updated_at INTO c, v;
  r := jsonb_build_object('currency', 'KES', 'amount', 120, 'base_price', 0, 'arrears_amount', 0,
    'settles_transaction_ids', '[]'::jsonb, 'visitor_count', 40, 'included_visitors', 0,
    'extra_visitors', 40, 'extra_visitor_rate', 3, 'extra_visitor_charges', 120,
    'plan_code', 'basic', 'plan_name', 'Basic', 'billing_months', 1, 'phone_number', '254700000000',
    'idempotency_key', 'e1', 'external_reference', 'EXT-e1', 'callback_token_hash', 'hash-e1',
    'created_at', now());
  PERFORM pg_temp.is('out-of-date quote',
    public.open_payhero_payment(c, v - interval '1 second', r)->>'outcome', 'stale_quote');
  PERFORM pg_temp.is('first prompt', public.open_payhero_payment(c, v, r)->>'outcome', 'created');
  PERFORM pg_temp.is('same key', public.open_payhero_payment(c, v, r)->>'outcome', 'existing');
  r := r || '{"idempotency_key":"e2","external_reference":"EXT-e2","callback_token_hash":"hash-e2"}';
  PERFORM pg_temp.is('second tab', public.open_payhero_payment(c, v, r)->>'outcome', 'in_progress');
  UPDATE public.transactions SET created_at = now() - interval '3 minutes' WHERE company_id = c;
  PERFORM pg_temp.is('after the prompt expired', public.open_payhero_payment(c, v, r)->>'outcome', 'created');
  PERFORM pg_temp.is('unknown company',
    public.open_payhero_payment(gen_random_uuid(), v, r)->>'outcome', 'company_not_found');

  -- ---------- Service role only ----------
  FOR s IN
    SELECT p.oid::regprocedure::text AS fn, a.role
    FROM pg_proc p CROSS JOIN (VALUES ('anon'), ('authenticated')) AS a(role)
    WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN
      ('open_payhero_payment', 'mark_payhero_payment_paid', 'reverse_payhero_payment', 'reversed_payment_debt')
      AND has_function_privilege(a.role, p.oid, 'EXECUTE')
  LOOP
    RAISE EXCEPTION 'FAILED: % may run %', s.role, s.fn;
  END LOOP;

  RAISE NOTICE '0015: all tests passed';
END $$;

ROLLBACK;
