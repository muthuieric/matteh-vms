/**
 * Validates required server-side environment variables at request time.
 * Fails fast so the application never serves with missing credentials,
 * which would silently disable encryption, SMS, email, or Supabase access.
 *
 * Call this from a server-only entry point (e.g. root layout) so the check
 * runs on every server-rendered request.
 *
 * FIELD_ENCRYPTION_KEY is validated lazily inside encryptField()/decryptField()
 * (lib/crypto-fields.ts) so next build and /_not-found page-data collection
 * never crash when the key isn't touched at build time. It must still be set
 * at runtime in production before any encryption/decryption occurs.
 */
export function validateServerEnv(): { missing: string[]; warnings: string[] } {
  const missing: string[] = [];
  const warnings: string[] = [];

  const required = [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
  ];
  for (const key of required) {
    if (!process.env[key]) missing.push(key);
  }

  const productionCritical: string[] = [
    "FIELD_ENCRYPTION_KEY",
  ];

  for (const key of productionCritical) {
    if (!process.env[key]) missing.push(key);
  }

  const important = [
    "ONFON_ACCESS_KEY",
    "ONFON_CLIENT_ID",
    "ONFON_API_KEY",
    "ONFON_SENDER_ID",
    "RESEND_API_KEY",
    "RESEND_FROM_EMAIL",
    "OTP_HASH_SECRET",
    "OTP_COOKIE_SECRET",
    "CRON_SECRET",
  ];
  for (const key of important) {
    if (!process.env[key]) warnings.push(key);
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required server environment variables: ${missing.join(
        ", "
      )}. Set them in .env.local before starting.`
    );
  }

  if (warnings.length > 0) {
    console.warn(
      `[DPA/SECURITY WARNING] Missing recommended environment variables: ${warnings.join(
        ", "
      )}. Related features (encryption, SMS, email, cron) will be unavailable.`
    );
  }

  return { missing, warnings };
}

export function getRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}
