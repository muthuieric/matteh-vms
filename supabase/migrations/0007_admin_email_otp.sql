CREATE TABLE IF NOT EXISTS public.admin_otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL,
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 5,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  request_ip text
);

CREATE INDEX IF NOT EXISTS admin_otp_challenges_user_created_idx
  ON public.admin_otp_challenges (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS admin_otp_challenges_active_idx
  ON public.admin_otp_challenges (user_id, expires_at DESC)
  WHERE consumed_at IS NULL;

ALTER TABLE public.admin_otp_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_otp_challenges FROM PUBLIC, anon, authenticated;
