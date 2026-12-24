# Data protection: what the system does, and what is still open

Matteh VMS stores visitor names, phone and ID numbers, vehicle registrations,
photos and visit times. This page describes the controls in the code. It is not
legal advice, and it does not certify compliance with the Kenya Data Protection
Act 2019.

## Controls in the code

| Principle | Control | Where |
| --- | --- | --- |
| Minimisation | A form only stores the fields the company has switched on | `lib/visitors/service.ts` |
| Security | Phone, ID and vehicle numbers are stored encrypted (AES-256-GCM), with a keyed hash for matching | `lib/crypto-fields.ts` |
| Security | Answers to a building's own questions are stored encrypted. Labels that ask for ID, phone, health or bank details are refused | `lib/crypto-fields.ts`, `lib/visitors/sensitive-labels.ts` |
| Security | Photos are private objects. Staff get a link that lasts 15 minutes | `lib/storage.ts` |
| Security | Visitor and admin codes are stored as keyed hashes with limited attempts | `lib/visitors/codes.ts`, `lib/auth/otp.ts` |
| Access | Every route checks the role and company. Admins also need an emailed code | `lib/api-auth.ts` |
| Retention | Every visitor row has a deletion date (`delete_after`, 180 days by default). Photos go after `photo_delete_after` (7 days by default) | `supabase/migrations/0012_privacy.sql` |
| Retention | A nightly job erases what is due, including photo files, expired codes and login history older than 90 days. A visit that was never checked out is erased on its deletion date too, with its photo, and stays listed as "Erased visitor" until a guard checks it out | `lib/retention-cleanup.ts`, `vercel.json`, `0016` |
| Accountability | `audit_logs` is append-only, holds ids and codes only, and survives deletion of the company | `lib/audit-log.ts`, `0012` |
| Breach response | 72-hour runbook | `docs/runbooks/odpc-breach-72-hours.md` |

## Data-subject requests

A company admin or super admin handles these. Confirm the person's identity first.

| Right | Request |
| --- | --- |
| Access | `GET /api/data-subject/export?visitorId=…` returns the decrypted record, linked reports and restrictions, and the ids of other visits with the same phone or ID number |
| Correction | `POST /api/data-subject/correct` with `visitorId` and the fields to change; answers go in `customData` as `{ "fieldId": "answer" }` |
| Erasure | `POST /api/data-subject/delete` with `visitorId` and an optional reason code |

Erasure removes the name, host, purpose, answers, identifiers, codes, passes,
photo file and linked incident text. Times, gate and status stay, because they
are part of the security log and the bill. Restricted-person entries are not
erased with a visit; an admin removes them separately.

## Service providers

`app/(legal)/privacy/page.tsx` describes these by role only and offers the names on
request: answer such a request from this list. Change both when a provider changes.

| Provider | Receives | Where in the code |
| --- | --- | --- |
| Supabase, `eu-west-1` (Ireland) | All records; no photo files | `lib/supabase-admin.ts` |
| Cloudflare R2 | Visitor security photos and company logos only, never ID card photos | `lib/storage.ts` |
| Microsoft (Azure AI Vision, North Europe) | ID card photo during a scan, from memory; saved nowhere | `lib/visitors/ocr/azure.ts` |
| Onfon Media | Visitor phone number and entry code | `lib/sms.ts` |
| Resend | Arrival alerts (visitor name, phone, purpose), sign-in codes, support mail | `lib/email.ts` |
| PayHero | Payer's phone number, company name, amount, reference | `lib/payhero.ts` |
| Vercel | Hosting; requests pass through it | `vercel.json` |
| Upstash | IP addresses, user and company ids and hashed phone numbers in rate-limit keys | `lib/rate-limit.ts`, `proxy.ts` |

## Open points

- There is no screen for data-subject requests yet; the routes above are called directly.
- Names, purposes and incident text are not encrypted.
- Answers to custom questions from before encryption stay in plain text until
  `scripts/backfill-custom-data.mjs --apply` has run.
- ID photos for scanning are sent to Microsoft (Azure AI Vision, North Europe), outside Kenya,
  once the consent box is ticked. Microsoft states that it processes them in the region of the
  Azure resource, which must therefore be **North Europe**, and keeps neither the photo nor
  the result afterwards. The app does not store the photo. Counsel must review the
  transfer, the wording of the terms on the form, `/privacy` and `/terms`, the contracts with
  the providers above and the retention periods.
- Confirm ODPC registration as controller, processor, or both.
- Expired restricted-person entries become inactive but are kept until deleted.
