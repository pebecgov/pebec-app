import {
  countPendingEntries,
  getQueueEntry,
  listPendingEntries,
  markFailed,
  markQueuedForRetry,
  markSynced,
  markSyncing,
  subscribeQueue,
} from "./offlineQueue";
import type {
  OfflineQueueEntry,
  SyncDeps,
  SubmitCapturedEntryResult,
} from "./types";
import type { Id } from "@/convex/_generated/dataModel";

export const MAX_SYNC_ATTEMPTS = 5;
const TIMER_MS = 30_000;

type AuthPauseState = {
  paused: boolean;
  pendingCount: number;
  reason: string | null;
};

let deps: SyncDeps | null = null;
let running = false;
let timer: ReturnType<typeof setInterval> | null = null;
let authPaused = false;
let authPauseReason: string | null = null;
let started = false;

type SyncListener = () => void;
const listeners = new Set<SyncListener>();

export function subscribeSyncState(listener: SyncListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify() {
  for (const l of listeners) {
    try {
      l();
    } catch {
      /* ignore */
    }
  }
}

export function getAuthPauseState(): AuthPauseState {
  return {
    paused: authPaused,
    pendingCount: 0, // filled async by hooks
    reason: authPauseReason,
  };
}

export async function getAuthPauseStateAsync(): Promise<AuthPauseState> {
  return {
    paused: authPaused,
    pendingCount: authPaused
      ? await countPendingEntries(deps?.monitorUserId)
      : 0,
    reason: authPauseReason,
  };
}

export function isAuthPaused(): boolean {
  return authPaused;
}

export function setSyncDeps(next: SyncDeps) {
  deps = next;
}

function isAuthError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err ?? "");
  const lower = message.toLowerCase();
  return (
    lower.includes("unauthorized") ||
    lower.includes("unauthenticated") ||
    lower.includes("not authenticated") ||
    lower.includes("authentication required") ||
    (lower.includes("auth") && lower.includes("expired")) ||
    lower.includes("please sign in") ||
    lower.includes("invalid token") ||
    lower.includes("jwt")
  );
}

function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const message = err instanceof Error ? err.message : String(err ?? "");
  const lower = message.toLowerCase();
  return (
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("network request failed") ||
    lower.includes("load failed") ||
    lower.includes("offline") ||
    lower.includes("timeout") ||
    (err instanceof TypeError && lower.includes("fetch"))
  );
}

function backoffMs(attemptCount: number): number {
  return Math.min(60_000, 1000 * 2 ** Math.max(0, attemptCount - 1));
}

async function uploadLocalFiles(
  entry: OfflineQueueEntry,
): Promise<Id<"_storage">[]> {
  if (!deps) throw new Error("Sync dependencies not configured");
  const existing = entry.payload.attachments ?? [];
  if (entry.localFiles.length === 0) return existing;

  const uploaded: Id<"_storage">[] = [...existing];
  for (const file of entry.localFiles) {
    const uploadUrl = await deps.generateUploadUrl();
    const response = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": file.mimeType || "application/octet-stream" },
      body: file.blob,
    });
    if (!response.ok) {
      throw new Error(`Attachment upload failed (${response.status})`);
    }
    const json = (await response.json()) as { storageId?: Id<"_storage"> };
    if (!json.storageId) {
      throw new Error("Attachment upload did not return a storage id");
    }
    await deps.saveUploadedFile({
      storageId: json.storageId,
      fileName: file.fileName,
    });
    uploaded.push(json.storageId);
  }
  return uploaded;
}

async function syncOne(entry: OfflineQueueEntry): Promise<"ok" | "auth" | "fail"> {
  if (!deps) return "fail";
  if (!deps.monitorUserId || entry.monitorUserId !== deps.monitorUserId) {
    // Never submit another monitor's (or legacy unlocked) entries.
    return "fail";
  }
  const attempt = entry.attemptCount + 1;
  await markSyncing(entry.clientId);

  try {
    const attachments = await uploadLocalFiles(entry);
    const result = await deps.submitFn({
      ...entry.payload,
      clientId: entry.clientId,
      attachments,
      localFiles: undefined,
    });
    await markSynced(entry.clientId, result);
    return "ok";
  } catch (err) {
    if (isAuthError(err)) {
      await updateBackToQueued(entry.clientId, attempt, err);
      return "auth";
    }
    const message =
      err instanceof Error ? err.message : "Sync failed";
    if (isNetworkError(err)) {
      if (attempt >= MAX_SYNC_ATTEMPTS) {
        await markFailed(entry.clientId, message, attempt);
      } else {
        await updateBackToQueued(entry.clientId, attempt, err);
        await sleep(backoffMs(attempt));
      }
      return "fail";
    }
    // Server / validation errors → failed immediately
    await markFailed(entry.clientId, message, attempt);
    return "fail";
  }
}

