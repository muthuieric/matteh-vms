/**
 * Supabase Lock Error Handler
 * =============================
 *
 * Supabase Auth-JS uses the Web Locks API (navigator.locks) internally to
 * serialize token-refresh operations. When concurrent requests contend for
 * the same lock, one may "steal" it from another, causing the original
 * request's promise to reject with an AbortError:
 *
 *   "Lock broken by another request with the 'steal' option."
 *
 * This is a benign race condition: the lock being stolen simply means
 * another request already handled the token refresh, so the current
 * request can safely skip it. These helpers detect and swallow that error
 * so it does not crash the runtime.
 */

/**
 * The exact message Supabase's mutex emits when a lock is stolen.
 */
const LOCK_BROKEN_MESSAGE =
  "Lock broken by another request with the 'steal' option.";

/**
 * Returns true when the given value is an AbortError caused by a Supabase
 * lock being broken by another request with the `steal` option.
 */
export function isLockBrokenError(error: unknown): boolean {
  if (error === null || error === undefined) return false;

  // DOM AbortError instances have name === "AbortError"
  if (
    typeof error === "object" &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  ) {
    const message =
      typeof (error as { message?: unknown }).message === "string"
        ? ((error as unknown) as { message: string }).message
        : "";
    return message.includes(LOCK_BROKEN_MESSAGE);
  }

  // Fallback: any error whose stringified form contains the message.
  return String(error).includes(LOCK_BROKEN_MESSAGE);
}

/**
 * Wraps an async function so that a lock-broken AbortError is caught and
 * treated as a no-op (the function resolves with undefined instead of
 * throwing). Use this around Supabase auth calls where a stolen lock is
 * harmless because another request already completed the refresh.
 */
export async function withLockErrorHandler<T>(
  fn: () => Promise<T>
): Promise<T | undefined> {
  try {
    return await fn();
  } catch (error) {
    if (isLockBrokenError(error)) {
      // Benign: another request stole the lock and already refreshed the session.
      return undefined;
    }
    throw error;
  }
}

/**
 * Installs a global unhandled-rejection handler that suppresses lock-broken
 * AbortErrors thrown by Supabase's background token-refresh (which can happen
 * outside of React rendering, where error boundaries cannot reach).
 *
 * Call this once from a client component (e.g. inside a useEffect in the root
 * layout or a top-level provider).
 */
export function installLockBrokenRejectionHandler(): () => void {
  const handler = (event: PromiseRejectionEvent) => {
    if (isLockBrokenError(event.reason)) {
      event.preventDefault();
    }
  };

  window.addEventListener("unhandledrejection", handler);
  return () => window.removeEventListener("unhandledrejection", handler);
}
