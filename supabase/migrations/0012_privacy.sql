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
