import { createHmac, timingSafeEqual } from "node:crypto";

type TokenKind = "visitor-pass" | "visitor-access";

function getSecret(): string {
  const secret = process.env.VISITOR_PASS_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("VISITOR_PASS_SECRET must contain at least 32 bytes.");
  }
  return secret;
}

function sign(payload: string): string {
  return createHmac("sha256", getSecret()).update(payload).digest("base64url");
}

/** Creates a signed, expiring token that is only valid for its own kind. */
export function createSignedToken(kind: TokenKind, subject: string, expiresAt: Date): string {
  const payload = Buffer.from(
    JSON.stringify({ kind, sub: subject, exp: expiresAt.getTime() })
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** Returns the subject, or null when the token is forged, expired or of another kind. */
export function readSignedToken(kind: TokenKind, token: string): string | null {
  const [payload, signature, ...extra] = token.split(".");
  if (!payload || !signature || extra.length > 0) return null;

  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  try {
    const claims: { kind?: unknown; sub?: unknown; exp?: unknown } = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    );
    if (claims.kind !== kind || typeof claims.sub !== "string") return null;
    if (typeof claims.exp !== "number" || claims.exp <= Date.now()) return null;
    return claims.sub;
  } catch {
    return null;
  }
}
