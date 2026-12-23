-- 0012: retention, erasure support and an append-only audit trail (H15, ODPC gaps).
-- Additive for the running application. Apply it, then run
-- scripts/backfill-visitor-privacy.mjs. Plaintext columns are removed by 0014.

-- ---------- Visitors ----------
ALTER TABLE public.visitors
  ADD COLUMN IF NOT EXISTS photo_key text,
  ADD COLUMN IF NOT EXISTS visit_date date;

CREATE INDEX IF NOT EXISTS idx_visitors_photo_key
  ON public.visitors (photo_key) WHERE photo_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_visitors_retention_due
  ON public.visitors (retention_delete_at) WHERE anonymized IS NOT TRUE;
CREATE INDEX IF NOT EXISTS idx_visitors_visit_date
  ON public.visitors (company_id, visit_date) WHERE visit_date IS NOT NULL;

-- Every visitor row gets a deletion date, whichever code path inserts it.
CREATE OR REPLACE FUNCTION public.set_visitor_retention_date()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.retention_delete_at IS NULL THEN
    NEW.retention_delete_at :=
      GREATEST(COALESCE(NEW.visit_date::timestamptz, now()), COALESCE(NEW.created_at, now()))
      + make_interval(days => GREATEST(1, COALESCE(
          (SELECT c.delete_after FROM public.companies c WHERE c.id = NEW.company_id), 180)));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS visitors_set_retention_date ON public.visitors;
CREATE TRIGGER visitors_set_retention_date
  BEFORE INSERT ON public.visitors
  FOR EACH ROW EXECUTE FUNCTION public.set_visitor_retention_date();

UPDATE public.visitors v
   SET retention_delete_at = COALESCE(v.created_at, now())
       + make_interval(days => GREATEST(1, COALESCE(c.delete_after, 180)))
  FROM public.companies c
 WHERE c.id = v.company_id AND v.retention_delete_at IS NULL;

UPDATE public.visitors SET anonymized = false WHERE anonymized IS NULL;
ALTER TABLE public.visitors ALTER COLUMN anonymized SET DEFAULT false;
ALTER TABLE public.visitors ALTER COLUMN anonymized SET NOT NULL;
ALTER TABLE public.visitors ALTER COLUMN retention_delete_at SET NOT NULL;

-- ---------- Audit trail ----------
-- Deleting a company keeps its audit rows; only the reference is cleared.
ALTER TABLE public.audit_logs DROP CONSTRAINT IF EXISTS audit_logs_company_id_fkey;
ALTER TABLE public.audit_logs
  ADD CONSTRAINT audit_logs_company_id_fkey
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE SET NULL;

-- Earlier releases wrote names, emails and IP addresses into metadata. Remove
-- them once, before the table becomes append-only.
DROP TRIGGER IF EXISTS audit_logs_append_only ON public.audit_logs;
DROP TRIGGER IF EXISTS audit_logs_no_truncate ON public.audit_logs;
UPDATE public.audit_logs
   SET metadata = metadata - ARRAY['host_email', 'visitor_name', 'hostEmail', 'visitorName',
                                   'email', 'phone', 'name', 'company_name', 'companyName',
                                   'ip_address', 'ip', 'subject', 'previous_name']
 WHERE metadata ?| ARRAY['host_email', 'visitor_name', 'hostEmail', 'visitorName',
                         'email', 'phone', 'name', 'company_name', 'companyName',
                         'ip_address', 'ip', 'subject', 'previous_name'];

CREATE OR REPLACE FUNCTION public.audit_logs_block_changes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  -- The only permitted change: ON DELETE SET NULL clearing company_id after the
  -- company itself is gone. Every other column must be unchanged.
  IF TG_OP = 'UPDATE'
     AND OLD.company_id IS NOT NULL
     AND NEW.company_id IS NULL
     AND (to_jsonb(NEW) - 'company_id') = (to_jsonb(OLD) - 'company_id')
     AND NOT EXISTS (SELECT 1 FROM public.companies c WHERE c.id = OLD.company_id)
  THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'audit_logs is append-only' USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER audit_logs_append_only
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.audit_logs_block_changes();
CREATE TRIGGER audit_logs_no_truncate
  BEFORE TRUNCATE ON public.audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION public.audit_logs_block_changes();

REVOKE ALL ON FUNCTION public.set_visitor_retention_date() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.audit_logs_block_changes() FROM PUBLIC, anon, authenticated;

