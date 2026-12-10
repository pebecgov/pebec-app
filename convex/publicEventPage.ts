import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { Doc } from "./_generated/dataModel";
import {
  generatePublicToken,
  requireAdmin,
  requireEventAccess,
} from "./attendanceLib";

type AgendaFile = NonNullable<Doc<"attendanceEvents">["agendaFiles"]>[number];
type AgendaItem = NonNullable<Doc<"attendanceEvents">["agendaItems"]>[number];

const MAX_AGENDA_FILES = 20;
const MAX_CUSTOM_SOCIALS = 5;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

const ALLOWED_CONTENT_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
]);

function isAllowedFile(fileName: string, contentType?: string) {
  const lower = fileName.toLowerCase();
  if (
    lower.endsWith(".pdf") ||
    lower.endsWith(".png") ||
    lower.endsWith(".jpg") ||
    lower.endsWith(".jpeg") ||
    lower.endsWith(".webp") ||
    lower.endsWith(".gif") ||
    lower.endsWith(".xls") ||
    lower.endsWith(".xlsx") ||
    lower.endsWith(".csv")
  ) {
    return true;
  }
  if (contentType && ALLOWED_CONTENT_TYPES.has(contentType)) return true;
  if (contentType?.startsWith("image/")) return true;
  return false;
}

async function getPublishedPublicEventPage(ctx: { db: any }, token: string) {
  const trimmed = token.trim();
  if (!trimmed) return null;
  const event = await ctx.db
    .query("attendanceEvents")
    .withIndex("by_publicEventToken", (q: any) =>
      q.eq("publicEventToken", trimmed)
    )
    .unique();
  if (!event) return null;
  if (!event.publicEventPageEnabled) return null;
  if (event.status !== "published") return null;
  return event;
}

/** Admin: enable/disable public event page and ensure a token exists. */
export const setPublicEventPage = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    enabled: v.boolean(),
  },
  handler: async (ctx, { eventId, enabled }) => {
    await requireAdmin(ctx);
    const event = await ctx.db.get(eventId);
    if (!event) throw new Error("Event not found");
    if (event.status === "completed") {
      throw new Error("Completed events cannot change public event page settings");
    }

    const patch: Record<string, unknown> = {
      publicEventPageEnabled: enabled,
      updatedAt: Date.now(),
    };
    if (enabled && !event.publicEventToken) {
      patch.publicEventToken = generatePublicToken();
    }
    await ctx.db.patch(eventId, patch);
    const updated = await ctx.db.get(eventId);
    return {
      enabled: updated!.publicEventPageEnabled ?? false,
      publicEventToken: updated!.publicEventToken ?? null,
    };
  },
});

export const regeneratePublicEventToken = mutation({
  args: { eventId: v.id("attendanceEvents") },
  handler: async (ctx, { eventId }) => {
    await requireAdmin(ctx);
    const event = await ctx.db.get(eventId);
    if (!event) throw new Error("Event not found");
    if (event.status === "completed") {
      throw new Error("Completed events cannot regenerate public links");
    }
    const publicEventToken = generatePublicToken();
    await ctx.db.patch(eventId, {
      publicEventToken,
      updatedAt: Date.now(),
    });
    return { publicEventToken };
  },
});

const agendaItemValidator = v.object({
  id: v.string(),
  time: v.string(),
  timeTo: v.optional(v.string()),
  title: v.string(),
  detail: v.string(),
});

