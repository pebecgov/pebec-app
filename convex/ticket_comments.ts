// 🚨 This project contains licensed components. Unauthorized use outside this project is prohibited and may result in legal action.
import { mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { getCurrentUserOrThrow, filterAdminsForNotifications } from "./users";
import { Id } from "./_generated/dataModel";
import { api, internal } from "./_generated/api";
import { assertCanAccessTicket } from "./lib/ticketAccess";
import { assertValidUploadedFiles } from "./lib/uploadValidation";
import { assertValidCommentContent } from "./lib/commentSanitize";
import { trackingUrlForToken } from "./lib/siteUrl";

export const addTicketComment = mutation({
  args: {
    ticketId: v.id("tickets"),
    content: v.string(),
    fileIds: v.optional(v.array(v.id("_storage"))),
    /** Opt-in: push this update to the citizen on WhatsApp. */
    notifyWhatsApp: v.optional(v.boolean()),
  },
  returns: v.object({
    shouldNotifyWhatsApp: v.boolean(),
  }),
  handler: async (ctx, {
    ticketId,
    content,
    fileIds,
    notifyWhatsApp,
  }) => {
    const ticket = await ctx.db.get(ticketId);
    if (!ticket) throw new Error("Ticket not found");
    const user = await assertCanAccessTicket(ctx, ticket);
    const safeContent = assertValidCommentContent(content);
    await assertValidUploadedFiles(ctx, fileIds);
    const wantsWhatsApp = Boolean(notifyWhatsApp);
    await ctx.db.insert("ticket_comments", {
      ticketId,
      content: safeContent,
      authorId: user._id,
      clerkUserId: user.clerkUserId,
      authorName: user.firstName || "Unknown",
      authorImage: user.imageUrl || undefined,
      createdAt: Date.now(),
      fileIds: fileIds || [],
      notifyWhatsApp: wantsWhatsApp || undefined,
    });
    const timestamp = Date.now();
    await ctx.db.insert("notifications", {
      userId: ticket.createdBy,
      ticketId,
      message: `A new comment has been added to your ticket #${ticket.ticketNumber}.`,
      isRead: false,
      createdAt: timestamp,
      type: "new_comment"
    });
    const admins = await ctx.db.query("users").withIndex("byRole", q => q.eq("role", "admin")).collect();
    for (const admin of admins) {
      await ctx.db.insert("notifications", {
        userId: admin._id,
        ticketId,
        message: `New comment on ticket #${ticket.ticketNumber}.`,
        isRead: false,
        createdAt: timestamp,
        type: "new_comment"
      });
    }
    if (ticket.assignedMDA) {
      const mdaUsers = await ctx.db.query("users").withIndex("byMdaId", q => q.eq("mdaId", ticket.assignedMDA)).collect();
      for (const mdaUser of mdaUsers) {
        await ctx.db.insert("notifications", {
          userId: mdaUser._id,
          ticketId,
          message: `New comment on a ticket assigned to your MDA.`,
          isRead: false,
          createdAt: timestamp,
          type: "new_comment"
        });
      }
      for (const mdaUser of mdaUsers) {
        if (mdaUser.email) {
          await ctx.scheduler.runAfter(0, internal.sendEmail.sendEmailInternal, {
            to: mdaUser.email,
            subject: `New comment on ticket #${ticket.ticketNumber}`,
            html: `<p>A new comment has been added to ticket #${ticket.ticketNumber}.</p><p><strong>Comment:</strong> ${safeContent}</p>`
          });
        }
      }
    }
    const ticketCreator = await ctx.db.get(ticket.createdBy);
    if (ticketCreator?.email) {
      const trackingNote = ticket.trackingToken
        ? `<p>Track and reply without logging in: <a href="${trackingUrlForToken(ticket.trackingToken)}">Open tracking link</a></p>`
        : "";
      await ctx.scheduler.runAfter(0, internal.sendEmail.sendEmailInternal, {
        to: ticketCreator.email,
        subject: `New comment on your ticket #${ticket.ticketNumber}`,
        html: `<p>Dear ${ticketCreator.firstName || "User"},</p><p>A new comment has been added to your ticket <strong>#${ticket.ticketNumber}</strong>.</p><p><strong>Comment:</strong> ${safeContent}</p>${trackingNote}`
      });
    }
    // WhatsApp push only when staff opts in ("needs info" / notify citizen).
    return {
      shouldNotifyWhatsApp: Boolean(
        wantsWhatsApp &&
          ticket.whatsappPhone &&
          user._id !== ticket.createdBy,
      ),
    };
  }
});
export const getTicketComments = query({
  args: {
    ticketId: v.id("tickets")
  },
  handler: async (ctx, {
    ticketId
  }) => {
    const ticket = await ctx.db.get(ticketId);
    if (!ticket) throw new Error("Ticket not found");
    await assertCanAccessTicket(ctx, ticket);
    const comments = await ctx.db.query("ticket_comments").withIndex("byTicket", q => q.eq("ticketId", ticketId)).order("desc").collect();
    return Promise.all(comments.map(async comment => {
      const author = comment.authorId ? await ctx.db.get(comment.authorId) : null;
      return {
        ...comment,
        author,
        authorId: author?._id,
        clerkUserId: comment.clerkUserId || ""
      };
    }));
  }
});
export const deleteTicketComment = mutation({
  args: {
    commentId: v.id("ticket_comments")
  },
  handler: async (ctx, {
    commentId
  }) => {
    const user = await getCurrentUserOrThrow(ctx);
    const comment = await ctx.db.get(commentId);
    if (!comment) {
      throw new Error("Comment not found.");
    }
    const isAuthor = comment.authorId === user._id;
    const isAdmin = user.role === "admin";
    if (!isAuthor && !isAdmin) {
      throw new Error("Unauthorized: Only the comment author or an admin can delete this comment.");
    }
    await ctx.db.delete(commentId);
  }
});
export const editTicketComment = mutation({
  args: {
    commentId: v.id("ticket_comments"),
    content: v.string()
  },
  handler: async (ctx, {
    commentId,
    content
  }) => {
    const user = await getCurrentUserOrThrow(ctx);
    const comment = await ctx.db.get(commentId);
    if (!comment) {
      throw new Error("Comment not found.");
    }
    const isAuthor = comment.authorId === user._id;
    const isAdmin = user.role === "admin";
    if (!isAuthor && !isAdmin) {
      throw new Error("Unauthorized: Only the comment author or an admin can edit this comment.");
    }
    await ctx.db.patch(commentId, {
      content,
      createdAt: Date.now()
    });
    return {
      success: true,
      message: "Comment updated successfully."
    };
  }
});

export async function saveWhatsAppCitizenComment(
  ctx: MutationCtx,
  args: {
    phone: string;
    ticketId: Id<"tickets">;
    content: string;
    fileIds?: Id<"_storage">[];
  },
): Promise<string | null> {
  const ticket = await ctx.db.get(args.ticketId);
  if (!ticket || ticket.whatsappPhone !== args.phone) {
    return null;
  }

  await assertValidUploadedFiles(ctx, args.fileIds);

  const author = await ctx.db.get(ticket.createdBy);
  await ctx.db.insert("ticket_comments", {
    ticketId: args.ticketId,
    content: args.content,
    authorId: ticket.createdBy,
    clerkUserId: author?.clerkUserId,
    authorName: author?.firstName || ticket.fullName || "WhatsApp Citizen",
    authorImage: author?.imageUrl || undefined,
    createdAt: Date.now(),
    fileIds: args.fileIds ?? [],
  });
  await ctx.db.patch(args.ticketId, { updatedAt: Date.now() });

  const timestamp = Date.now();
  const allAdmins = await ctx.db
    .query("users")
    .withIndex("byRole", (q) => q.eq("role", "admin"))
    .collect();
  const admins = filterAdminsForNotifications(allAdmins);
  for (const admin of admins) {
    await ctx.db.insert("notifications", {
      userId: admin._id,
      ticketId: args.ticketId,
      message: `New comment on ticket #${ticket.ticketNumber}.`,
      isRead: false,
      createdAt: timestamp,
      type: "new_comment",
    });
  }

  const assignedMDAId = ticket.assignedMDA;
  if (assignedMDAId) {
    const mdaUsers = filterAdminsForNotifications(
      await ctx.db
        .query("users")
        .withIndex("byMdaId", (q) => q.eq("mdaId", assignedMDAId))
        .collect(),
    );
    for (const mdaUser of mdaUsers) {
      await ctx.db.insert("notifications", {
        userId: mdaUser._id,
        ticketId: args.ticketId,
        message: `New comment on a ticket assigned to your MDA.`,
        isRead: false,
        createdAt: timestamp,
        type: "new_comment",
      });
      await ctx.scheduler.runAfter(0, internal.sendEmail.sendEmailInternal, {
        to: mdaUser.email,
        subject: `New comment on ticket #${ticket.ticketNumber}`,
        html: `<p>A new WhatsApp follow-up was added to ticket #${ticket.ticketNumber}.</p><p><strong>Comment:</strong> ${args.content}</p>`,
      });
    }
  }

  return ticket.ticketNumber;
}