-- ---------- Erasure ----------
-- The single definition of "erased", used for retention and for data-subject
-- requests. The audit row and the erasure commit together or not at all. The
-- caller deletes the photo file first. The visit itself (times, gate, status)
-- stays, because it is part of the security log and the bill.
-- 0014 replaces this function when it drops the legacy columns.
CREATE OR REPLACE FUNCTION public.erase_visitor(
  p_visitor_id uuid,
  p_reason text,
  p_actor_id uuid DEFAULT NULL,
  p_actor_role text DEFAULT 'system'
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v public.visitors%ROWTYPE;
  v_reports integer;
BEGIN
  IF p_reason NOT IN ('retention_period_ended', 'data_subject_request', 'recorded_in_error', 'consent_withdrawn') THEN
    RAISE EXCEPTION 'unknown erasure reason' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT * INTO v FROM public.visitors WHERE id = p_visitor_id FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF v.anonymized THEN RETURN 'already_erased'; END IF;
  IF v.status = 'checked_in' THEN RETURN 'still_inside'; END IF;

  UPDATE public.visitors SET
    name = 'Erased visitor',
    phone = NULL, id_number = NULL, vehicle_reg = NULL, photo_url = NULL,
    otp_code = NULL, otp_expires_at = NULL,
    pass_token = NULL, pass_code = NULL, pass_expired_at = NULL,
    phone_encrypted = NULL, id_number_encrypted = NULL, vehicle_reg_encrypted = NULL,
    phone_hash = NULL, id_number_hash = NULL, vehicle_reg_hash = NULL,
    phone_last4 = NULL, id_number_last4 = NULL, vehicle_reg_last4 = NULL,
    document_type = NULL, photo_key = NULL, custom_data = '{}'::jsonb,
    host_id = NULL, host_name = NULL, purpose = NULL,
    status = CASE WHEN status IN ('pending', 'pre_registered') THEN 'auto_checked_out' ELSE status END,
    anonymized = true, anonymized_at = now()
  WHERE id = p_visitor_id;

  DELETE FROM public.otp_codes WHERE visitor_id = p_visitor_id;
  DELETE FROM public.visitor_passes WHERE visitor_id = p_visitor_id;

  -- Report text is free text about the visitor. Type, urgency and times remain.
  UPDATE public.incident_reports
     SET description = '[Removed when the visitor was erased]', action_taken = NULL, admin_notes = NULL
   WHERE visitor_id = p_visitor_id;
  GET DIAGNOSTICS v_reports = ROW_COUNT;

  INSERT INTO public.audit_logs (company_id, actor_id, actor_role, action, resource_type, resource_id, metadata)
  VALUES (v.company_id, p_actor_id, p_actor_role, 'VISITOR_ERASED', 'visitor', p_visitor_id::text,
          jsonb_build_object('reason', p_reason, 'reports', v_reports));
  RETURN 'erased';
END;
$$;

-- Earlier releases left the host, purpose, answers and photo behind when they
-- anonymized a visitor. Queue those rows for the next nightly run.
UPDATE public.visitors v
   SET anonymized = false, retention_delete_at = LEAST(v.retention_delete_at, now())
 WHERE v.anonymized
   AND (v.host_name IS NOT NULL OR v.purpose IS NOT NULL OR v.photo_url IS NOT NULL
        OR COALESCE(v.custom_data, '{}'::jsonb) <> '{}'::jsonb
        OR EXISTS (SELECT 1 FROM public.visitor_passes p WHERE p.visitor_id = v.id));

-- Photos past their company's photo_delete_after, oldest first.
CREATE OR REPLACE FUNCTION public.visitor_photos_due(p_limit integer)
RETURNS TABLE (visitor_id uuid, photo_key text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT v.id, v.photo_key
    FROM public.visitors v
    JOIN public.companies c ON c.id = v.company_id
   WHERE v.photo_key IS NOT NULL
     AND v.status <> 'checked_in'
     AND GREATEST(v.created_at, v.visit_date::timestamptz)
         < now() - make_interval(days => GREATEST(1, COALESCE(c.photo_delete_after, 7)))
   ORDER BY v.created_at
   LIMIT p_limit;
$$;

-- Which of these stored photos belong to no visitor. Returns nothing while any
-- row still has an old photo_url that the backfill has not converted.
CREATE OR REPLACE FUNCTION public.unreferenced_photo_keys(p_keys text[])
RETURNS SETOF text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT k FROM unnest(p_keys) AS k
   WHERE NOT EXISTS (SELECT 1 FROM public.visitors v WHERE v.photo_key = k)
     AND NOT EXISTS (SELECT 1 FROM public.visitors v
                      WHERE v.photo_url LIKE '%visitor-photos/%' AND v.photo_key IS NULL);
$$;

REVOKE ALL ON FUNCTION public.erase_visitor(uuid, text, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.visitor_photos_due(integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.unreferenced_photo_keys(text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.erase_visitor(uuid, text, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.visitor_photos_due(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.unreferenced_photo_keys(text[]) TO service_role;

-- ---------- Realtime signals ----------
-- Dashboards listen to these two tables. They say that something changed and
-- hold ids and a status only; the details come from the API, which checks the
-- role and the admin code.
CREATE TABLE IF NOT EXISTS public.visitor_status (
  visitor_id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  gate_id uuid,
  status text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_visitor_status_company ON public.visitor_status (company_id);
CREATE INDEX IF NOT EXISTS idx_visitor_status_updated ON public.visitor_status (updated_at);

CREATE TABLE IF NOT EXISTS public.company_activity (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.visitor_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_activity ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.visitor_status, public.company_activity FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.visitor_status, public.company_activity TO authenticated;
GRANT ALL ON public.visitor_status, public.company_activity TO service_role;

DROP POLICY IF EXISTS "visitor_status_staff_select" ON public.visitor_status;
CREATE POLICY "visitor_status_staff_select" ON public.visitor_status
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.company_id = visitor_status.company_id
        AND p.role::text IN ('company_admin', 'guard')
        AND p.is_archived IS NOT TRUE
    )
  );
DROP POLICY IF EXISTS "company_activity_super_admin_select" ON public.company_activity;
CREATE POLICY "company_activity_super_admin_select" ON public.company_activity
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role::text IN ('super_admin', 'superadmin')
        AND p.is_archived IS NOT TRUE
    )
  );

CREATE OR REPLACE FUNCTION public.signal_visitor_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Realtime cannot filter deletions by company, so a deletion is a status.
  IF TG_OP = 'DELETE' THEN
    UPDATE public.visitor_status SET status = 'deleted', updated_at = now()
     WHERE visitor_id = OLD.id;
    RETURN NULL;
  END IF;
  INSERT INTO public.visitor_status (visitor_id, company_id, gate_id, status)
  VALUES (NEW.id, NEW.company_id, NEW.gate_id, NEW.status::text)
  ON CONFLICT (visitor_id) DO UPDATE
    SET company_id = EXCLUDED.company_id, gate_id = EXCLUDED.gate_id,
        status = EXCLUDED.status, updated_at = now();
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS visitors_signal_status ON public.visitors;
CREATE TRIGGER visitors_signal_status
  AFTER INSERT OR DELETE OR UPDATE OF status, gate_id, host_confirmed ON public.visitors
  FOR EACH ROW EXECUTE FUNCTION public.signal_visitor_status();

CREATE OR REPLACE FUNCTION public.signal_company_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_company_id uuid := (to_jsonb(NEW) ->> TG_ARGV[0])::uuid;
BEGIN
  IF v_company_id IS NOT NULL THEN
    INSERT INTO public.company_activity (company_id) VALUES (v_company_id)
    ON CONFLICT (company_id) DO UPDATE SET updated_at = now();
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS companies_signal_activity ON public.companies;
CREATE TRIGGER companies_signal_activity
  AFTER INSERT OR UPDATE ON public.companies
  FOR EACH ROW EXECUTE FUNCTION public.signal_company_activity('id');
DROP TRIGGER IF EXISTS transactions_signal_activity ON public.transactions;
CREATE TRIGGER transactions_signal_activity
  AFTER INSERT OR UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.signal_company_activity('company_id');

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['visitor_status', 'company_activity'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables
                    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

-- ---------- Platform totals ----------
-- Counted in the database, so the API's 1,000-row limit cannot truncate them.
CREATE OR REPLACE FUNCTION public.platform_stats(p_today timestamptz)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'totalCompanies', (SELECT count(*) FROM public.companies WHERE deleted_at IS NULL),
    'activeCompanies', (SELECT count(*) FROM public.companies
                         WHERE deleted_at IS NULL AND is_locked IS NOT TRUE AND hard_locked IS NOT TRUE),
    'totalRevenue', (SELECT COALESCE(sum(amount), 0) FROM public.transactions WHERE status = 'paid'),
    'totalVisitors', (SELECT count(*) FROM public.visitors),
    'todayVisitors', (SELECT count(*) FROM public.visitors WHERE created_at >= p_today),
    'pendingVisitors', (SELECT count(*) FROM public.visitors WHERE status = 'pending'),
    'insideVisitors', (SELECT count(*) FROM public.visitors WHERE status = 'checked_in'),
    'totalGuards', (SELECT count(*) FROM public.profiles WHERE role::text = 'guard'),
    'topCompanies', (
      SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.visitors DESC, t.name), '[]'::jsonb)
        FROM (SELECT c.id, c.name, c.logo_url, count(v.id) AS visitors
                FROM public.companies c
                LEFT JOIN public.visitors v ON v.company_id = c.id
               WHERE c.deleted_at IS NULL
               GROUP BY c.id
               ORDER BY count(v.id) DESC, c.name
               LIMIT 6) t)
  );
$$;

REVOKE ALL ON FUNCTION public.signal_visitor_status() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.signal_company_activity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.platform_stats(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.platform_stats(timestamptz) TO service_role;
