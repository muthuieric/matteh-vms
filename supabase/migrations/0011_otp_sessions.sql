-- 0011: admin OTP sessions and hashed, attempt-limited one-time codes.
-- Fixes audit items H5 and H10 and the plaintext visitor OTP.
-- Additive: safe to apply before the matching application release is deployed.

-- ---------- Admin OTP sessions ----------
-- One row per Supabase auth session that has passed the email code. The browser
-- cookie is only accepted while its row exists, is unexpired and is not revoked.
CREATE TABLE IF NOT EXISTS public.admin_otp_sessions (
  session_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_admin_otp_sessions_user
  ON public.admin_otp_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_admin_otp_sessions_expiry
  ON public.admin_otp_sessions (expires_at);

ALTER TABLE public.admin_otp_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_otp_sessions FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.admin_otp_sessions TO service_role;

-- Spends one attempt on the user's newest live code and returns its hash. The
-- attempt is counted before the caller compares anything, so parallel guesses
-- cannot exceed max_attempts. No row means: no live code, or no attempts left.
CREATE OR REPLACE FUNCTION public.consume_admin_otp_attempt(p_user_id uuid)
RETURNS TABLE (challenge_id uuid, code_hash text, attempts_left integer)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.admin_otp_challenges c
     SET attempts = c.attempts + 1
   WHERE c.id = (
           SELECT l.id FROM public.admin_otp_challenges l
            WHERE l.user_id = p_user_id
            ORDER BY l.created_at DESC
            LIMIT 1
         )
     AND c.consumed_at IS NULL
     AND c.attempts < c.max_attempts
     AND c.expires_at > now()
  RETURNING c.id, c.code_hash, c.max_attempts - c.attempts;
$$;

-- Marks the code used and opens the session in one transaction. Returns false
-- when another request has already used the code.
CREATE OR REPLACE FUNCTION public.open_admin_otp_session(
  p_challenge_id uuid,
  p_user_id uuid,
  p_session_id uuid,
  p_expires_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.admin_otp_challenges
     SET consumed_at = now()
   WHERE id = p_challenge_id AND user_id = p_user_id
     AND consumed_at IS NULL AND expires_at > now();
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  INSERT INTO public.admin_otp_sessions (session_id, user_id, expires_at)
  VALUES (p_session_id, p_user_id, p_expires_at)
  ON CONFLICT (session_id) DO UPDATE
    SET expires_at = EXCLUDED.expires_at, revoked_at = NULL, created_at = now()
    WHERE public.admin_otp_sessions.user_id = EXCLUDED.user_id;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_admin_otp_attempt(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.open_admin_otp_session(uuid, uuid, uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_admin_otp_attempt(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.open_admin_otp_session(uuid, uuid, uuid, timestamptz) TO service_role;

-- ---------- Visitor codes ----------
-- Codes belong to one visitor of one company and are stored only as a keyed
-- hash. phone/code become optional here and are dropped by 0012.
ALTER TABLE public.otp_codes
  ADD COLUMN IF NOT EXISTS visitor_id uuid REFERENCES public.visitors(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS code_hash text,
  ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS max_attempts integer NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz;
ALTER TABLE public.otp_codes ALTER COLUMN phone DROP NOT NULL;
ALTER TABLE public.otp_codes ALTER COLUMN code DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_otp_codes_visitor
  ON public.otp_codes (visitor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_otp_codes_company_hash
  ON public.otp_codes (company_id, code_hash);

-- Spends one attempt on the visitor's newest live code, scoped to the company.
CREATE OR REPLACE FUNCTION public.consume_visitor_otp_attempt(
  p_company_id uuid,
  p_visitor_id uuid
)
RETURNS TABLE (otp_id uuid, code_hash text, attempts_left integer)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.otp_codes c
     SET attempts = c.attempts + 1
   WHERE c.id = (
           SELECT l.id FROM public.otp_codes l
            WHERE l.visitor_id = p_visitor_id AND l.company_id = p_company_id
            ORDER BY l.created_at DESC
            LIMIT 1
         )
     AND c.verified IS NOT TRUE
     AND c.attempts < c.max_attempts
     AND c.expires_at > now()
  RETURNING c.id, c.code_hash, c.max_attempts - c.attempts;
$$;

REVOKE ALL ON FUNCTION public.consume_visitor_otp_attempt(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_visitor_otp_attempt(uuid, uuid) TO service_role;
