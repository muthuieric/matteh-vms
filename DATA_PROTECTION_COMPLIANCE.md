# Data Protection Act (Kenya) — Compliance Checklist

This project (VMS Platform) processes personal data (visitor names, ID numbers,
phone numbers, vehicle registrations, photos). The following controls are in
place or required before production use as an officer-facing registration system.

## 1. Lawful basis & consent (already in code)
- `agreedToTerms` checkbox is required before a visitor can be registered
  (`components/AddVisitorModal.tsx`).
- `register/page.tsx` collects consent and hashes/encrypts identifiers before
  storage (`lib/crypto-fields.ts`).

## 2. Data minimization (in code)
- Phone/ID/vehicle fields are stored **encrypted** (`id_number_encrypted`,
  `phone_encrypted`, `vehicle_reg_encrypted`) plus a **salted hash** for
  lookups (`lib/crypto-fields.ts`, `app/api/red-flags/route.ts`).
- Plaintext PII columns are kept only for backward compatibility; encrypted +
  hashed copies are canonical.
- `maskField()` / `last4()` helpers expose only partial identifiers in UI.
- `retention-cleanup.ts` anonymizes visitor PII after `delete_after` days
  (default 180) and removes photos after `photo_delete_after` days (default 7).

## 3. Storage limitation / retention (run in Supabase)
- Apply `supabase/migrations/0004_data_protection_retention.sql` to add
  `anonymized_at`, `delete_after`, `photo_delete_after` and supporting indexes.
- Schedule `retention-cleanup.ts` (`runRetentionCleanup`) as a cron/function
  to run at least daily.
- Expired OTP codes and visitor passes are purged by the same cleanup job.

## 4. Security of processing (in code)
- Supabase Service Role key is **never** exposed to the browser
  (`.env.local` is gitignored; `NEXT_PUBLIC_SUPABASE_ANON_KEY` is public only).
- `FIELD_ENCRYPTION_KEY` **must** be set in `.env.local` (32-byte base64/hex).
  Generate: `openssl rand -base64 32`
- API routes authenticate callers via `requireRequestAuth` + `assertCompanyAccess`
  (`lib/api-auth.ts`) — prevents IDOR / cross-company data access.
- `departments` / `hosts` / `red-flags` writes now require company-admin auth
  and company-scoped access.
- Rate limiting on SMS (`10/min`) and red-flag checks (`20/min`) (`lib/rate-limit.ts`).
- Security headers (CSP, HSTS, X-Frame-Options: DENY, Referrer-Policy) in
  `next.config.ts`.
- `frame-ancestors 'none'` prevents clickjacking.

## 5. Accountability / audit trail (in code)
- `lib/audit-log.ts` writes to `audit_logs` with company, actor, action,
  resource, and metadata. Audit inserts never block the request.
- `retention-cleanup.ts` logs each run (`RETENTION_CLEANUP_RUN`).
- Red-flag create/delete are logged (`RED_FLAG_CREATED` / `RED_FLAG_DELETED`).

## 6. Data subject rights (to implement)
- Right to access: expose a "my data" endpoint returning the caller's own
  visitor records (masked where appropriate).
- Right to erasure: add an endpoint that anonymizes the current user's visitor
  records on request (call `anonymizeVisitor`).
- Right to rectification: allow hosts/guests to correct phone/ID via profile.

## 7. Breach / SMS provider
- SMS uses Onfon Media; credentials live in server env only.
- `sendSms` has a 10s timeout and degrades gracefully (502 if provider down,
  500 if misconfigured) — no silent data loss.

## Before registering as an officer / going live
1. Set `FIELD_ENCRYPTION_KEY` in `.env.local` (re-encrypt any existing plaintext PII).
2. Apply `supabase/migrations/0004_data_protection_retention.sql`.
3. Enable RLS on all tables (already done in `0001`) and review policies in the
   Supabase Dashboard → Authentication → Policies.
4. Restrict the `anon` role: visitors should only INSERT via the public gate
   flow; reads of PII should require authentication.
5. Schedule the retention cleanup job (Supabase Edge Function or cron).
6. Rotate any credentials committed to git history (the `.env.local` values
   above were previously visible in this session).
