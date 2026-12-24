# Environment variables

Set these in `.env.local` for development and at the hosting provider for
production. Never commit a value. Use different secrets per environment.

Create a secret with `openssl rand -base64 48` and paste the **output**. A line in
`.env.local` that contains the command itself does nothing.

## Required

| Variable | Purpose | Without it |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase project | The app does not start |
| `FIELD_ENCRYPTION_KEY` | Encrypts phone, ID and vehicle numbers, and answers to custom questions. Exactly 32 bytes: `openssl rand -base64 32` | The app does not start |
| `FIELD_HASH_SALT` | Matching without decrypting | Visitors cannot register |
| `OTP_HASH_SECRET` | Hashes admin and visitor codes. At least 32 bytes | Admins cannot sign in; visitor codes fail |
| `OTP_COOKIE_SECRET` | Signs the admin session cookie. At least 32 bytes, different from the one above | Admins cannot sign in |
| `VISITOR_PASS_SECRET` | Signs visitor passes and public page tokens. At least 32 bytes | Public check-in and passes fail |
| `NEXT_PUBLIC_APP_URL` | Public address, for example `https://example.co.ke`. Used in host emails and PayHero callbacks | Host emails are not sent |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Email. The sender's domain must be verified in Resend; `onboarding@resend.dev` only reaches the account owner | Admins get no code and cannot sign in |
| `CRON_SECRET` | Protects the nightly clean-up | Nothing is ever erased |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` | Private photo and logo storage | Photos and logos fail |
| `ONFON_ACCESS_KEY`, `ONFON_CLIENT_ID`, `ONFON_API_KEY`, `ONFON_SENDER_ID` | SMS codes | Guards cannot send codes |
| `PAYHERO_API_USERNAME`, `PAYHERO_API_PASSWORD`, `PAYHERO_CHANNEL_ID` | M-Pesa payments | Payments fail |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Rate limits shared by all server instances | Limits are counted per instance and are much weaker |

**Do not change `FIELD_ENCRYPTION_KEY` or `FIELD_HASH_SALT` once there is data.**
Stored numbers become unreadable and restrictions stop matching.

## Optional

| Variable | Purpose |
| --- | --- |
| `AZURE_VISION_ENDPOINT` | Fills in the name and ID number from a photo of a Kenyan ID (Microsoft Azure AI Vision). The `https://` address under **Keys and Endpoint** of the Azure resource. Create the resource in **North Europe**, as the consent text and `DATA_PROTECTION_COMPLIANCE.md` say; the photo is sent there. Without this and the key, the form asks people to type |
| `AZURE_VISION_KEY` | Secret. Either key of the same Azure resource. The free tier (F0) has a limit per minute and per month; past it, the form asks people to type. Microsoft retires this service on 25 September 2028 |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Security check on the sign-in pages. Read at build time. Set it before switching CAPTCHA on in Supabase; see `docs/runbooks/login-protection.md` |
| `ADMIN_NOTIFICATION_EMAIL` | Receives registrations and support tickets |
| `PAYHERO_BASIC_AUTH`, `PAYHERO_CALLBACK_URL`, `PAYHERO_STK_PUSH_URL` | Override PayHero defaults |
| `ADMIN_EMAIL_OTP_ENABLED` | Leave unset. `false` switches admin codes off; see `docs/runbooks/admin-otp-break-glass.md` |

No longer used: `OCR_SPACE_API_KEY`, `PAYHERO_CALLBACK_SECRET`, `R2_PUBLIC_URL`, `GEMINI_API_KEY`.

`GOOGLE_CLOUD_CREDENTIALS` is only read when `ID_SCAN_PROVIDER` in `lib/visitors/ocr/provider.ts` is
set to `google`. That setting also changes the company named in the consent text.
