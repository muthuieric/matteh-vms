import { createSignedToken, readSignedToken } from "@/lib/signed-token";

export function createVisitorPassToken(visitorId: string, expiresAt: Date): string {
  return createSignedToken("visitor-pass", visitorId, expiresAt);
}

export function verifyVisitorPassToken(token: string): string | null {
  return readSignedToken("visitor-pass", token);
}
