import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import {
  filterAdminsForNotifications,
  getCurrentUserOrNull,
  getCurrentUserOrThrow,
  requireFieldMonitor,
} from "./users";
import { canActAsFieldMonitor } from "../lib/fieldMonitor/access";
import { createTicketRecord } from "./tickets";
import { resolveMdaRecord } from "./lib/resolveMda";
import { withSearchText } from "./lib/userSearch";
import { assertValidUploadedFiles } from "./lib/uploadValidation";
import { logAuditEvent } from "./utils/auditLog";
import { trackingUrlForToken } from "./lib/siteUrl";
import {
  FM_SUBMIT_ANOMALY_REPEAT,
  FM_SUBMIT_ANOMALY_VOLUME,
  FM_SUBMIT_MAX,
  FM_SUBMIT_WINDOW_MS,
  consumeTrackingRateLimit,
  getTrackingRateLimitCount,
} from "./lib/trackingRateLimit";

const entryTypeValidator = v.union(
  v.literal("complaint"),
  v.literal("positive"),
  v.literal("negative"),
);

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return email.includes("@") && email.length > 3;
}

/** Same rule as UserTicketForm: exactly 11 digits. */
function isValidPhone(phone: string): boolean {
  return /^\d{11}$/.test(phone.trim());
}

/** 32 random bytes, URL-safe base64 (unguesable tracking token). */
function generateTrackingToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function splitCitizenName(fullName: string): {
  firstName: string;
  lastName: string;
} {
  const parts = fullName.trim().split(/\s+/);
  return {
    firstName: parts[0] || "Citizen",
    lastName: parts.slice(1).join(" ") || "",
  };
}

async function findOrCreateCitizenByEmail(
  ctx: MutationCtx,
  args: {
    fullName: string;
    email: string;
    phoneNumber: string;
    state: string;
  },
): Promise<Id<"users">> {
  const email = normalizeEmail(args.email);
  const existing = await ctx.db
    .query("users")
    .withIndex("byEmail", (q) => q.eq("email", email))
    .first();
  if (existing) {
    return existing._id;
  }
  const { firstName, lastName } = splitCitizenName(args.fullName);
  return await ctx.db.insert(
    "users",
    withSearchText({
      firstName,
      lastName,
      email,
      phoneNumber: args.phoneNumber,
      state: args.state,
      address: "",
      role: "user",
      imageUrl: "",
      clerkUserId: `guest_fm_${email}`,
    }),
  );
}

async function resolveAssignedMdaName(
  ctx: MutationCtx,
  args: { mdaId?: Id<"mdas">; mdaName?: string },
): Promise<{ name: string; id: Id<"mdas"> }> {
  if (args.mdaId) {
    const mda = await ctx.db.get(args.mdaId);
    if (!mda) throw new Error("MDA not found");
    return { name: mda.name, id: mda._id };
  }
  const name = args.mdaName?.trim() || "";
  if (!name) throw new Error("MDA is required");
  const mda = await resolveMdaRecord(ctx, name);
  if (!mda) throw new Error(`MDA not found: ${name}`);
  return { name: mda.name, id: mda._id };
}

function validateCitizenFields(citizen: {
  name: string;
  email: string;
  phone: string;
}) {
  const name = citizen.name.trim();
  const email = normalizeEmail(citizen.email);
  const phone = citizen.phone.trim();
  if (!name) throw new Error("Citizen name is required");
  if (!email || !isValidEmail(email)) {
    throw new Error("A valid citizen email is required");
  }
  if (phone && !isValidPhone(phone)) {
    throw new Error("Phone number must be exactly 11 digits when provided");
  }
  return { name, email, phone };
}

async function findExistingByClientId(
  ctx: QueryCtx | MutationCtx,
  monitorId: Id<"users">,
  clientId: string,
) {
  const ticket = await ctx.db
    .query("tickets")
    .withIndex("byClientId", (q) => q.eq("clientId", clientId))
    .first();
  if (ticket && ticket.submittedByFieldMonitorId === monitorId) {
    return {
      kind: "complaint" as const,
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber,
      trackingToken: ticket.trackingToken ?? null,
      feedbackId: null,
      duplicated: true,
    };
  }
  const feedback = await ctx.db
    .query("citizen_feedback")
    .withIndex("byClientId", (q) => q.eq("clientId", clientId))
    .first();
  if (feedback && feedback.submittedByFieldMonitorId === monitorId) {
    return {
      kind: feedback.type === "positive" ? ("positive" as const) : ("negative" as const),
      ticketId: null,
      ticketNumber: null,
      trackingToken: null,
      feedbackId: feedback._id,
      duplicated: true,
    };
  }
  return null;
}

