"use client";

import { getOfflineDB, type SyncAction, getPendingActions, enqueueAction } from "@/lib/offline-db";
import { authedFetch } from "@/lib/client-api";

export type SyncResult = {
  processed: number;
  succeeded: number;
  failed: number;
  conflicts: number;
};

const MAX_RETRIES = 5;
const INITIAL_BACKOFF_MS = 1000;

const ENDPOINT_MAP: Record<string, string> = {
  confirm_entry: "/api/guard/visitors/confirm-pre-registered",
  register_walk_in: "/api/visitors/register",
  checkout: "/api/visitors/checkout",
};

function backoffMs(retry: number): number {
  return Math.min(INITIAL_BACKOFF_MS * 2 ** retry, 30_000);
}

function shouldRetry(error: unknown, status: number | null): boolean {
  if (status === 409 || status === 422) return false; // conflict / validation — do not retry blindly
  if (status === 401 || status === 403) return false; // auth — do not retry
  if (status === 404) return false; // not found — do not retry
  return true; // network / 5xx — retry
}

/**
 * Processes the offline sync queue in FIFO order with conflict/retry handling.
 * Each action is posted to its canonical endpoint. On 409/422 the action is
 * marked failed (conflict). On network/5xx it is retried with exponential
 * backoff up to MAX_RETRIES, then marked failed.
 */
export async function syncPendingActions(): Promise<SyncResult> {
  const result: SyncResult = { processed: 0, succeeded: 0, failed: 0, conflicts: 0 };
  const db = getOfflineDB();

  const pending = await getPendingActions();
  if (pending.length === 0) return result;

  for (const action of pending) {
    result.processed++;
    const endpoint = ENDPOINT_MAP[action.type];
    if (!endpoint) {
      await db.syncQueue.update(action.id!, { status: "failed" });
      result.failed++;
      continue;
    }

    let lastStatus: number | null = null;
    let succeeded = false;
    let conflicted = false;

    for (let retry = 0; retry <= MAX_RETRIES; retry++) {
      if (retry > 0) {
        await new Promise((r) => setTimeout(r, backoffMs(retry - 1)));
      }

      try {
        const res = await authedFetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(action.payload),
        });

        lastStatus = res.status;

        if (res.ok) {
          succeeded = true;
          break;
        }

        if (res.status === 409 || res.status === 422) {
          conflicted = true;
          break;
        }

        if (!shouldRetry(null, res.status)) {
          break;
        }
      } catch (err) {
        // Network failure — retry with backoff.
        lastStatus = null;
        if (retry === MAX_RETRIES) {
          console.error(`[sync-manager] action ${action.id} failed after ${MAX_RETRIES} retries:`, err);
        }
      }
    }

    if (succeeded) {
      await db.syncQueue.delete(action.id!);
      result.succeeded++;
    } else if (conflicted) {
      await db.syncQueue.update(action.id!, { status: "failed" });
      result.conflicts++;
      result.failed++;
    } else {
      await db.syncQueue.update(action.id!, {
        status: "failed",
        retries: MAX_RETRIES,
      });
      result.failed++;
    }
  }

  return result;
}

export { enqueueAction, getPendingActions };
