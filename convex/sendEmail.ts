// 🚨 This project contains licensed components. Unauthorized use outside this project is prohibited and may result in legal action.
//@ts-nocheck

import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
} from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { sendGridErrorMessage, sendGridHtmlEmail } from "./sendgridMail";

/** Guest email verification: codes expire after 15 minutes. */
export const VERIFICATION_CODE_TTL_MS = 15 * 60 * 1000;
/** Max failed verify attempts per stored code before it is invalidated. */
export const VERIFICATION_MAX_ATTEMPTS = 5;

/** Scheduler-safe: not callable from clients. */
export const sendEmailInternal = internalAction({
  args: {
    to: v.string(),
    subject: v.string(),
    html: v.string(),
  },
  handler: async (_, { to, subject, html }) => {
    try {
      const { messageId } = await sendGridHtmlEmail({ to, subject, html });
      console.log("Email accepted by SendGrid:", {
        to,
        subject,
        id: messageId,
      });
      return {
        success: true,
        id: messageId,
      };
    } catch (error) {
      console.error("Email send failed:", error);
      return {
        success: false,
        error: sendGridErrorMessage(error),
      };
    }
  },
});

/** Client-callable wrapper — requires a signed-in Clerk session. */
export const sendEmail = action({
  args: {
    to: v.string(),
    subject: v.string(),
    html: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthorized");
    }
    return await ctx.runAction(internal.sendEmail.sendEmailInternal, args);
  },
});

export const deleteVerificationCode = internalMutation({
  args: {
    email: v.string(),
  },
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    const existing = await ctx.db
      .query("email_verifications")
      .withIndex("byEmail", (q) => q.eq("email", email))
      .collect();
    for (const item of existing) {
      await ctx.db.delete(item._id);
    }
    return true;
  },
});

/** Internal only — clients must never read stored codes. */
export const storeVerificationCode = internalMutation({
  args: {
    email: v.string(),
    code: v.string(),
  },
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    const existing = await ctx.db
      .query("email_verifications")
      .withIndex("byEmail", (q) => q.eq("email", email))
      .collect();
    for (const item of existing) {
      await ctx.db.delete(item._id);
    }
    await ctx.db.insert("email_verifications", {
      email,
      code: args.code,
      createdAt: Date.now(),
      attempts: 0,
    });
  },
});

/** Internal only — used by verifyEmailCode. */
export const getVerificationCode = internalQuery({
  args: {
    email: v.string(),
  },
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    return await ctx.db
      .query("email_verifications")
      .withIndex("byEmail", (q) => q.eq("email", email))
      .order("desc")
      .first();
  },
});

export const recordVerificationAttempt = internalMutation({
  args: {
    email: v.string(),
  },
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    const row = await ctx.db
      .query("email_verifications")
      .withIndex("byEmail", (q) => q.eq("email", email))
      .order("desc")
      .first();
    if (!row) return { attempts: 0, deleted: false };
    const attempts = (row.attempts ?? 0) + 1;
    if (attempts >= VERIFICATION_MAX_ATTEMPTS) {
      await ctx.db.delete(row._id);
      return { attempts, deleted: true };
    }
    await ctx.db.patch(row._id, { attempts });
    return { attempts, deleted: false };
  },
});

export const sendVerificationCode = action({
  args: {
    email: v.string(),
  },
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    if (!email.includes("@")) {
      throw new Error("A valid email is required");
    }
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    await ctx.runMutation(internal.sendEmail.storeVerificationCode, {
      email,
      code,
    });
    const result = await sendGridHtmlEmail({
      to: email,
      subject: "Your Verification Code",
      html: `<p>Your verification code is: <strong>${code}</strong></p><p>This code expires in 15 minutes.</p>`,
    });
    console.log("📨 Verification code email result:", result);
    return true;
  },
});

export const verifyEmailCode = action({
  args: {
    email: v.string(),
    code: v.string(),
  },
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    const submitted = args.code.trim();
    const result = await ctx.runQuery(internal.sendEmail.getVerificationCode, {
      email,
    });
    if (!result) {
      return { verified: false as const, reason: "missing" as const };
    }
    const age = Date.now() - result.createdAt;
    if (age > VERIFICATION_CODE_TTL_MS) {
      await ctx.runMutation(internal.sendEmail.deleteVerificationCode, {
        email,
      });
      return { verified: false as const, reason: "expired" as const };
    }
    if ((result.attempts ?? 0) >= VERIFICATION_MAX_ATTEMPTS) {
      await ctx.runMutation(internal.sendEmail.deleteVerificationCode, {
        email,
      });
      return { verified: false as const, reason: "locked" as const };
    }
    if (result.code !== submitted) {
      const attempt = await ctx.runMutation(
        internal.sendEmail.recordVerificationAttempt,
        { email },
      );
      return {
        verified: false as const,
        reason: attempt.deleted
          ? ("locked" as const)
          : ("mismatch" as const),
      };
    }
    await ctx.runMutation(internal.sendEmail.deleteVerificationCode, {
      email,
    });
    return { verified: true as const };
  },
});
