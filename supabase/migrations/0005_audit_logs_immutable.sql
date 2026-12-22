-- 0005_audit_logs_immutable.sql
-- Harden audit_logs so authenticated/client roles cannot INSERT, UPDATE, or DELETE logs.
-- The previous 0001 migration left a FOR ALL policy on audit_logs; this drops it and
-- replaces it with a SELECT-only policy. Service-role API routes bypass RLS and remain
-- the only writers (append-only, tamper-evident audit trail).

-- Idempotent re-run: drops prior policy variants before recreating SELECT-only policy.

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

-- Explicitly revoke table-level mutating privileges from authenticated/anon roles so
-- even a future permissive policy cannot be exploited through direct SQL.
REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM anon, authenticated;

COMMENT ON POLICY "audit_logs_company_select" ON public.audit_logs IS 'Authenticated users may only read audit logs for their own company; all writes go through service-role API routes.';