export const updateEventPageContent = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    agendaItems: v.optional(v.array(agendaItemValidator)),
    fileDisplayNames: v.optional(
      v.array(
        v.object({
          storageId: v.id("_storage"),
          displayName: v.string(),
        })
      )
    ),
    customSocialLinks: v.optional(
      v.array(
        v.object({
          id: v.string(),
          label: v.string(),
          url: v.string(),
        })
      )
    ),
  },
  handler: async (
    ctx,
    { eventId, agendaItems, fileDisplayNames, customSocialLinks }
  ) => {
    await requireAdmin(ctx);
    const event = await ctx.db.get(eventId);
    if (!event) throw new Error("Event not found");
    if (event.status === "completed") {
      throw new Error("Completed events cannot edit the public event page");
    }

    const patch: Record<string, unknown> = { updatedAt: Date.now() };

    if (agendaItems !== undefined) {
      if (agendaItems.length > 50) {
        throw new Error("You can add up to 50 agenda items");
      }
      const existingNoteById = new Map(
        (event.agendaItems ?? []).map((item) => [item.id, item.stageNote])
      );
      const cleaned = agendaItems
        .map((item, index) => {
          const id = item.id.trim() || `agenda_${Date.now()}_${index}`;
          const timeTo = item.timeTo?.trim() || undefined;
          const stageNote = existingNoteById.get(id);
          return {
            id,
            time: item.time.trim(),
            timeTo,
            title: item.title.trim(),
            detail: item.detail.trim(),
            ...(stageNote ? { stageNote } : {}),
          };
        })
        .filter(
          (item) => item.time || item.timeTo || item.title || item.detail
        );
      for (const item of cleaned) {
        if (!item.title) throw new Error("Each agenda row needs a title");
        if (item.time && item.timeTo && item.timeTo < item.time) {
          throw new Error(
            `"${item.title}" end time must be after the start time`
          );
        }
      }
      cleaned.sort((a, b) => {
        if (!a.time && !b.time) return 0;
        if (!a.time) return 1;
        if (!b.time) return -1;
        return a.time.localeCompare(b.time);
      });
      patch.agendaItems = cleaned;
    }

    if (fileDisplayNames !== undefined) {
      const existing = event.agendaFiles ?? [];
      const nameById = new Map(
        fileDisplayNames.map((f) => [f.storageId, f.displayName.trim()])
      );
      patch.agendaFiles = existing.map((file) => ({
        ...file,
        displayName: nameById.has(file.storageId)
          ? nameById.get(file.storageId) || undefined
          : file.displayName,
      }));
    }

    if (customSocialLinks !== undefined) {
      if (customSocialLinks.length > MAX_CUSTOM_SOCIALS) {
        throw new Error(`You can add up to ${MAX_CUSTOM_SOCIALS} custom social links`);
      }
      const cleaned = customSocialLinks
        .map((link, index) => ({
          id: link.id.trim() || `social_${Date.now()}_${index}`,
          label: link.label.trim(),
          url: link.url.trim(),
        }))
        .filter((link) => link.label && link.url);
      for (const link of cleaned) {
        let parsed: URL;
        try {
          parsed = new URL(link.url);
        } catch {
          throw new Error(`Invalid URL for "${link.label}"`);
        }
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          throw new Error(`URL for "${link.label}" must start with http:// or https://`);
        }
      }
      patch.customSocialLinks = cleaned;
    }

    await ctx.db.patch(eventId, patch);
    return eventId;
  },
});

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const addAgendaFile = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    storageId: v.id("_storage"),
    fileName: v.string(),
    displayName: v.optional(v.string()),
    contentType: v.optional(v.string()),
    size: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const event = await ctx.db.get(args.eventId);
    if (!event) throw new Error("Event not found");
    if (event.status === "completed") {
      throw new Error("Completed events cannot add files");
    }

    const fileName = args.fileName.trim();
    if (!fileName) throw new Error("File name is required");
    if (!isAllowedFile(fileName, args.contentType)) {
      throw new Error("Only PDF, image, or Excel files are allowed");
    }
    if (args.size != null && args.size > MAX_FILE_BYTES) {
      throw new Error("File is too large (max 25MB)");
    }

    const existing = event.agendaFiles ?? [];
    if (existing.length >= MAX_AGENDA_FILES) {
      throw new Error(`You can attach up to ${MAX_AGENDA_FILES} files`);
    }

    const displayName =
      args.displayName?.trim() ||
      fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() ||
      "Document";

    const next = [
      ...existing,
      {
        storageId: args.storageId,
        fileName,
        displayName,
        contentType: args.contentType,
        size: args.size,
      },
    ];
    await ctx.db.patch(args.eventId, {
      agendaFiles: next,
      updatedAt: Date.now(),
    });
    return next.length;
  },
});

export const removeAgendaFile = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    storageId: v.id("_storage"),
  },
  handler: async (ctx, { eventId, storageId }) => {
    await requireAdmin(ctx);
    const event = await ctx.db.get(eventId);
    if (!event) throw new Error("Event not found");
    if (event.status === "completed") {
      throw new Error("Completed events cannot remove files");
    }

    const existing = event.agendaFiles ?? [];
    const next = existing.filter((f) => f.storageId !== storageId);
    if (next.length === existing.length) {
      throw new Error("File not found on this event");
    }

    await ctx.db.patch(eventId, {
      agendaFiles: next,
      updatedAt: Date.now(),
    });

    try {
      await ctx.storage.delete(storageId);
    } catch {
      // File may already be gone; keep event consistent either way.
    }

    return next.length;
  },
});

/** Public: load event page by share token (no auth). */
export const getPageByToken = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const event = await getPublishedPublicEventPage(ctx, token);
    if (!event) return null;

    const agendaFiles = (event.agendaFiles ?? []) as AgendaFile[];
    const files = await Promise.all(
      agendaFiles.map(async (file) => {
        const url = await ctx.storage.getUrl(file.storageId);
        const displayName =
          file.displayName?.trim() ||
          file.fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() ||
          "Document";
        return {
          storageId: file.storageId,
          displayName,
          /** Kept for download filename only — not shown on the public UI. */
          downloadName: file.fileName,
          contentType: file.contentType ?? null,
          size: file.size ?? null,
          url,
        };
      })
    );

    return {
      name: event.name,
      date: event.date,
      venue: event.venue,
      agendaItems: ((event.agendaItems ?? []) as AgendaItem[]).map(
        ({ id, time, timeTo, title, detail }) => ({
          id,
          time,
          timeTo,
          title,
          detail,
        })
      ),
      files: files.filter((f) => f.url != null),
      customSocialLinks: event.customSocialLinks ?? [],
    };
  },
});

/** Stage staff & Admin only: save a private note under an agenda item. */
export const saveAgendaStageNote = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    agendaItemId: v.string(),
    note: v.string(),
  },
  handler: async (ctx, { eventId, agendaItemId, note }) => {
    const { event } = await requireEventAccess(ctx, eventId, "stage");
    if (event.status === "completed") {
      throw new Error("Completed events cannot edit stage notes");
    }

    const items = event.agendaItems ?? [];
    const index = items.findIndex((item) => item.id === agendaItemId);
    if (index === -1) {
      throw new Error("Agenda item not found");
    }

    const cleanedNote = note.trim() ? note : undefined;
    const nextItems = items.map((item, i) => {
      if (i !== index) return item;
      const { stageNote: _prev, ...rest } = item;
      return cleanedNote ? { ...rest, stageNote: cleanedNote } : rest;
    });

    await ctx.db.patch(eventId, {
      agendaItems: nextItems,
      updatedAt: Date.now(),
    });
    return { saved: true };
  },
});
