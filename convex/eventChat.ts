import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireEventAccess } from "./attendanceLib";

const screenValidator = v.union(
  v.literal("admin"),
  v.literal("checkIn"),
  v.literal("stage")
);

const DG_EMAILS = new Set(["zahrah.mustaphaaudu@pebec.gov.ng"]);

function formatSenderName(user: {
  firstName?: string;
  lastName?: string;
  email?: string;
  role?: string;
}) {
  const full = `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim();
  if (full) return full;
  if (user.email) return user.email.split("@")[0];
  return user.role === "admin" ? "Admin" : "Event Staff";
}

export const listMessages = query({
  args: {
    eventId: v.id("attendanceEvents"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireEventAccess(ctx, args.eventId, "any");
    const limit = Math.min(Math.max(args.limit ?? 100, 1), 200);

    const recent = await ctx.db
      .query("eventChatMessages")
      .withIndex("by_event_createdAt", (q) => q.eq("eventId", args.eventId))
      .order("desc")
      .take(limit);

    recent.reverse();

    return {
      currentUserId: user._id,
      messages: recent,
    };
  },
});

export const getUnreadSummary = query({
  args: {
    eventId: v.id("attendanceEvents"),
  },
  handler: async (ctx, args) => {
    const { user } = await requireEventAccess(ctx, args.eventId, "any");

    const readDoc = await ctx.db
      .query("eventChatReads")
      .withIndex("by_event_user", (q) =>
        q.eq("eventId", args.eventId).eq("userId", user._id)
      )
      .unique();

    const lastReadAt = readDoc?.lastReadAt ?? 0;

    const unreadDocs = await ctx.db
      .query("eventChatMessages")
      .withIndex("by_event_createdAt", (q) =>
        q.eq("eventId", args.eventId).gt("createdAt", lastReadAt)
      )
      .order("desc")
      .take(50);

    const unreadFromOthers = unreadDocs.filter((m) => m.senderId !== user._id);

    const latestMessage = await ctx.db
      .query("eventChatMessages")
      .withIndex("by_event_createdAt", (q) => q.eq("eventId", args.eventId))
      .order("desc")
      .first();

    return {
      unreadCount: unreadFromOthers.length,
      lastReadAt,
      latestMessage: latestMessage
        ? {
            _id: latestMessage._id,
            senderId: latestMessage.senderId,
            senderName: latestMessage.senderName,
            senderScreen: latestMessage.senderScreen,
            body: latestMessage.body,
            createdAt: latestMessage.createdAt,
            isMine: latestMessage.senderId === user._id,
          }
        : null,
    };
  },
});

export const sendMessage = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    body: v.string(),
    senderScreen: screenValidator,
  },
  handler: async (ctx, args) => {
    const { user } = await requireEventAccess(ctx, args.eventId, "any");
    const body = args.body.trim();
    if (!body) {
      throw new Error("Message cannot be empty");
    }
    if (body.length > 1000) {
      throw new Error("Message is too long (max 1000 characters)");
    }

    const now = Date.now();
    const senderName = formatSenderName(user);
    const isDg = user.email
      ? DG_EMAILS.has(user.email.trim().toLowerCase())
      : false;
    const effectiveScreen = isDg ? "dg" : args.senderScreen;

    const messageId = await ctx.db.insert("eventChatMessages", {
      eventId: args.eventId,
      senderId: user._id,
      senderName,
      senderScreen: effectiveScreen,
      body,
      createdAt: now,
    });

    // Mark sender as caught up so their own message doesn't count as unread.
    const existingRead = await ctx.db
      .query("eventChatReads")
      .withIndex("by_event_user", (q) =>
        q.eq("eventId", args.eventId).eq("userId", user._id)
      )
      .unique();

    if (existingRead) {
      await ctx.db.patch(existingRead._id, { lastReadAt: now });
    } else {
      await ctx.db.insert("eventChatReads", {
        eventId: args.eventId,
        userId: user._id,
        lastReadAt: now,
      });
    }

    return messageId;
  },
});

export const markRead = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
  },
  handler: async (ctx, args) => {
    const { user } = await requireEventAccess(ctx, args.eventId, "any");
    const now = Date.now();

    const existingRead = await ctx.db
      .query("eventChatReads")
      .withIndex("by_event_user", (q) =>
        q.eq("eventId", args.eventId).eq("userId", user._id)
      )
      .unique();

    if (existingRead) {
      await ctx.db.patch(existingRead._id, { lastReadAt: now });
    } else {
      await ctx.db.insert("eventChatReads", {
        eventId: args.eventId,
        userId: user._id,
        lastReadAt: now,
      });
    }
  },
});
