-- 0016: retention also covers visits that were never checked out.
-- The application no longer closes visits by itself, so an open visit would otherwise keep
-- its personal data and photo for ever. Replaces erase_visitor from 0014:
--   * when its retention date has passed, an open visit is erased too. It stays checked_in,
--     as "Erased visitor", until a guard checks it out. Requests made by people
--     (data_subject_request and so on) still need the visitor to be checked out first;
--   * a registration that never led to entry is closed as checked_out, not auto_checked_out;
--   * status is compared as text, so a visit_status type without 'pre_registered' works.
--
-- Changes no rows and can be run again. Needs 0014. Apply BEFORE the matching application
-- release; the release before it keeps working.

BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'visitors'
       AND column_name IN ('phone', 'id_number', 'vehicle_reg', 'photo_url')
  ) THEN
    RAISE EXCEPTION 'Apply 0014 first: this version of erase_visitor does not clear the plain-text columns.';
  END IF;
END $$;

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
  IF v.status::text = 'checked_in'
     AND NOT (p_reason = 'retention_period_ended' AND v.retention_delete_at <= now()) THEN
    RETURN 'still_inside';
  END IF;

  UPDATE public.visitors SET
    name = 'Erased visitor',
    phone_encrypted = NULL, id_number_encrypted = NULL, vehicle_reg_encrypted = NULL,
    phone_hash = NULL, id_number_hash = NULL, vehicle_reg_hash = NULL,
    phone_last4 = NULL, id_number_last4 = NULL, vehicle_reg_last4 = NULL,
    document_type = NULL, photo_key = NULL, custom_data = '{}'::jsonb,
    host_id = NULL, host_name = NULL, purpose = NULL,
    status = CASE WHEN status::text IN ('pending', 'pre_registered') THEN 'checked_out' ELSE status END,
    anonymized = true, anonymized_at = now()
  WHERE id = p_visitor_id;

  DELETE FROM public.otp_codes WHERE visitor_id = p_visitor_id;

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

REVOKE ALL ON FUNCTION public.erase_visitor(uuid, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.erase_visitor(uuid, text, uuid, text) TO service_role;

COMMIT;
