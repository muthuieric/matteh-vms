# Runbook: personal data breach (first 72 hours)

Use this when visitor, host or staff data may have been seen, changed, lost or
taken by someone who should not have it. Start the clock when anyone on the team
first suspects it, not when it is proven.

Legal basis: Kenya Data Protection Act 2019, section 43, and the Data Protection
(General) Regulations 2021. **Counsel must confirm the wording and duties below
before this runbook is relied on.**

| Deadline | Who tells whom |
| --- | --- |
| 48 hours | A processor tells the controller. For visitor data the building's company is normally the controller, and we are its processor. |
| 72 hours | The controller tells the Data Commissioner (ODPC) when there is a real risk of harm. A later notice must explain the delay. |
| As soon as practical | The controller tells the affected people in writing, unless they cannot be identified. |

Fill these in now, not during an incident:

- Incident lead and deputy: ______ (phone ______)
- Data protection officer or contact: ______
- Counsel: ______
- ODPC reporting page and our registration number: ______

## Hour 0 to 4: contain

1. Open an incident log. Write the time, who noticed it, and every action taken.
   Use record ids, not names or phone numbers.
2. Stop the access:
   - One account: set `profiles.is_archived = true` and revoke its code sessions
     (see [admin access](admin-otp-break-glass.md)).
   - One company: **hard lock** it from the super admin dashboard. A soft lock leaves its
     guards, gates, building rules and host list open.
   - Leaked server key: rotate it at the provider and redeploy. For the Supabase
     service key, rotate it first and investigate second.
3. **Do not rotate `FIELD_ENCRYPTION_KEY` or `FIELD_HASH_SALT` in a hurry.**
   Stored identifiers become unreadable and restrictions stop matching. If either
   leaked, plan a re-encryption.
4. Preserve evidence: export hosting, Supabase and R2 logs before they expire.
   `audit_logs` cannot be edited, so leave it as it is.

## Hour 4 to 24: find out what happened

Read-only queries. Replace the times and ids.

```sql
-- What an account did
SELECT created_at, action, resource_type, resource_id, company_id, metadata
FROM public.audit_logs
WHERE actor_id = '<user id>' AND created_at BETWEEN '<from>' AND '<to>'
ORDER BY created_at;

-- Exports, erasures, corrections and admin sessions without a code
SELECT created_at, action, actor_id, company_id, resource_id
FROM public.audit_logs
WHERE action IN ('VISITOR_DATA_EXPORTED', 'VISITOR_ERASED', 'VISITOR_RECTIFIED',
                 'ADMIN_OTP_BYPASSED', 'IMPOSSIBLE_TRAVEL_DETECTED')
  AND created_at >= '<from>'
ORDER BY created_at;

-- How many people may be affected, per company
SELECT company_id, count(*) AS visits, count(photo_key) AS photos,
       count(phone_encrypted) AS phones, count(id_number_encrypted) AS id_numbers
FROM public.visitors
WHERE NOT anonymized AND created_at BETWEEN '<from>' AND '<to>'
GROUP BY company_id;
```

Ordinary viewing of visitor lists is not in `audit_logs`. Use the hosting and
Supabase logs for that.

## Hour 24 to 48: assess and tell the controllers

- Was the data readable? Phone, ID and vehicle numbers are encrypted in the
  database. Names, photos, purposes and incident text are not.
- Real risk of harm is likely when ID numbers, photos or movements of
  identifiable people were readable. When unsure, notify.
- Tell each affected company what is known, even if it is incomplete.

## Before hour 72: notify

The notice to the ODPC, and to people affected, should contain:

1. What happened, when, and when it was discovered.
2. The kinds of data, and roughly how many people and records.
3. The likely consequences.
4. What has been done and will be done.
5. What people can do to protect themselves.
6. The identity of the unauthorised person, if known and appropriate.
7. The name and contact of the data protection officer.

Send it on time with "under investigation" where facts are missing, then follow up.

## Afterwards

- Record every breach, including those that were not notified, with the reason.
- Fix the cause, add a test for it, and review this runbook within two weeks.