async function updateBackToQueued(
  clientId: string,
  attemptCount: number,
  err: unknown,
) {
  const message = err instanceof Error ? err.message : "Sync failed";
  const current = await getQueueEntry(clientId);
  if (!current || current.status === "synced") return;
  const { updateQueueEntry } = await import("./offlineQueue");
  await updateQueueEntry(clientId, {
    status: "queued",
    attemptCount,
    lastError: message,
  });
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runSyncCycle(): Promise<void> {
  if (running) return;
  if (authPaused) {
    notify();
    return;
  }
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  if (!deps) return;

  running = true;
  notify();
  try {
    const pending = await listPendingEntries(deps.monitorUserId);
    for (const entry of pending) {
      if (authPaused) break;
      if (typeof navigator !== "undefined" && !navigator.onLine) break;
      if (entry.status === "failed" && entry.attemptCount >= MAX_SYNC_ATTEMPTS) {
        continue;
      }
      // Manual-failed with remaining attempts still eligible when re-queued
      if (entry.status === "failed") continue;
      if (entry.monitorUserId !== deps.monitorUserId) continue;

      const outcome = await syncOne(entry);
      if (outcome === "auth") {
        authPaused = true;
        authPauseReason =
          "Your session expired. Sign in again to sync pending entries.";
        notify();
        break;
      }
    }
  } finally {
    running = false;
    notify();
    maybeArmTimer();
  }
}

export async function retryEntry(clientId: string): Promise<void> {
  const entry = await getQueueEntry(clientId);
  if (!entry || entry.status === "synced") return;
  if (!deps?.monitorUserId || entry.monitorUserId !== deps.monitorUserId) {
    throw new Error("This entry belongs to another signed-in monitor and is locked");
  }
  await markQueuedForRetry(clientId);
  if (authPaused) {
    // keep paused until re-login
    notify();
    return;
  }
  await runSyncCycle();
}

export function resumeAfterLogin() {
  authPaused = false;
  authPauseReason = null;
  notify();
  void runSyncCycle();
}

function maybeArmTimer() {
  if (timer) return;
  timer = setInterval(() => {
    void (async () => {
      const count = await countPendingEntries(deps?.monitorUserId);
      if (count === 0) {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
        return;
      }
      void runSyncCycle();
    })();
  }, TIMER_MS);
}

export function startSyncRunner(nextDeps: SyncDeps) {
  setSyncDeps(nextDeps);
  if (started || typeof window === "undefined") return;
  started = true;

  const kick = () => {
    void runSyncCycle();
  };

  window.addEventListener("online", kick);
  window.addEventListener("focus", kick);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") kick();
  });
  subscribeQueue(() => {
    maybeArmTimer();
    if (navigator.onLine && !authPaused) kick();
  });

  kick();
  maybeArmTimer();
}

export function isSyncRunning(): boolean {
  return running;
}

/** Exported for tests / confirmation UX after enqueue. */
export async function syncEntryNow(
  clientId: string,
): Promise<SubmitCapturedEntryResult | null> {
  if (!deps) return null;
  if (authPaused) return null;
  if (typeof navigator !== "undefined" && !navigator.onLine) return null;
  const entry = await getQueueEntry(clientId);
  if (!entry || entry.status === "synced") {
    return entry?.syncedResult ?? null;
  }
  if (entry.monitorUserId !== deps.monitorUserId) {
    return null;
  }
  const outcome = await syncOne(entry);
  if (outcome === "auth") {
    authPaused = true;
    authPauseReason =
      "Your session expired. Sign in again to sync pending entries.";
    notify();
    return null;
  }
  const updated = await getQueueEntry(clientId);
  return updated?.status === "synced" ? updated.syncedResult ?? null : null;
}
