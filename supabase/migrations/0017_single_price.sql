-- 0017: one price per visitor for everyone. Moves companies on Premium or Custom to it.
--
-- Visitors from before this moment are not charged, because the old plan covered them. Neither
-- are visitors in time that was already paid for or given as a trial (subscription_ends_at).
-- Debts of reversed payments stay owed. Needs 0015. Apply it AFTER the application release
-- with the single price; the release before it would bill these companies as Basic.
-- Can be run again: it then finds nothing to change.

BEGIN;

DO $$
BEGIN
  -- Such a payment was calculated with the old plan. Let it finish first.
  IF EXISTS (
    SELECT 1 FROM public.transactions t
    JOIN public.companies c ON c.id = t.company_id
    WHERE t.status = 'pending' AND t.created_at > now() - interval '15 minutes'
      AND lower(btrim(c.plan_tier::text)) IN ('premium', 'custom')
  ) THEN
    RAISE EXCEPTION 'A company on an old plan is paying right now. Try again in 15 minutes.';
  END IF;
END $$;

WITH old AS (
  SELECT id, lower(btrim(plan_tier::text)) AS plan
  FROM public.companies
  WHERE lower(btrim(plan_tier::text)) IN ('premium', 'custom')
  FOR UPDATE
), moved AS (
  UPDATE public.companies c SET
    plan_tier = 'basic',
    -- greatest() leaves out values that are NULL.
    usage_billable_from = greatest(
      now(),
      c.usage_billable_from,
      CASE WHEN c.subscription_status::text IN ('paid', 'trial') THEN c.subscription_ends_at END
    ),
    updated_at = now()
  FROM old
  WHERE c.id = old.id
  RETURNING c.id, old.plan, c.usage_billable_from
)
INSERT INTO public.audit_logs (company_id, actor_role, action, resource_type, resource_id, metadata)
SELECT id, 'system', 'COMPANY_PLAN_CHANGED', 'company', id::text,
       jsonb_build_object('from', plan, 'to', 'basic', 'billable_from', usage_billable_from,
                          'source', 'migration_0017')
FROM moved;

COMMIT;
