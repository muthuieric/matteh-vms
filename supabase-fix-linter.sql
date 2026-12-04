-- Unindexed foreign keys: add covering indexes
CREATE INDEX IF NOT EXISTS idx_api_keys_company_id ON public.api_keys(company_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_company_id ON public.audit_logs(company_id);
CREATE INDEX IF NOT EXISTS idx_custom_fields_company_id ON public.custom_fields(company_id);
CREATE INDEX IF NOT EXISTS idx_departments_company_id ON public.departments(company_id);
CREATE INDEX IF NOT EXISTS idx_gates_company_id ON public.gates(company_id);
CREATE INDEX IF NOT EXISTS idx_hosts_company_id ON public.hosts(company_id);
CREATE INDEX IF NOT EXISTS idx_hosts_department_id ON public.hosts(department_id);
CREATE INDEX IF NOT EXISTS idx_hosts_user_id ON public.hosts(user_id);
CREATE INDEX IF NOT EXISTS idx_incident_reports_gate_id ON public.incident_reports(gate_id);
CREATE INDEX IF NOT EXISTS idx_incident_reports_red_flag_id ON public.incident_reports(red_flag_id);
CREATE INDEX IF NOT EXISTS idx_incident_reports_reported_by ON public.incident_reports(reported_by);
CREATE INDEX IF NOT EXISTS idx_incident_reports_reviewed_by ON public.incident_reports(reviewed_by);
CREATE INDEX IF NOT EXISTS idx_incident_reports_visitor_id ON public.incident_reports(visitor_id);
CREATE INDEX IF NOT EXISTS idx_otp_codes_company_id ON public.otp_codes(company_id);
CREATE INDEX IF NOT EXISTS idx_profiles_company_id ON public.profiles(company_id);
CREATE INDEX IF NOT EXISTS idx_profiles_gate_id ON public.profiles(gate_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_company_id ON public.support_tickets(company_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_created_by ON public.support_tickets(created_by);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON public.user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_visitor_passes_company_id ON public.visitor_passes(company_id);
CREATE INDEX IF NOT EXISTS idx_visitor_passes_visitor_id ON public.visitor_passes(visitor_id);
CREATE INDEX IF NOT EXISTS idx_visitors_gate_id ON public.visitors(gate_id);
CREATE INDEX IF NOT EXISTS idx_visitors_guard_id ON public.visitors(guard_id);
CREATE INDEX IF NOT EXISTS idx_visitors_host_id ON public.visitors(host_id);

-- Revoke execute on SECURITY DEFINER functions from anon/authenticated
REVOKE EXECUTE ON FUNCTION public.get_my_company_id() FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_my_role() FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_user_company_id() FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_user_role() FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM anon, authenticated, PUBLIC;

-- Fix overly permissive RLS policy on profiles
DROP POLICY IF EXISTS profiles_view ON public.profiles;
CREATE POLICY profiles_view ON public.profiles FOR SELECT USING ((select auth.uid()) = id OR company_id = (select public.get_user_company_id()));

-- Restore execute for authenticated + service_role (needed by RLS policies), keep anon/public revoked
GRANT EXECUTE ON FUNCTION public.get_user_company_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_user_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_company_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_role() TO authenticated, service_role;
