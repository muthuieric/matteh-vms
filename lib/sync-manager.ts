"use client";

import { getOfflineDB, getPendingActions, SyncAction } from "@/lib/offline-db";
import { supabase } from "@/lib/supabase";

const MAX_RETRIES = 3;

export async function syncPendingActions(): Promise<{
  synced: number;
  failed: number;
}> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { synced: 0, failed: 0 };
  }

  const db = getOfflineDB();
  const actions = await getPendingActions();
  let synced = 0;
  let failed = 0;

  for (const action of actions) {
    if (!action.id) continue;
    await db.syncQueue.update(action.id, { status: "syncing" });
    try {
      await executeAction(action);
      await db.syncQueue.delete(action.id);
      synced++;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "";
      const isHard = message && /4\d\d/.test(message);
      if (isHard || action.retries >= MAX_RETRIES) {
        await db.syncQueue.update(action.id, { status: "failed" });
        failed++;
      } else {
        await db.syncQueue.update(action.id, {
          status: "pending",
          retries: action.retries + 1,
        });
      }
    }
  }
  return { synced, failed };
}

async function executeAction(action: SyncAction): Promise<void> {
  const payload = action.payload;
  switch (action.type) {
    case "confirm_entry":
      await supabase
        .from("visitors")
        .update({ status: "checked_in", checked_in_at: new Date().toISOString() })
        .eq("id", payload.visitorId);
      break;
    case "register_walk_in":
      await supabase.from("visitors").insert(payload);
      break;
    case "checkout":
      await supabase
        .from("visitors")
        .update({
          status: "checked_out",
          checked_out_at: new Date().toISOString(),
        })
        .eq("id", payload.visitorId);
      break;
  }
}

export async function refreshVisitorCache(
  companyId: string
): Promise<void> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return;

  const { data } = await supabase
    .from("visitors")
    .select("*")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(500);

  if (data) {
    const { cacheVisitors } = await import("@/lib/offline-db");
    await cacheVisitors(
      data.map((v: {
        id: string;
        company_id: string;
        name: string;
        phone: string | null;
        status: string;
        host_name: string | null;
        created_at: string;
      }) => ({
        id: v.id,
        company_id: v.company_id,
        name: v.name,
        phone: v.phone || undefined,
        status: v.status,
        host_name: v.host_name || undefined,
        created_at: v.created_at,
        cached_at: Date.now(),
      }))
    );
  }
}

export function setupOnlineListener(companyId: string): () => void {
  const handler = () => {
    syncPendingActions().then(() => refreshVisitorCache(companyId));
  };
  if (typeof window !== "undefined") {
    window.addEventListener("online", handler);
    return () => window.removeEventListener("online", handler);
  }
  return () => {};
}