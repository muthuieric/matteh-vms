-- 0006_otp_attempt_limits.sql
-- Brute-force protection for OTP verification: track per-code attempt counts
-- and lock out after OTP_MAX_ATTEMPTS (5) wrong guesses for OTP_LOCKOUT_MINUTES (15).
ALTER TABLE public.otp_codes
  ADD COLUMN IF NOT EXISTS attempts integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until timestamptz;

CREATE INDEX IF NOT EXISTS idx_otp_codes_locked_until
  ON public.otp_codes(locked_until)
  WHERE locked_until IS NOT NULL;
