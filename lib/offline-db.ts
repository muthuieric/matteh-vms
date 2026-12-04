"use client";

import Dexie, { Table } from "dexie";

export type OfflineVisitor = {
  id: string;
  company_id: string;
  name: string;
  phone?: string;
  status: string;
  host_name?: string;
  created_at: string;
  cached_at: number;
};

export type SyncAction = {
  id?: number;
  type: "confirm_entry" | "register_walk_in" | "checkout";
  payload: Record<string, unknown>;
  status: "pending" | "syncing" | "deleted" | "failed";
  temp_id?: string;
  retries: number;
  created_at: number;
};

class OfflineDB extends Dexie {
  visitors!: Table<OfflineVisitor, string>;
  syncQueue!: Table<SyncAction, number>;

  constructor() {
    super("karibu-vms-offline");
    this.version(1).stores({
      visitors: "id, company_id, status, cached_at",
      syncQueue: "++id, status, type, created_at",
    });
  }
}

let _db: OfflineDB | null = null;

export function getOfflineDB(): OfflineDB {
  if (!_db) _db = new OfflineDB();
  return _db;
}

export async function cacheVisitors(
  visitors: OfflineVisitor[]
): Promise<void> {
  const db = getOfflineDB();
  await db.transaction("rw", db.visitors, async () => {
    await db.visitors.bulkPut(visitors);
  });
}

export async function getCachedVisitors(
  companyId: string
): Promise<OfflineVisitor[]> {
  const db = getOfflineDB();
  return db.visitors.where("company_id").equals(companyId).toArray();
}

export async function enqueueAction(
  action: Omit<SyncAction, "id" | "status" | "retries" | "created_at">
): Promise<number> {
  const db = getOfflineDB();
  return db.syncQueue.add({
    ...action,
    status: "pending",
    retries: 0,
    created_at: Date.now(),
  });
}

export async function getPendingActions(): Promise<SyncAction[]> {
  const db = getOfflineDB();
  return db.syncQueue.where("status").equals("pending").toArray();
}

export async function cleanupStaleCache(
  companyId: string,
  maxAgeMs = 24 * 60 * 60 * 1000
): Promise<void> {
  const db = getOfflineDB();
  const cutoff = Date.now() - maxAgeMs;
  await db.visitors
    .where("company_id")
    .equals(companyId)
    .and((v) => v.cached_at < cutoff)
    .delete();
}