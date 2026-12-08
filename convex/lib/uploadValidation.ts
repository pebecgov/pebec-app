import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

const ALLOWED_CONTENT_TYPES = new Set([
  // Images
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/heic",
  "image/heif",
  "image/bmp",
  // PDF
  "application/pdf",
  // Audio
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/aac",
  "audio/wav",
  "audio/x-wav",
  "audio/webm",
  "audio/ogg",
  "audio/opus",
  "audio/amr",
  "audio/3gpp",
  // Office docs
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/csv",
]);

function normalizeContentType(contentType: string | undefined): string {
  if (!contentType) return "";
  return contentType.split(";")[0]?.trim().toLowerCase() ?? "";
}

export function isAllowedUploadContentType(
  contentType: string | undefined,
): boolean {
  const normalized = normalizeContentType(contentType);
  if (!normalized) return false;
  if (ALLOWED_CONTENT_TYPES.has(normalized)) return true;
  if (normalized.startsWith("image/")) return true;
  if (normalized.startsWith("audio/")) return true;
  return false;
}

/**
 * Validate a Convex storage object after upload. Deletes the file and throws
 * if size/type checks fail.
 */
export async function assertValidUploadedFile(
  ctx: MutationCtx,
  storageId: Id<"_storage">,
): Promise<void> {
  const metadata = await ctx.db.system.get(storageId);
  if (!metadata) {
    throw new Error("Uploaded file not found");
  }

  if (metadata.size > MAX_UPLOAD_BYTES) {
    await ctx.storage.delete(storageId);
    throw new Error("File exceeds maximum size of 50MB");
  }

  if (!isAllowedUploadContentType(metadata.contentType)) {
    await ctx.storage.delete(storageId);
    throw new Error(
      "File type not allowed. Allowed: images, PDF, audio, and Office documents.",
    );
  }
}

export async function assertValidUploadedFiles(
  ctx: MutationCtx,
  storageIds: Id<"_storage">[] | undefined,
): Promise<void> {
  if (!storageIds?.length) return;
  for (const storageId of storageIds) {
    await assertValidUploadedFile(ctx, storageId);
  }
}
