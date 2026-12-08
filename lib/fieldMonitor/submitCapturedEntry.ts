import {
  enqueueEntry,
  requestPersistentStorage,
} from "./offlineQueue";
import { setSyncDeps, syncEntryNow } from "./syncRunner";
import type {
  CapturedEntryPayload,
  QueuedCaptureResult,
  SyncDeps,
} from "./types";

/**
 * Always persists to the offline queue first, then attempts an immediate sync
 * when online. The caller should show instant confirmation either way.
 *
 * Offline queue / sync runner can fully own retries; server `clientId` dedupe
 * keeps retries safe.
 *
 * Sign-out: queued entries stay on device tagged with `monitorUserId`. Another
 * monitor signing in on the same browser sees them as locked and will never
 * submit them. The original monitor must sign back in to sync.
 */
export async function submitCapturedEntry(
  payload: CapturedEntryPayload,
  deps: SyncDeps,
): Promise<QueuedCaptureResult> {
  if (!deps.monitorUserId) {
    throw new Error("monitorUserId is required before queuing captures");
  }
  setSyncDeps(deps);
  void requestPersistentStorage();

  const { localFiles = [], attachments, ...rest } = payload;
  await enqueueEntry({
    clientId: payload.clientId,
    monitorUserId: deps.monitorUserId,
    payload: {
      ...rest,
      attachments: attachments ?? [],
    },
    localFiles,
  });

  let syncedResult: QueuedCaptureResult["syncedResult"];
  if (typeof navigator === "undefined" || navigator.onLine) {
    syncedResult =
      (await syncEntryNow(payload.clientId)) ?? undefined;
  }

  return {
    clientId: payload.clientId,
    queued: true,
    syncedResult,
  };
}

export type { SyncDeps };
