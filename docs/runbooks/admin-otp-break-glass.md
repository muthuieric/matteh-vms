# Runbook: admins cannot receive the sign-in code

Company admins and super admins must enter an emailed 6-digit code after their
password. The code is sent by Resend. If email delivery fails, nobody with an
admin role can use the dashboards. Guards and payment callbacks are unaffected.

Use this only when email delivery is down and an admin needs access now.

## 1. Rule out a simpler cause

- Resend status page and the Resend log for the recipient (bounce, suppression).
- `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `OTP_HASH_SECRET` and
  `OTP_COOKIE_SECRET` are set in production. The two OTP secrets must be
  different and at least 32 bytes each. A 503 from `/api/auth/otp/send` means one
  is missing.
- Each account can request 10 codes an hour, one a minute.

## 2. Break the glass

Two people should agree: one makes the change, the other watches.

1. Record the time, the reason and both names in the incident log.
2. Set `ADMIN_EMAIL_OTP_ENABLED=false` in the production environment and redeploy.
3. Do only the work that could not wait.

While the setting is off, the server logs `[SECURITY ALERT]
ADMIN_EMAIL_OTP_ENABLED is off` at start-up, and logs and audits each admin
session as `ADMIN_OTP_BYPASSED`. Set a log alert on that text in your hosting
provider.

## 3. Restore

1. Remove `ADMIN_EMAIL_OTP_ENABLED` (or set it to `true`) and redeploy.
2. Sign in as an admin and confirm that a code is required.
3. Review who worked without a code (read-only):

```sql
SELECT created_at, actor_id, actor_role, company_id
FROM public.audit_logs
WHERE action = 'ADMIN_OTP_BYPASSED'
ORDER BY created_at DESC;
```

4. If any row is unexpected, treat it as a security incident and follow
   [the breach runbook](odpc-breach-72-hours.md).

## Ending one person's access

- Set `profiles.is_archived = true` to disable an account. Every API route
  refuses it from the next request.
- `profiles.is_compromised = true` does the same and is also set by the
  impossible-travel check. After confirming the person's identity, set it back to
  `false` and `must_change_password` to `true`.
- To force a new email code only:
  `UPDATE public.admin_otp_sessions SET revoked_at = now() WHERE user_id = '...'`.
