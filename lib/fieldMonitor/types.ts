import { Id } from "@/convex/_generated/dataModel";

export type FieldMonitorEntryType = "complaint" | "positive" | "negative";

export type CapturedCitizen = {
  name: string;
  email: string;
  phone: string;
};

/** Local file kept in IndexedDB until sync uploads it. */
export type CapturedLocalFile = {
  localId: string;
  fileName: string;
  mimeType: string;
  size: number;
  blob: Blob;
};

export type CapturedEntryPayload = {
  clientId: string;
  type: FieldMonitorEntryType;
  citizen: CapturedCitizen;
  consentGiven: boolean;
  mdaName?: string;
  title?: string;
  description: string;
  incidentDate?: number;
  /** Set after upload during sync; empty while queued offline. */
  attachments?: Id<"_storage">[];
  /** Local blobs queued for upload on sync. */
  localFiles?: CapturedLocalFile[];
};

export type SubmitCapturedEntryResult = {
  kind: FieldMonitorEntryType;
  ticketId: Id<"tickets"> | null;
  ticketNumber: string | null;
  trackingToken: string | null;
  feedbackId: Id<"citizen_feedback"> | null;
  duplicated: boolean;
};

export type SubmitCapturedEntryFn = (
  payload: CapturedEntryPayload,
) => Promise<SubmitCapturedEntryResult>;

export type GenerateUploadUrlFn = () => Promise<string>;

export type SaveUploadedFileFn = (args: {
  storageId: Id<"_storage">;
  fileName: string;
}) => Promise<unknown>;

/** Instant UX result after enqueue (sync may still be in flight). */
export type QueuedCaptureResult = {
  clientId: string;
  queued: true;
  /** Present when an immediate sync already finished successfully. */
  syncedResult?: SubmitCapturedEntryResult;
};

export type OfflineQueueStatus =
  | "queued"
  | "syncing"
  | "synced"
  | "failed";

export type OfflineQueueEntry = {
  clientId: string;
  /** Convex users._id of the monitor who captured this entry. */
  monitorUserId: string;
  payload: Omit<CapturedEntryPayload, "localFiles" | "attachments"> & {
    attachments?: Id<"_storage">[];
  };
  localFiles: CapturedLocalFile[];
  status: OfflineQueueStatus;
  attemptCount: number;
  lastError: string | null;
  createdAt: number;
  updatedAt: number;
  /** Server result once synced. */
  syncedResult?: SubmitCapturedEntryResult;
};

export type SyncDeps = {
  submitFn: SubmitCapturedEntryFn;
  generateUploadUrl: GenerateUploadUrlFn;
  saveUploadedFile: SaveUploadedFileFn;
  /** Only entries for this monitor are submitted. */
  monitorUserId: string;
};
