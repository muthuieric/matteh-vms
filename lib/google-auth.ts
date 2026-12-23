import { createSign } from "node:crypto";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/cloud-vision";

type ServiceAccount = { project_id: string; client_email: string; private_key: string };

let cached: { token: string; expiresAt: number; account: string } | null = null;

/** Reads the service account key, given as JSON or as base64 of it. Null when not usable. */
export function googleServiceAccount(): ServiceAccount | null {
  const value = process.env.GOOGLE_CLOUD_CREDENTIALS?.trim();
  if (!value) return null;
  try {
    const key = JSON.parse(
      value.startsWith("{") ? value : Buffer.from(value, "base64").toString("utf8")
    );
    return key.project_id && key.client_email && key.private_key ? key : null;
  } catch {
    console.error("GOOGLE_CLOUD_CREDENTIALS is not a valid service account key.");
    return null;
  }
}

/** An access token for Cloud Vision only. It lasts an hour and is reused until shortly before. */
export async function googleAccessToken(
  account: ServiceAccount,
  signal: AbortSignal
): Promise<string> {
  const now = Date.now();
  if (cached && cached.account === account.client_email && cached.expiresAt - 60_000 > now) {
    return cached.token;
  }

  const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString("base64url");
  const issuedAt = Math.floor(now / 1000);
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: account.client_email,
    scope: SCOPE,
    aud: TOKEN_URL,
    iat: issuedAt,
    exp: issuedAt + 3600,
  })}`;
  const signature = createSign("RSA-SHA256")
    .update(unsigned)
    .sign(account.private_key.replace(/\\n/g, "\n"), "base64url");

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
    signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || typeof result?.access_token !== "string") {
    throw new Error(`Google sign-in refused: ${response.status}`);
  }
  cached = {
    token: result.access_token,
    expiresAt: now + (Number(result.expires_in) || 0) * 1000,
    account: account.client_email,
  };
  return cached.token;
}