function complaintEmailHtml(args: {
  citizenName: string;
  ticketNumber: string;
  trackingUrl: string;
}) {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #ddd; border-radius: 8px;">
      <div style="background-color: #007D53; padding: 15px; text-align: center; color: white; font-size: 20px; border-radius: 8px 8px 0 0;">
        <strong>Your Report Has Been Submitted</strong>
      </div>
      <div style="padding: 20px; color: #333;">
        <p>Dear ${args.citizenName},</p>
        <p>A Field Monitor has submitted a complaint on your behalf to PEBEC ReportGov.</p>
        <p><strong>Ticket Number:</strong> ${args.ticketNumber}</p>
        <p>You can track the status of your complaint using this secure link:</p>
        <p style="margin: 20px 0;">
          <a href="${args.trackingUrl}"
             style="background-color: #007D53; color: white; padding: 12px 20px; text-decoration: none; border-radius: 5px; font-weight: bold;">
            Track Your Complaint
          </a>
        </p>
        <p style="font-size: 12px; color: #666;">Or copy this URL: ${args.trackingUrl}</p>
        <p>Keep this email for your records. Do not share the tracking link with others.</p>
      </div>
    </div>
  `;
}

function positiveFeedbackEmailHtml(citizenName: string) {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #ddd; border-radius: 8px;">
      <div style="background-color: #007D53; padding: 15px; text-align: center; color: white; font-size: 20px; border-radius: 8px 8px 0 0;">
        <strong>Thank You for Your Feedback</strong>
      </div>
      <div style="padding: 20px; color: #333;">
        <p>Dear ${citizenName},</p>
        <p>Thank you for sharing positive feedback with PEBEC. Your experience helps us recognize agencies that serve citizens well.</p>
      </div>
    </div>
  `;
}

