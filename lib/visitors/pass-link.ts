/** The address a pass QR code opens. */
export function passPath(token: string): string {
  return `/visitor-pass/${token}`;
}

/** Reads the pass token from a scanned link, or from a token on its own. */
export function readPassToken(scanned: string): string | null {
  const token = scanned.trim().match(/^(?:https?:\/\/[^/\s]+\/visitor-pass\/)?([\w-]+\.[\w-]+)$/)?.[1];
  return token ?? null;
}
