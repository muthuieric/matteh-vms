# Billing hardening (0015): test and release checklist

`0015_billing_hardening.sql` has been parsed but **never run on any database**. Work through
parts 1 to 3 on a scratch or staging database first. Do not release billing until every box
in them is ticked.

The billing audit items this covers:

| Item | Problem | Now |
| --- | --- | --- |
| A | Changing plan reduced a debt (3,000 became 500) | The change is refused until the usage is paid |
| B | Buying a fixed plan wiped the usage owed | The usage and any reversed debt are added to the price |
| C | A later payment erased the debt of a reversed one, or left the account locked with nothing to pay | The debt is recorded on the reversed payment until a bill that includes it is paid |
| D | Payments were credited without an amount, with 119.60 for 120, or on an unclear status | Needs the word SUCCESS, the exact amount and our own external reference |
| E | Five tabs sent five M-Pesa prompts | One open prompt per company, enforced in the database |
| F | Two rows with one PayHero reference were both credited | Locked per reference and per M-Pesa receipt |

## 1. SQL tests (scratch or staging)

- [ ] Build a scratch database from all migrations, in numeric order, including `0015`.
- [ ] Run the test file. It rolls itself back, and refuses to start without the setting:

```bash
PGOPTIONS='-c vms.billing_test=scratch' psql "$SCRATCH_DB_URL" -v ON_ERROR_STOP=1 \
  -f supabase/tests/0015_billing_hardening_test.sql
```

- [ ] The last notice is `0015: all tests passed`.

## 2. Parallel tests (scratch or staging)

One script cannot test locking, so use two `psql` sessions. Set up once:

```sql
INSERT INTO companies (id, name, plan_tier, subscription_status)
VALUES ('c0000000-0000-4000-8000-000000000015', 'parallel-test', 'basic', 'unpaid');
INSERT INTO transactions (id, company_id, provider, status, amount, total_amount, base_price,
  billing_months, plan_code, external_reference, provider_reference, created_at)
SELECT ('d0000000-0000-4000-8000-00000000000' || n)::uuid,
  'c0000000-0000-4000-8000-000000000015', 'payhero', 'pending', 15, 15, 0, 1, 'basic',
  'EXT-' || n, CASE WHEN n = 1 THEN 'PH-ONE' ELSE 'PH-SHARED' END, now() - interval '10 minutes'
FROM generate_series(1, 3) AS n;
```

**Same payment twice.** In session 1 run this and leave it open:

```sql
BEGIN;
SELECT mark_payhero_payment_paid('d0000000-0000-4000-8000-000000000001', 'test', 15, NULL,
  '{"external_reference":"EXT-1"}');
```

- [ ] The same `SELECT` in session 2 waits. After `COMMIT` in session 1 it returns `already_paid`.

**Two payments with one PayHero reference (F).** Repeat with row `...0002` and `EXT-2` in
session 1, and row `...0003` and `EXT-3` in session 2.

- [ ] Session 2 waits, then returns `duplicate_reference`.
- [ ] `SELECT amount_paid FROM companies WHERE id = 'c0000000-0000-4000-8000-000000000015'` is 30, not 45.

**Clean up** (scratch or staging only):

- [ ] Delete the three transactions, then the test company. Its audit rows stay, because the
      audit trail is append-only.

## 3. Tests through the application (staging, PayHero mocked or real)

Usage costs KES 3 per checked-in visitor on Basic. Premium is KES 500 with 1,000 included.

**A and B: no discount on a debt**

- [ ] Basic company with 1,000 checked-in visitors: the billing page shows 3,000.
- [ ] `POST /api/companies/update-plan` to Premium, as company admin and as super admin: 409 `usage_unpaid`. The page still shows 3,000.
- [ ] After paying 3,000 the change succeeds, and Premium shows 500, not 500 plus old usage.
- [ ] With a KES 10 row in `billing_plans` and 3,000 owed, `initiate` with that `planCode` asks for 3,010. Remove the row afterwards.

**C: reversed payments** (needs a mock that answers `REVERSED`, then a recheck of that reference)

- [ ] Pay 120, later pay 30, reverse the 120: 120 is owed and has its own line on the page.
- [ ] Add one visitor: 123 is due. Paying 123 unlocks the account and the next quote is 0.
- [ ] Reverse the 123 too: 123 is owed again.
- [ ] Send SUCCESS again for a reversed payment: nothing changes.

