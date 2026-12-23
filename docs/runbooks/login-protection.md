# Login protection: Supabase settings

The browser signs in with Supabase directly, so the limits that count are Supabase's own.
The limit in `proxy.ts` only counts loads of the sign-in pages.

## Switch CAPTCHA on, in this order

If CAPTCHA is on in Supabase while the live site has no site key, **nobody can sign in**.

1. In Cloudflare, create a Turnstile widget. Add the production host name, and any other
   host where people sign in.
2. Set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` at the hosting provider and **redeploy**. The value
   and the Content-Security-Policy are fixed at build time.
3. Open `/login` and `/forgot-password` on the live site. The security check must appear.
4. In Supabase, open Authentication > Bot and Abuse Protection (in some versions: Attack
   Protection). Enable CAPTCHA, choose Turnstile and paste the **secret** key.
5. Straight away, test all of these:
   - sign in as an admin and as a guard;
   - request a password reset link;
   - change a password under a signed-in account. The server checks the current password
     with the service key, which Supabase should exempt from CAPTCHA.

**To undo:** switch CAPTCHA off in Supabase. The site keeps working with the key set.

CAPTCHA applies to every site that uses the Supabase project, including previews.

## Rate limits

Authentication > Rate Limits. Lower what the business can accept. These are counted per IP
address, and everyone in one building may share an address.

- Sign-ins and token refreshes: signed-in tablets also use this limit. Do not set it so
  low that a building is signed out.
- Emails sent per hour (password reset links).

## Lockout per account

We found no documented lockout per account in Supabase Auth. CAPTCHA and the limit per IP address
slow guessing down; they do not lock an account. If you need a lockout, check whether your
plan offers the **Password Verification** hook (Authentication > Hooks). It needs its own
migration and is not part of this release.

Also check, under the password settings: minimum length, required characters, and leaked
password protection.
