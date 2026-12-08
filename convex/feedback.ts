// 🚨 This project contains licensed components. Unauthorized use outside this project is prohibited and may result in legal action.
import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import {
  filterAdminsForNotifications,
  getCurrentUser,
  getCurrentUserOrThrow,
} from "./users";

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

async function requireAdminOrStaff(ctx: Parameters<typeof getCurrentUserOrThrow>[0]) {
  const user = await getCurrentUserOrThrow(ctx);
  if (user.role !== "admin" && user.role !== "staff") {
    throw new Error("Unauthorized: admin or staff access required");
  }
  return user;
}

export const submitFeedback = mutation({
  args: {
    fullName: v.string(),
    email: v.string(),
    message: v.string(),
    source: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const fullName = args.fullName.trim();
    const email = normalizeEmail(args.email);
    const message = args.message.trim();
    const source = args.source?.trim() || "reportgov";

    if (!fullName || !email || !message) {
      throw new Error("Please fill in all required fields.");
    }
    if (!email.includes("@")) {
      throw new Error("Please enter a valid email address.");
    }

    const currentUser = await getCurrentUser(ctx);

    const feedbackId = await ctx.db.insert("feedback", {
      fullName,
      email,
      message,
      createdAt: Date.now(),
      status: "pending",
      userId: currentUser?._id,
      source,
    });

    const allAdmins = await ctx.db
      .query("users")
      .withIndex("byRole", (q) => q.eq("role", "admin"))
      .collect();
    const admins = filterAdminsForNotifications(allAdmins);

    for (const admin of admins) {
      await ctx.db.insert("notifications", {
        userId: admin._id,
        message: `New feedback from ${fullName}`,
        isRead: false,
        createdAt: Date.now(),
        type: "feedback",
        actionUrl: "/admin/feedback",
      });
    }

    const emailTemplate = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #ddd; border-radius: 8px;">
        <div style="background-color: #007bff; padding: 15px; text-align: center; color: white; font-size: 20px; border-radius: 8px 8px 0 0;">
          <strong>New Feedback Received</strong>
        </div>
        <div style="padding: 20px; color: #333;">
          <p style="font-size: 16px;">You have received a new feedback message.</p>
          <table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
            <tr style="background-color: #f8f8f8;">
              <td style="padding: 8px; border: 1px solid #ddd;"><strong>Full Name:</strong></td>
              <td style="padding: 8px; border: 1px solid #ddd;">${fullName}</td>
            </tr>
            <tr>
              <td style="padding: 8px; border: 1px solid #ddd;"><strong>Email:</strong></td>
              <td style="padding: 8px; border: 1px solid #ddd;">${email}</td>
            </tr>
            <tr style="background-color: #f8f8f8;">
              <td style="padding: 8px; border: 1px solid #ddd;"><strong>Message:</strong></td>
              <td style="padding: 8px; border: 1px solid #ddd;">${message}</td>
            </tr>
          </table>
          <p style="margin-top: 15px;">Review it in the admin dashboard: <a href="https://www.pebec.gov.ng/admin/feedback">/admin/feedback</a></p>
        </div>
        <div style="background-color: #f1f1f1; padding: 10px; text-align: center; font-size: 12px; border-radius: 0 0 8px 8px;">
          <p>© 2024 PEBEC GOV | <a href="https://www.pebec.gov.ng" style="color: #007bff;">Visit Website</a></p>
        </div>
      </div>
    `;

    for (const admin of admins) {
      if (!admin.email) continue;
      await ctx.scheduler.runAfter(0, internal.sendEmail.sendEmailInternal, {
        to: admin.email,
        subject: "New Feedback Received",
        html: emailTemplate,
      });
    }

    return { feedbackId };
  },
});

export const listFeedback = query({
  args: {
    refreshKey: v.optional(v.number()),
  },
  handler: async (ctx) => {
    await requireAdminOrStaff(ctx);
    return await ctx.db
      .query("feedback")
      .withIndex("byCreatedAt")
      .order("desc")
      .collect();
  },
});

export const getFeedbackById = query({
  args: {
    feedbackId: v.id("feedback"),
  },
  handler: async (ctx, { feedbackId }) => {
    await requireAdminOrStaff(ctx);
    return await ctx.db.get(feedbackId);
  },
});

export const markAsViewed = mutation({
  args: {
    feedbackId: v.id("feedback"),
  },
  handler: async (ctx, { feedbackId }) => {
    await requireAdminOrStaff(ctx);
    const feedback = await ctx.db.get(feedbackId);
    if (!feedback) throw new Error("Feedback not found");

    if (
      feedback.status === "pending" ||
      feedback.status === "unread" ||
      !feedback.status
    ) {
      await ctx.db.patch(feedbackId, { status: "viewed" });
    }
    return feedbackId;
  },
});

/** @deprecated Prefer markAsViewed — kept for compatibility */
export const markFeedbackRead = mutation({
  args: {
    feedbackId: v.id("feedback"),
  },
  handler: async (ctx, { feedbackId }) => {
    await requireAdminOrStaff(ctx);
    const feedback = await ctx.db.get(feedbackId);
    if (!feedback) throw new Error("Feedback not found");

    if (
      feedback.status === "pending" ||
      feedback.status === "unread" ||
      !feedback.status
    ) {
      await ctx.db.patch(feedbackId, { status: "viewed" });
    }
    return feedbackId;
  },
});

export const updateFeedbackStatus = mutation({
  args: {
    feedbackId: v.id("feedback"),
    status: v.union(
      v.literal("acknowledged"),
      v.literal("in_progress"),
      v.literal("resolved")
    ),
  },
  handler: async (ctx, { feedbackId, status }) => {
    await requireAdminOrStaff(ctx);
    const feedback = await ctx.db.get(feedbackId);
    if (!feedback) throw new Error("Feedback not found");

    const current = feedback.status || "pending";
    const allowedTransitions: Record<string, string[]> = {
      pending: ["acknowledged"],
      unread: ["acknowledged"],
      viewed: ["acknowledged"],
      read: ["acknowledged"],
      replied: ["acknowledged"],
      acknowledged: ["in_progress"],
      in_progress: ["resolved"],
      resolved: [],
    };

    if (!(allowedTransitions[current] || []).includes(status)) {
      throw new Error("Invalid status transition");
    }

    await ctx.db.patch(feedbackId, { status });
  },
});

export const replyToFeedback = mutation({
  args: {
    feedbackId: v.id("feedback"),
    replyMessage: v.string(),
  },
  handler: async (ctx, { feedbackId, replyMessage }) => {
    await requireAdminOrStaff(ctx);
    const feedback = await ctx.db.get(feedbackId);
    if (!feedback) throw new Error("Feedback not found");

    const reply = replyMessage.trim();
    if (!reply) throw new Error("Please enter a reply message.");

    await ctx.db.patch(feedbackId, {
      status: "replied",
    });

    await ctx.scheduler.runAfter(0, internal.email.sendEmail, {
      to: feedback.email,
      subject: `Re: Your PEBEC Feedback`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #333;">Re: Your Feedback</h2>
          <p>Dear ${feedback.fullName},</p>
          <p>Thank you for sharing your feedback. Here is our response:</p>
          <div style="background-color: #f5f5f5; padding: 15px; border-left: 4px solid #4CAF50; margin: 20px 0;">
            ${reply.replace(/\n/g, "<br/>")}
          </div>
          <hr style="border: none; border-top: 1px solid #ddd; margin: 20px 0;"/>
          <p style="color: #666; font-size: 14px;"><strong>Your Original Feedback:</strong></p>
          <div style="background-color: #f9f9f9; padding: 15px; border-left: 4px solid #ddd; margin: 20px 0;">
            ${feedback.message.replace(/\n/g, "<br/>")}
          </div>
          <p style="color: #666; font-size: 12px; margin-top: 30px;">
            Best regards,<br/>
            Presidential Enabling Business Environment Council (PEBEC)<br/>
            Email: info@pebec.gov.ng<br/>
            Phone: +234 807 507 9164
          </p>
        </div>
      `,
    });

    return { success: true };
  },
});

export const deleteFeedback = mutation({
  args: {
    feedbackId: v.id("feedback"),
  },
  handler: async (ctx, { feedbackId }) => {
    const user = await requireAdminOrStaff(ctx);
    if (user.role !== "admin" && user.staffStream !== "receptionist") {
      throw new Error("Unauthorized: admin access required");
    }
    const feedback = await ctx.db.get(feedbackId);
    if (!feedback) throw new Error("Feedback not found");
    await ctx.db.delete(feedbackId);
    return feedbackId;
  },
});

export const getUnreadFeedbackCount = query({
  args: {},
  handler: async (ctx) => {
    await requireAdminOrStaff(ctx);
    const all = await ctx.db.query("feedback").collect();
    return all.filter(
      (item) => item.status === "pending" || item.status === "unread" || !item.status
    ).length;
  },
});
