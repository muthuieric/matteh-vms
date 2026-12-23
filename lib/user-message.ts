/**
 * Turns a caught error into a sentence a guard, visitor or administrator can act on.
 * Messages our own API wrote are kept; browser, Supabase and database wording is replaced.
 */

const OFFLINE = "No connection. Check your internet and try again.";
const SIGNED_OUT = "You are no longer signed in. Sign in again to continue.";

const KNOWN: [RegExp, string][] = [
  [/failed to fetch|networkerror|load failed|network request failed|fetch failed/i, OFFLINE],
  [/invalid login credentials/i, "The email or password is not correct. Check both and try again."],
  [/captcha/i, "The security check did not pass. Wait for it to finish, then try again."],
  [/email not confirmed/i, "Confirm your email first. Open the link we sent you, then sign in."],
  [
    /rate limit|too many requests|for security purposes, you can only request/i,
    "Too many attempts. Wait a minute, then try again.",
  ],
  [/new password should be different/i, "Choose a password you have not used before."],
];

const SIGNED_OUT_PATTERN =
  /auth session missing|session_not_found|refresh token|jwt expired|invalid jwt|user from sub claim/i;

// Wording that only helps a developer.
const TECHNICAL =
  /unexpected token|unexpected end of json|not valid json|violates|duplicate key|row-level security|pgrst|permission denied|relation "|column "|syntax error|is not a function|cannot read propert|undefined|\bhttp \d{3}\b|status code/i;

function messageOf(error: unknown): string {
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return "";
}

export function isSignedOutError(error: unknown): boolean {
  return SIGNED_OUT_PATTERN.test(messageOf(error));
}

export function userMessage(error: unknown, fallback: string): string {
  const message = messageOf(error).trim();
  if (!message) return fallback;
  if (SIGNED_OUT_PATTERN.test(message)) return SIGNED_OUT;
  for (const [pattern, text] of KNOWN) if (pattern.test(message)) return text;
  if (error instanceof SyntaxError || TECHNICAL.test(message)) return fallback;
  return message;
}
