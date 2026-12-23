-- 0014: removes plain-text identifiers and other columns nothing uses any more.
-- THIS DELETES DATA. Apply last: after the backfill reports nothing left to
-- update, and after the new application has run on 0013 without problems.
-- It stops without changing anything when a row is not converted.

BEGIN;

-- No rows can arrive between the check and the drop.
LOCK TABLE public.visitors, public.red_flags IN ACCESS EXCLUSIVE MODE;

DO $$
DECLARE
  v_visitors bigint;
  v_photos bigint;
  v_flags bigint;
BEGIN
  SELECT count(*) INTO v_visitors FROM public.visitors
   WHERE (btrim(phone) <> '' AND (phone_encrypted IS NULL OR phone_hash IS NULL))
      OR (btrim(id_number) <> '' AND (id_number_encrypted IS NULL OR id_number_hash IS NULL))
      OR (btrim(vehicle_reg) <> '' AND (vehicle_reg_encrypted IS NULL OR vehicle_reg_hash IS NULL));
  SELECT count(*) INTO v_photos FROM public.visitors
   WHERE photo_key IS NULL AND photo_url LIKE '%visitor-photos/%';
  SELECT count(*) INTO v_flags FROM public.red_flags
   WHERE (btrim(phone) <> '' AND (phone_encrypted IS NULL OR phone_hash IS NULL))
      OR (btrim(id_number) <> '' AND (id_number_encrypted IS NULL OR id_number_hash IS NULL))
      OR (btrim(vehicle_reg) <> '' AND (vehicle_reg_encrypted IS NULL OR vehicle_reg_hash IS NULL));
  IF v_visitors + v_photos + v_flags > 0 THEN
    RAISE EXCEPTION 'Not converted yet: % visitors, % photos, % restrictions. Run scripts/backfill-visitor-privacy.mjs --apply first.',
      v_visitors, v_photos, v_flags;
  END IF;
END $$;

-- Same functions as in 0012, without the columns that are dropped below.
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
    phone_encrypted = NULL, id_number_encrypted = NULL, vehicle_reg_encrypted = NULL,
    phone_hash = NULL, id_number_hash = NULL, vehicle_reg_hash = NULL,
    phone_last4 = NULL, id_number_last4 = NULL, vehicle_reg_last4 = NULL,
    document_type = NULL, photo_key = NULL, custom_data = '{}'::jsonb,
    host_id = NULL, host_name = NULL, purpose = NULL,
    status = CASE WHEN status IN ('pending', 'pre_registered') THEN 'auto_checked_out' ELSE status END,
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

CREATE OR REPLACE FUNCTION public.unreferenced_photo_keys(p_keys text[])
RETURNS SETOF text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT k FROM unnest(p_keys) AS k
   WHERE NOT EXISTS (SELECT 1 FROM public.visitors v WHERE v.photo_key = k);
$$;

ALTER TABLE public.visitors
  DROP COLUMN IF EXISTS phone,
  DROP COLUMN IF EXISTS id_number,
  DROP COLUMN IF EXISTS vehicle_reg,
  DROP COLUMN IF EXISTS photo_url,
  DROP COLUMN IF EXISTS otp_code,
  DROP COLUMN IF EXISTS otp_verified,
  DROP COLUMN IF EXISTS otp_expires_at,
  DROP COLUMN IF EXISTS pass_token,
  DROP COLUMN IF EXISTS pass_code,
  DROP COLUMN IF EXISTS pass_expired_at;

ALTER TABLE public.red_flags
  DROP COLUMN IF EXISTS phone,
  DROP COLUMN IF EXISTS id_number,
  DROP COLUMN IF EXISTS vehicle_reg;

-- Codes from older releases are plain text and expired long ago.
DELETE FROM public.otp_codes WHERE code_hash IS NULL OR visitor_id IS NULL;
ALTER TABLE public.otp_codes
  DROP COLUMN IF EXISTS phone,
  DROP COLUMN IF EXISTS code,
  DROP COLUMN IF EXISTS locked_until,
  ALTER COLUMN code_hash SET NOT NULL,
  ALTER COLUMN visitor_id SET NOT NULL;

-- Passes are signed tokens now and are not stored.
DROP TABLE IF EXISTS public.visitor_passes;

COMMIT;