**D: strict verification** (mock PayHero's status answer)

- [ ] SUCCESS without `amount`: stays pending, nothing credited, error in the log.
- [ ] SUCCESS with 119.60 for 120: failed, `PAYMENT_AMOUNT_MISMATCH` in `audit_logs`, not credited.
- [ ] SUCCESS with another `external_reference`, or none: not credited, error in the log.
- [ ] Unknown or missing status with `ResultCode: 0`: stays pending.
- [ ] FAILED first, then SUCCESS with the right amount and reference: credited once.
- [ ] The same after CANCELLED.

**E: many tabs**

- [ ] Send five `initiate` requests at once with five different idempotency keys: one 201, four 409 `payment_in_progress`, and one prompt on the phone.
- [ ] After two minutes a new attempt is accepted.

**One real payment. Do not skip this one.**

- [ ] Pay a small real amount on staging. In `transactions.raw_callback_payload`, PayHero's answer contains `amount` and `external_reference`, and the external reference equals the one on the row. If PayHero leaves either out, **no payment will be credited**, so stop here.
- [ ] `amount` equals what was charged, without fees added or taken off.

## 4. Checks on the live database before applying (read-only)

```sql
-- Reversed payments. Decide by hand which ones are still owed.
SELECT id, company_id, amount, base_price, paid_at, reversed_at
FROM transactions WHERE status = 'reversed' ORDER BY reversed_at;

-- Open payments. Rows without external_reference can no longer be credited automatically.
SELECT id, company_id, status, amount, external_reference, created_at
FROM transactions WHERE provider = 'payhero' AND status = 'pending' ORDER BY created_at DESC;

-- References already credited more than once: should return no rows.
SELECT provider_reference, count(*), sum(amount) FROM transactions
WHERE provider = 'payhero' AND status IN ('paid', 'reversed') AND provider_reference IS NOT NULL
GROUP BY 1 HAVING count(*) > 1;
SELECT mpesa_receipt_number, count(*), sum(amount) FROM transactions
WHERE status IN ('paid', 'reversed') AND mpesa_receipt_number IS NOT NULL
GROUP BY 1 HAVING count(*) > 1;

-- Balances stored by the old code. The new code does not use them to block a plan change.
SELECT id, name, plan_tier, subscription_status, is_locked, current_balance
FROM companies WHERE current_balance > 0;
```

- [ ] No payment is pending for a company that has a reversed payment. Such a bill already includes the reversed usage, and the debt would then be asked for twice.

## 5. Release

- [ ] Take a backup.
- [ ] `0008` to `0012` are applied.
- [ ] Apply `0015`, **before** the application. The new application needs its columns and functions.
- [ ] Deploy the application straight after. The old application still works with `0015`, but does not know about reversed debts.
- [ ] Apply `0013` as described in `supabase/migrations/README.md`. Until then, browsers can still read billing rows directly.

Then check:

```sql
-- Old reversals that 0015 assumed were covered by a later payment. To make one owed again:
--   UPDATE transactions SET arrears_settled_by = NULL WHERE id = '...';
SELECT id, company_id, amount, reversal_debt, arrears_settled_by
FROM transactions WHERE status = 'reversed' AND arrears_settled_by IS NOT NULL;

-- Debts that customers will now see.
SELECT id, name, reversed_payment_debt(id) AS owed FROM companies
WHERE reversed_payment_debt(id) > 0;

-- Must be false in every row.
SELECT p.proname, r.role, has_function_privilege(r.role, p.oid, 'EXECUTE') AS may_run
FROM pg_proc p CROSS JOIN (VALUES ('anon'), ('authenticated')) AS r(role)
WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('open_payhero_payment',
  'mark_payhero_payment_paid', 'reverse_payhero_payment', 'reversed_payment_debt');
```

- [ ] During the first days, search the logs for `Payment could not be settled` and `external reference`. Each hit may be a customer who paid and was not credited.

## 6. Rolling back

1. Deploy the previous application.
2. Run `0010_payment_rpc.sql` again. This is safe: it only replaces the two payment functions.
3. Leave the new columns and `open_payhero_payment` in place. The old application ignores them.

This brings back problems A to F.

## Known limits

- **Reversals:** PayHero documents only QUEUED, SUCCESS and FAILED. A reversal made at PayHero
  or Safaricom may never reach the application, and there is no button to record one.
- **Two real payments:** if a prompt older than two minutes is confirmed after a second one was
  paid, both are credited, because the customer paid both. The second needs a manual refund.
- **Timeouts:** when PayHero does not answer the first request, only our external reference is
  known. PayHero may not find the payment by it, and then someone must check by hand.
- **Fixed plans:** `billing_plans` is empty. Before filling it, decide what a fixed plan means
  for a Premium company, which is still asked for its monthly price afterwards. A reversed
  fixed plan takes the time back and can lock the account until a plan is bought again.
