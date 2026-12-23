import { readSignedToken } from "@/lib/signed-token";

// Passes are no longer issued: a visitor is let in with the code the guard sends. A pass
// given out before still opens its status page and the self check-out page until it expires.
export function verifyVisitorPassToken(token: string): string | null {
  return readSignedToken("visitor-pass", token);
}
