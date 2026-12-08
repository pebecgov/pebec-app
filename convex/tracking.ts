import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import { filterAdminsForNotifications } from "./users";
import { assertValidUploadedFiles } from "./lib/uploadValidation";
import { assertValidCommentContent } from "./lib/commentSanitize";
import {
  TRACKING_COMMENT_MAX,
  TRACKING_COMMENT_WINDOW_MS,
  TRACKING_GET_MAX,
  TRACKING_GET_WINDOW_MS,
  consumeTrackingRateLimit,
  isTrackingRateLimited,
} from "./lib/trackingRateLimit";

/** URL-safe token: unguessable length; reject short/odd values with null. */
function normalizeToken(token: string): string | null {
  const t = token.trim();
  if (t.length < 32 || t.length > 128) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(t)) return null;
  return t;
}

async function loadCitizenSafeTicket(ctx: QueryCtx, token: string) {
  const ticket = await ctx.db
    .query("tickets")
    .withIndex("byTrackingToken", (q) => q.eq("trackingToken", token))
    .first();
  if (!ticket) return null;

  const mda = ticket.assignedMDA
    ? await ctx.db.get(ticket.assignedMDA)
    : null;

  const comments = await ctx.db
    .query("ticket_comments")
    .withIndex("byTicket", (q) => q.eq("ticketId", ticket._id))
    .order("asc")
    .collect();

  const safeComments = await Promise.all(
    comments.map(async (comment: Doc<"ticket_comments">) => {
      const author = comment.authorId
        ? await ctx.db.get(comment.authorId)
        : null;
      const isStaff =
        !!author &&
        ["admin", "staff", "mda"].includes(author.role || "");
      const fileIds = comment.fileIds ?? [];
      const fileUrls = (
        await Promise.all(fileIds.map((id) => ctx.storage.getUrl(id)))
      ).filter((url): url is string => Boolean(url));

      return {
        content: comment.content,
        createdAt: comment.createdAt,
        authorLabel: isStaff
          ? author?.role === "mda"
            ? "Agency"
            : "PEBEC"
          : "You",
        authorRole: isStaff ? (author!.role as string) : "citizen",
        fileUrls,
      };
    }),
  );

  const status = ticket.status;
  const showResolution =
    status === "resolved" || status === "closed"
      ? ticket.resolutionNote ?? null
      : null;

  return {
    ticketNumber: ticket.ticketNumber,
    title: ticket.title,
    status,
    mdaName: mda?.name || "Unassigned",
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt ?? ticket.createdAt,
    resolutionNote: showResolution,
    comments: safeComments,
  };
}

/**
 * Public ticket view by unguessable tracking token.
 * Returns null for unknown/invalid/rate-limited tokens (no distinction).
 * Never returns Convex ids, emails/phones, or internal notes.
 */
export const getByToken = query({
  args: {
    token: v.string(),
  },
  handler: async (ctx, { token }) => {
    const normalized = normalizeToken(token);
    if (!normalized) return null;

    const limited = await isTrackingRateLimited(ctx, {
      key: `get:${normalized}`,
      max: TRACKING_GET_MAX,
      windowMs: TRACKING_GET_WINDOW_MS,
    });
    if (limited) return null;

    return await loadCitizenSafeTicket(ctx, normalized);
  },
});

/**
 * Call once when opening the public track page so GET attempts are counted.
 * Throws a generic error when over the window or token is invalid (no leak).
 */
export const registerTokenView = mutation({
  args: {
    token: v.string(),
  },
  handler: async (ctx, { token }) => {
    const normalized = normalizeToken(token);
    if (!normalized) {
      throw new Error("Invalid tracking link");
    }
    await consumeTrackingRateLimit(ctx, {
      key: `get:${normalized}`,
      max: TRACKING_GET_MAX,
      windowMs: TRACKING_GET_WINDOW_MS,
    });
    const ticket = await ctx.db
      .query("tickets")
      .withIndex("byTrackingToken", (q) => q.eq("trackingToken", normalized))
      .first();
    if (!ticket) {
      throw new Error("Invalid tracking link");
    }
    return { ok: true as const };
  },
});

/**
 * Public citizen reply via tracking token.
 * Same in-app notifications + MDA emails as signed-in / WhatsApp citizen replies.
 */
export const addCommentByToken = mutation({
  args: {
    token: v.string(),
    content: v.string(),
    fileIds: v.optional(v.array(v.id("_storage"))),
  },
  handler: async (ctx, { token, content, fileIds }) => {
    const normalized = normalizeToken(token);
    if (!normalized) {
      throw new Error("Invalid tracking link");
    }

    await consumeTrackingRateLimit(ctx, {
      key: `comment:${normalized}`,
      max: TRACKING_COMMENT_MAX,
      windowMs: TRACKING_COMMENT_WINDOW_MS,
    });

    const ticket = await ctx.db
      .query("tickets")
      .withIndex("byTrackingToken", (q) => q.eq("trackingToken", normalized))
      .first();
    if (!ticket) {
      throw new Error("Invalid tracking link");
    }

    const safeContent = assertValidCommentContent(content);
    await assertValidUploadedFiles(ctx, fileIds);

    const author = await ctx.db.get(ticket.createdBy);
    await ctx.db.insert("ticket_comments", {
      ticketId: ticket._id,
      content: safeContent,
      authorId: ticket.createdBy,
      clerkUserId: author?.clerkUserId,
      authorName: author?.firstName || ticket.fullName || "Citizen",
      authorImage: author?.imageUrl || undefined,
      createdAt: Date.now(),
      fileIds: fileIds ?? [],
    });
    await ctx.db.patch(ticket._id, { updatedAt: Date.now() });

    const timestamp = Date.now();
    const allAdmins = await ctx.db
      .query("users")
      .withIndex("byRole", (q) => q.eq("role", "admin"))
      .collect();
    const admins = filterAdminsForNotifications(allAdmins);
    for (const admin of admins) {
      await ctx.db.insert("notifications", {
        userId: admin._id,
        ticketId: ticket._id,
        message: `New comment on ticket #${ticket.ticketNumber}.`,
        isRead: false,
        createdAt: timestamp,
        type: "new_comment",
      });
    }

    if (ticket.assignedMDA) {
      const mdaUsers = await ctx.db
        .query("users")
        .withIndex("byMdaId", (q) =>
          q.eq("mdaId", ticket.assignedMDA as Id<"mdas">),
        )
        .collect();
      for (const mdaUser of mdaUsers) {
        await ctx.db.insert("notifications", {
          userId: mdaUser._id,
          ticketId: ticket._id,
          message: `New comment on a ticket assigned to your MDA.`,
          isRead: false,
          createdAt: timestamp,
          type: "new_comment",
        });
        if (mdaUser.email) {
          await ctx.scheduler.runAfter(0, internal.sendEmail.sendEmailInternal, {
            to: mdaUser.email,
            subject: `New comment on ticket #${ticket.ticketNumber}`,
            html: `<p>A citizen follow-up was added to ticket #${ticket.ticketNumber} via the tracking link.</p><p><strong>Comment:</strong> ${safeContent}</p>`,
          });
        }
      }
    }

    return { ok: true as const };
  },
});