function negativeFeedbackEmailHtml(citizenName: string) {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #ddd; border-radius: 8px;">
      <div style="background-color: #0047AB; padding: 15px; text-align: center; color: white; font-size: 20px; border-radius: 8px 8px 0 0;">
        <strong>Your Feedback Has Been Recorded</strong>
      </div>
      <div style="padding: 20px; color: #333;">
        <p>Dear ${citizenName},</p>
        <p>We have recorded the feedback submitted on your behalf by a PEBEC Field Monitor.</p>
        <p>Our team will review it. If it is escalated to a formal complaint, you will receive a separate email with a tracking link.</p>
      </div>
    </div>
  `;
}

async function scheduleCitizenEmail(
  ctx: MutationCtx,
  args: { to: string; subject: string; html: string },
) {
  await ctx.scheduler.runAfter(0, internal.sendEmail.sendEmailInternal, {
    to: args.to,
    subject: args.subject,
    html: args.html,
  });
}

/** Current monitor + assigned location for the capture UI (read-only location). */
export const getMyProfile = query({
  args: {},
  handler: async (ctx) => {
    const monitor = await getCurrentUserOrNull(ctx);
    if (!monitor || !canActAsFieldMonitor(monitor)) {
      return null;
    }
    const location = await ctx.db.get(monitor.locationId!);
    return {
      _id: monitor._id,
      firstName: monitor.firstName,
      lastName: monitor.lastName,
      email: monitor.email,
      locationId: monitor.locationId,
      locationName: location?.name ?? "Unknown location",
      locationState: location?.state ?? "",
      locationType: location?.type ?? null,
      locationActive: location?.active ?? false,
    };
  },
});

async function maybeFlagSubmitAnomalies(
  ctx: MutationCtx,
  args: {
    monitor: Doc<"users">;
    citizen: { name: string; email: string; phone: string };
  },
) {
  const monitorId = args.monitor._id;
  const windowCount = await getTrackingRateLimitCount(
    ctx,
    `fm_submit:${monitorId}`,
    FM_SUBMIT_WINDOW_MS,
  );

  const reasons: string[] = [];
  if (windowCount >= FM_SUBMIT_ANOMALY_VOLUME) {
    reasons.push(
      `High volume: ${windowCount} submissions in the last hour (flag at ${FM_SUBMIT_ANOMALY_VOLUME})`,
    );
  }

  const recentTickets = await ctx.db
    .query("tickets")
    .withIndex("byFieldMonitor", (q) =>
      q.eq("submittedByFieldMonitorId", monitorId),
    )
    .order("desc")
    .take(20);
  const recentFeedback = await ctx.db
    .query("citizen_feedback")
    .withIndex("byMonitor", (q) =>
      q.eq("submittedByFieldMonitorId", monitorId),
    )
    .order("desc")
    .take(20);

  const email = args.citizen.email;
  const phone = args.citizen.phone;
  let sameCitizen = 0;
  for (const t of recentTickets) {
    if (
      normalizeEmail(t.email) === email &&
      t.phoneNumber.trim() === phone
    ) {
      sameCitizen += 1;
    }
  }
  for (const f of recentFeedback) {
    if (
      normalizeEmail(f.citizenEmail) === email &&
      f.citizenPhone.trim() === phone
    ) {
      sameCitizen += 1;
    }
  }
  // Current submission not yet inserted — include it.
  sameCitizen += 1;
  if (sameCitizen >= FM_SUBMIT_ANOMALY_REPEAT) {
    reasons.push(
      `Repeated citizen contact (${email} / ${phone}) seen ${sameCitizen} times recently`,
    );
  }

  if (reasons.length === 0) return;

  await logAuditEvent(ctx, {
    action: "field_monitor.anomaly_flagged",
    category: "field_monitor",
    summary: `Field Monitor anomaly: ${reasons.join("; ")}`,
    actor: args.monitor,
    target: {
      type: "user",
      id: monitorId,
      label: `${args.monitor.firstName || ""} ${args.monitor.lastName || ""}`.trim() ||
        args.monitor.email,
    },
    metadata: {
      reasons,
      windowCount,
      citizenEmail: email,
      citizenPhone: phone,
      locationId: args.monitor.locationId ?? null,
    },
  });
}

/**
 * Field Monitor capture: complaint | positive | negative feedback.
 * Location always comes from the monitor profile. Name + email required; phone optional.
 */
export const submitEntry = mutation({
  args: {
    clientId: v.string(),
    type: entryTypeValidator,
    citizen: v.object({
      name: v.string(),
      email: v.string(),
      phone: v.string(),
    }),
    consentGiven: v.boolean(),
    mdaId: v.optional(v.id("mdas")),
    mdaName: v.optional(v.string()),
    title: v.optional(v.string()),
    description: v.string(),
    incidentDate: v.optional(v.number()),
    attachments: v.optional(v.array(v.id("_storage"))),
  },
  handler: async (ctx, args) => {
    const monitor = await requireFieldMonitor(ctx);
    if (!args.consentGiven) {
      throw new Error("Citizen consent is required");
    }
    const clientId = args.clientId.trim();
    if (!clientId) throw new Error("clientId is required");

    const existing = await findExistingByClientId(ctx, monitor._id, clientId);
    if (existing) return existing;

    // Generous per-monitor cap (after dedupe) to stop runaway offline sync loops.
    await consumeTrackingRateLimit(ctx, {
      key: `fm_submit:${monitor._id}`,
      max: FM_SUBMIT_MAX,
      windowMs: FM_SUBMIT_WINDOW_MS,
    });

    const citizen = validateCitizenFields(args.citizen);
    const description = args.description.trim();
    if (!description) throw new Error("Description is required");

    await assertValidUploadedFiles(ctx, args.attachments);

    const location = await ctx.db.get(monitor.locationId!);
    if (!location) throw new Error("Assigned location not found");

    await maybeFlagSubmitAnomalies(ctx, {
      monitor,
      citizen,
    });

    if (args.type === "complaint") {
      const title = args.title?.trim() || "";
      if (!title) throw new Error("Title is required for complaints");
      const mda = await resolveAssignedMdaName(ctx, {
        mdaId: args.mdaId,
        mdaName: args.mdaName,
      });
      const trackingToken = generateTrackingToken();
      const citizenUserId = await findOrCreateCitizenByEmail(ctx, {
        fullName: citizen.name,
        email: citizen.email,
        phoneNumber: citizen.phone,
        state: location.state,
      });
      const incidentDate = args.incidentDate ?? Date.now();
      const created = await createTicketRecord(ctx, {
        title,
        description,
        assignedMDA: mda.name,
        fullName: citizen.name,
        email: citizen.email,
        phoneNumber: citizen.phone,
        incidentDate,
        location: location.name,
        state: location.state,
        address: "",
        supportingDocuments: args.attachments ?? [],
        source: "field_monitor",
        createdByUserId: citizenUserId,
        submittedByFieldMonitorId: monitor._id,
        locationId: monitor.locationId,
        trackingToken,
        clientId,
      });

      await logAuditEvent(ctx, {
        action: "field_monitor.entry_created",
        category: "field_monitor",
        summary: `Field Monitor created complaint ${created.ticketNumber}`,
        actor: monitor,
        target: {
          type: "ticket",
          id: created.ticketId,
          label: created.ticketNumber,
        },
        metadata: {
          type: "complaint",
          clientId,
          locationId: monitor.locationId,
          mdaId: mda.id,
          trackingToken,
        },
      });

      await scheduleCitizenEmail(ctx, {
        to: citizen.email,
        subject: `Your PEBEC Report ${created.ticketNumber}`,
        html: complaintEmailHtml({
          citizenName: citizen.name,
          ticketNumber: created.ticketNumber,
          trackingUrl: trackingUrlForToken(trackingToken),
        }),
      });

      return {
        kind: "complaint" as const,
        ticketId: created.ticketId as Id<"tickets">,
        ticketNumber: created.ticketNumber as string,
        trackingToken,
        feedbackId: null,
        duplicated: false,
      };
    }

    // positive | negative feedback
    let mdaId: Id<"mdas"> | undefined;
    if (args.mdaId || args.mdaName?.trim()) {
      const mda = await resolveAssignedMdaName(ctx, {
        mdaId: args.mdaId,
        mdaName: args.mdaName,
      });
      mdaId = mda.id;
    }

    const feedbackId = await ctx.db.insert("citizen_feedback", {
      type: args.type,
      citizenName: citizen.name,
      citizenEmail: citizen.email,
      citizenPhone: citizen.phone,
      consentGiven: true,
      mdaId,
      description,
      attachments: args.attachments ?? [],
      locationId: monitor.locationId!,
      submittedByFieldMonitorId: monitor._id,
      clientId,
      status: "new",
      createdAt: Date.now(),
    });

    if (args.type === "negative") {
      const allAdmins = await ctx.db
        .query("users")
        .withIndex("byRole", (q) => q.eq("role", "admin"))
        .collect();
      const admins = filterAdminsForNotifications(allAdmins);
      for (const admin of admins) {
        await ctx.db.insert("notifications", {
          userId: admin._id,
          message: `New negative field feedback from ${citizen.name} at ${location.name}`,
          isRead: false,
          createdAt: Date.now(),
          type: "field_monitor_feedback",
        });
      }
    }

    await logAuditEvent(ctx, {
      action: "field_monitor.entry_created",
      category: "field_monitor",
      summary: `Field Monitor created ${args.type} feedback`,
      actor: monitor,
      target: {
        type: "citizen_feedback",
        id: feedbackId,
        label: citizen.name,
      },
      metadata: {
        type: args.type,
        clientId,
        locationId: monitor.locationId,
        mdaId: mdaId ?? null,
      },
    });

    if (args.type === "positive") {
      await scheduleCitizenEmail(ctx, {
        to: citizen.email,
        subject: "Thank you for your feedback — PEBEC",
        html: positiveFeedbackEmailHtml(citizen.name),
      });
    } else {
      await scheduleCitizenEmail(ctx, {
        to: citizen.email,
        subject: "Your feedback has been recorded — PEBEC",
        html: negativeFeedbackEmailHtml(citizen.name),
      });
    }

    return {
      kind: args.type,
      ticketId: null,
      ticketNumber: null,
      trackingToken: null,
      feedbackId,
      duplicated: false,
    };
  },
});

/**
 * Monitor's own tickets + feedback, newest first.
 * Cursor is the createdAt of the last item from the previous page.
 */
export const getMyEntries = query({
  args: {
    limit: v.optional(v.number()),
    cursor: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const monitor = await requireFieldMonitor(ctx);
    const limit = Math.min(Math.max(args.limit ?? 20, 1), 100);
    const cursor = args.cursor;

    const tickets = await ctx.db
      .query("tickets")
      .withIndex("byFieldMonitor", (q) =>
        q.eq("submittedByFieldMonitorId", monitor._id),
      )
      .order("desc")
      .take(200);

    const feedback = await ctx.db
      .query("citizen_feedback")
      .withIndex("byMonitor", (q) =>
        q.eq("submittedByFieldMonitorId", monitor._id),
      )
      .order("desc")
      .take(200);

    type Entry = {
      kind: "complaint" | "positive" | "negative";
      id: string;
      createdAt: number;
      title: string | null;
      description: string;
      status: string;
      ticketNumber: string | null;
      trackingToken: string | null;
      citizenName: string;
      citizenEmail: string;
      citizenPhone: string;
      mdaId: Id<"mdas"> | null;
      mdaName: string | null;
      locationId: Id<"locations">;
    };

    const mdaIds = new Set<Id<"mdas">>();
    for (const t of tickets) {
      if (t.assignedMDA) mdaIds.add(t.assignedMDA);
    }
    for (const f of feedback) {
      if (f.mdaId) mdaIds.add(f.mdaId);
    }
    const mdaNameById = new Map<Id<"mdas">, string>();
    for (const mdaId of mdaIds) {
      const mda = await ctx.db.get(mdaId);
      if (mda) mdaNameById.set(mdaId, mda.name);
    }

    const merged: Entry[] = [
      ...tickets.map((t) => ({
        kind: "complaint" as const,
        id: t._id,
        createdAt: t.createdAt,
        title: t.title,
        description: t.description,
        status: t.status,
        ticketNumber: t.ticketNumber,
        trackingToken: t.trackingToken ?? null,
        citizenName: t.fullName,
        citizenEmail: t.email,
        citizenPhone: t.phoneNumber,
        mdaId: t.assignedMDA ?? null,
        mdaName: t.assignedMDA
          ? mdaNameById.get(t.assignedMDA) ?? null
          : null,
        locationId: t.locationId ?? monitor.locationId!,
      })),
      ...feedback.map((f) => ({
        kind: f.type,
        id: f._id,
        createdAt: f.createdAt,
        title: null,
        description: f.description,
        status: f.status,
        ticketNumber: null,
        trackingToken: null,
        citizenName: f.citizenName,
        citizenEmail: f.citizenEmail,
        citizenPhone: f.citizenPhone,
        mdaId: f.mdaId ?? null,
        mdaName: f.mdaId ? mdaNameById.get(f.mdaId) ?? null : null,
        locationId: f.locationId,
      })),
    ]
      .filter((e) => (cursor == null ? true : e.createdAt < cursor))
      .sort((a, b) => b.createdAt - a.createdAt);

    const page = merged.slice(0, limit);
    const nextCursor =
      page.length === limit ? page[page.length - 1]!.createdAt : null;

    return {
      items: page,
      nextCursor,
    };
  },
});

export const escalateFeedback = mutation({
  args: {
    feedbackId: v.id("citizen_feedback"),
    title: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await getCurrentUserOrThrow(ctx);
    if (admin.role !== "admin") {
      throw new Error("Unauthorized: Only admins can escalate feedback");
    }

    const feedback = await ctx.db.get(args.feedbackId);
    if (!feedback) throw new Error("Feedback not found");
    if (feedback.type !== "negative") {
      throw new Error("Only negative feedback can be escalated");
    }
    if (feedback.status === "escalated" || feedback.escalatedTicketId) {
      throw new Error("Feedback is already escalated");
    }

    const location = await ctx.db.get(feedback.locationId);
    let mdaName = "";
    if (feedback.mdaId) {
      const mda = await ctx.db.get(feedback.mdaId);
      mdaName = mda?.name ?? "";
    }
    if (!mdaName) {
      throw new Error("Cannot escalate: feedback has no MDA assigned");
    }

    const trackingToken = generateTrackingToken();
    const citizenUserId = await findOrCreateCitizenByEmail(ctx, {
      fullName: feedback.citizenName,
      email: feedback.citizenEmail,
      phoneNumber: feedback.citizenPhone,
      state: location?.state ?? "",
    });

    const title =
      args.title?.trim() ||
      `Escalated feedback: ${feedback.citizenName}`.slice(0, 120);

    const created = await createTicketRecord(ctx, {
      title,
      description: feedback.description,
      assignedMDA: mdaName,
      fullName: feedback.citizenName,
      email: feedback.citizenEmail,
      phoneNumber: feedback.citizenPhone,
      incidentDate: feedback.createdAt,
      location: location?.name ?? "",
      state: location?.state ?? "",
      address: "",
      supportingDocuments: feedback.attachments ?? [],
      source: "field_monitor",
      createdByUserId: citizenUserId,
      submittedByFieldMonitorId: feedback.submittedByFieldMonitorId,
      locationId: feedback.locationId,
      trackingToken,
      clientId: `escalate_${feedback._id}`,
      escalatedFromFeedbackId: feedback._id,
    });

    await ctx.db.patch(feedback._id, {
      status: "escalated",
      escalatedTicketId: created.ticketId,
    });

    await logAuditEvent(ctx, {
      action: "field_monitor.feedback_escalated",
      category: "field_monitor",
      summary: `Escalated feedback to ticket ${created.ticketNumber}`,
      actor: admin,
      target: {
        type: "citizen_feedback",
        id: feedback._id,
        label: feedback.citizenName,
      },
      metadata: {
        ticketId: created.ticketId,
        ticketNumber: created.ticketNumber,
        trackingToken,
      },
    });

    await scheduleCitizenEmail(ctx, {
      to: feedback.citizenEmail,
      subject: `Your PEBEC Report ${created.ticketNumber}`,
      html: complaintEmailHtml({
        citizenName: feedback.citizenName,
        ticketNumber: created.ticketNumber,
        trackingUrl: trackingUrlForToken(trackingToken),
      }),
    });

    return {
      ticketId: created.ticketId as Id<"tickets">,
      ticketNumber: created.ticketNumber as string,
      trackingToken,
    };
  },
});

export const dismissFeedback = mutation({
  args: {
    feedbackId: v.id("citizen_feedback"),
  },
  handler: async (ctx, { feedbackId }) => {
    const admin = await getCurrentUserOrThrow(ctx);
    if (admin.role !== "admin") {
      throw new Error("Unauthorized: Only admins can dismiss feedback");
    }
    const feedback = await ctx.db.get(feedbackId);
    if (!feedback) throw new Error("Feedback not found");
    if (feedback.status === "escalated") {
      throw new Error("Escalated feedback cannot be dismissed");
    }
    await ctx.db.patch(feedbackId, { status: "dismissed" });
    await logAuditEvent(ctx, {
      action: "field_monitor.feedback_dismissed",
      category: "field_monitor",
      summary: `Dismissed ${feedback.type} feedback from ${feedback.citizenName}`,
      actor: admin,
      target: {
        type: "citizen_feedback",
        id: feedbackId,
        label: feedback.citizenName,
      },
    });
    return { success: true };
  },
});

export const listFeedbackForReview = query({
  args: {
    type: v.optional(v.union(v.literal("positive"), v.literal("negative"))),
    status: v.optional(
      v.union(
        v.literal("new"),
        v.literal("escalated"),
        v.literal("dismissed"),
      ),
    ),
    locationId: v.optional(v.id("locations")),
    mdaId: v.optional(v.id("mdas")),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUserOrThrow(ctx);
    if (user.role !== "admin" && user.role !== "staff") {
      throw new Error("Unauthorized: admin or staff access required");
    }

    const limit = Math.min(Math.max(args.limit ?? 100, 1), 500);
    const fetchN = Math.min(limit * 5, 500);
    let rows: Doc<"citizen_feedback">[];

    if (args.status) {
      rows = await ctx.db
        .query("citizen_feedback")
        .withIndex("byStatus", (q) => q.eq("status", args.status!))
        .order("desc")
        .take(fetchN);
    } else if (args.locationId) {
      rows = await ctx.db
        .query("citizen_feedback")
        .withIndex("byLocation", (q) => q.eq("locationId", args.locationId!))
        .order("desc")
        .take(fetchN);
    } else if (args.mdaId) {
      rows = await ctx.db
        .query("citizen_feedback")
        .withIndex("byMda", (q) => q.eq("mdaId", args.mdaId!))
        .order("desc")
        .take(fetchN);
    } else {
      // Default inbox: newest feedback (any status), then filter by type if set.
      rows = await ctx.db
        .query("citizen_feedback")
        .order("desc")
        .take(fetchN);
    }

    return rows
      .filter((row) => {
        if (args.type && row.type !== args.type) return false;
        if (args.status && row.status !== args.status) return false;
        if (args.locationId && row.locationId !== args.locationId) return false;
        if (args.mdaId && row.mdaId !== args.mdaId) return false;
        return true;
      })
      .slice(0, limit);
  },
});
