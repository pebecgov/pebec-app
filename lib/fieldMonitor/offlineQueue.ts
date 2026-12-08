import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type {
  CapturedLocalFile,
  OfflineQueueEntry,
  OfflineQueueStatus,
  SubmitCapturedEntryResult,
} from "./types";

const DB_NAME = "pebec-field-monitor";
const DB_VERSION = 2;
const STORE = "queue";

interface FieldMonitorDB extends DBSchema {
  queue: {
    key: string;
    value: OfflineQueueEntry;
    indexes: {
      "by-status": OfflineQueueStatus;
      "by-createdAt": number;
      "by-monitorUserId": string;
    };
  };
}

let dbPromise: Promise<IDBPDatabase<FieldMonitorDB>> | null = null;

function getDb() {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is not available"));
  }
  if (!dbPromise) {
    dbPromise = openDB<FieldMonitorDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion, _newVersion, transaction) {
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: "clientId" });
          store.createIndex("by-status", "status");
          store.createIndex("by-createdAt", "createdAt");
          store.createIndex("by-monitorUserId", "monitorUserId");
          return;
        }
        if (oldVersion < 2) {
          const store = transaction.objectStore(STORE);
          if (!store.indexNames.contains("by-monitorUserId")) {
            store.createIndex("by-monitorUserId", "monitorUserId");
          }
        }
      },
    });
  }
  return dbPromise;
}

/** Entries without monitorUserId (pre-isolation) are locked for every user. */
export function isQueueEntryOwnedBy(
  entry: OfflineQueueEntry,
  monitorUserId: string | null | undefined,
): boolean {
  if (!monitorUserId) return false;
  if (!entry.monitorUserId) return false;
  return entry.monitorUserId === monitorUserId;
}

export async function enqueueEntry(args: {
  clientId: string;
  monitorUserId: string;
  payload: OfflineQueueEntry["payload"];
  localFiles: CapturedLocalFile[];
}): Promise<OfflineQueueEntry> {
  if (!args.monitorUserId.trim()) {
    throw new Error("monitorUserId is required to queue a capture");
  }
  const now = Date.now();
  const entry: OfflineQueueEntry = {
    clientId: args.clientId,
    monitorUserId: args.monitorUserId,
    payload: args.payload,
    localFiles: args.localFiles,
    status: "queued",
    attemptCount: 0,
    lastError: null,
    createdAt: now,
    updatedAt: now,
  };
  const db = await getDb();
  const existing = await db.get(STORE, args.clientId);
  if (existing && existing.status === "synced") {
    return existing;
  }
  if (existing && (existing.status === "queued" || existing.status === "syncing")) {
    return existing;
  }
  await db.put(STORE, entry);
  notifyQueueListeners();
  return entry;
}

export async function getQueueEntry(
  clientId: string,
): Promise<OfflineQueueEntry | undefined> {
  const db = await getDb();
  return db.get(STORE, clientId);
}

export async function listQueueEntries(): Promise<OfflineQueueEntry[]> {
  const db = await getDb();
  const all = await db.getAll(STORE);
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

export async function listPendingEntries(
  monitorUserId?: string | null,
): Promise<OfflineQueueEntry[]> {
  const all = await listQueueEntries();
  return all.filter((e) => {
    if (e.status === "synced") return false;
    if (monitorUserId == null) return true;
    return isQueueEntryOwnedBy(e, monitorUserId);
  });
}

export async function listOwnedPendingEntries(
  monitorUserId: string,
): Promise<OfflineQueueEntry[]> {
  return listPendingEntries(monitorUserId);
}

export async function countPendingEntries(
  monitorUserId?: string | null,
): Promise<number> {
  const pending = await listPendingEntries(monitorUserId);
  return pending.length;
}

export async function updateQueueEntry(
  clientId: string,
  patch: Partial<OfflineQueueEntry>,
): Promise<OfflineQueueEntry | undefined> {
  const db = await getDb();
  const existing = await db.get(STORE, clientId);
  if (!existing) return undefined;
  const next: OfflineQueueEntry = {
    ...existing,
    ...patch,
    clientId: existing.clientId,
    monitorUserId: existing.monitorUserId || patch.monitorUserId || "",
    updatedAt: Date.now(),
  };
  await db.put(STORE, next);
  notifyQueueListeners();
  return next;
}

export async function markSyncing(clientId: string) {
  return updateQueueEntry(clientId, {
    status: "syncing",
    lastError: null,
  });
}

export async function markSynced(
  clientId: string,
  syncedResult: SubmitCapturedEntryResult,
) {
  return updateQueueEntry(clientId, {
    status: "synced",
    lastError: null,
    syncedResult,
    localFiles: [],
  });
}

export async function markFailed(
  clientId: string,
  lastError: string,
  attemptCount: number,
) {
  return updateQueueEntry(clientId, {
    status: "failed",
    lastError,
    attemptCount,
  });
}

export async function markQueuedForRetry(clientId: string) {
  return updateQueueEntry(clientId, {
    status: "queued",
    lastError: null,
  });
}

/** Delete only when not yet synced. */
export async function deleteQueueEntry(clientId: string): Promise<boolean> {
  const db = await getDb();
  const existing = await db.get(STORE, clientId);
  if (!existing) return false;
  if (existing.status === "synced") {
    throw new Error("Synced entries cannot be deleted from the pending queue");
  }
  if (existing.status === "syncing") {
    throw new Error("Cannot delete an entry while it is syncing");
  }
  await db.delete(STORE, clientId);
  notifyQueueListeners();
  return true;
}

type QueueListener = () => void;
const listeners = new Set<QueueListener>();

export function subscribeQueue(listener: QueueListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notifyQueueListeners() {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || !navigator.storage?.persist) {
      return false;
    }
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
