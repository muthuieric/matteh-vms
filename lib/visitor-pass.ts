import crypto from "crypto";
import { SupabaseClient } from "@supabase/supabase-js";

function getPassSecret(): string {
  const secret = process.env.VISITOR_PASS_SECRET || process.env.FIELD_HASH_SALT;
  if (!secret) {
    throw new Error(
      "VISITOR_PASS_SECRET is not set. Add it to .env.local to sign visitor passes."
    );
  }
  return secret;
}

export function createVisitorPassToken(visitorId: string): string {
  const now = Date.now();
  const payload = Buffer.from(
    JSON.stringify({ visitorId, iat: now, exp: now + 24 * 60 * 60 * 1000 })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getPassSecret())
    .update(payload)
    .digest("base64url");
  return payload + "." + sig;
}

export function verifyVisitorPassToken(token: string): string | null {
  try {
    const [body, sig] = token.split(".");
    if (!body || !sig) return null;
    const expected = crypto
      .createHmac("sha256", getPassSecret())
      .update(body)
      .digest("base64url");
    if (
      expected.length !== sig.length ||
      !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))
    ) {
      return null;
    }
    const json = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (json.exp && Date.now() > json.exp) return null;
    return json.visitorId || null;
  } catch {
    return null;
  }
}

export function generatePassCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export async function createPass(
  supabase: SupabaseClient,
  visitorId: string,
  companyId: string
): Promise<{ token: string; code: string }> {
  const token = createVisitorPassToken(visitorId);
  const code = generatePassCode();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  await supabase.from("visitor_passes").insert({
    visitor_id: visitorId,
    company_id: companyId,
    token,
    code,
    status: "pending",
    expires_at: expiresAt,
  });
  return { token, code };
}