import { v } from "convex/values";
import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import {
  buildGuestSearchText,
  initialStageStatus,
  normalizeEmail,
  parseVipValue,
  requireEventAccess,
} from "./attendanceLib";

const stageStatusValidator = v.union(
  v.literal("waiting"),
  v.literal("called"),
  v.literal("seated"),
  v.literal("done")
);

type EnrichedAttendance = Doc<"eventAttendance"> & {
  guest: Doc<"eventGuests">;
  checkedInByName: string;
};

function checkerDisplayName(
  row: Doc<"eventAttendance">,
  user: Doc<"users"> | null
): string {
  if (user) {
    return (
      [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email
    );
  }
  if (row.notes?.includes("public attendance")) {
    return "Public form";
  }
  return "Unknown";
}

/** Load guests + checker users in parallel, then join in memory. */
async function enrichAttendanceRows(
  ctx: QueryCtx | MutationCtx,
  rows: Doc<"eventAttendance">[],
  vipOnly?: boolean
): Promise<EnrichedAttendance[]> {
  const guestIds = [...new Set(rows.map((r) => r.guestId))];
  const checkerIds = [
    ...new Set(
      rows
        .map((r) => r.checkedInBy)
        .filter((id): id is Id<"users"> => id != null)
    ),
  ];

  const [guests, checkers] = await Promise.all([
    Promise.all(guestIds.map((id) => ctx.db.get(id))),
    Promise.all(checkerIds.map((id) => ctx.db.get(id))),
  ]);

  const guestById = new Map(
    guests
      .filter((g): g is Doc<"eventGuests"> => g != null)
      .map((g) => [g._id, g])
  );
  const checkerById = new Map(
    checkers
      .filter((u): u is Doc<"users"> => u != null)
      .map((u) => [u._id, u])
  );

  const enriched: EnrichedAttendance[] = [];
  for (const row of rows) {
    const guest = guestById.get(row.guestId);
    if (!guest) continue;
    if (vipOnly && !guest.vip) continue;
    const checkedInBy = row.checkedInBy
      ? checkerById.get(row.checkedInBy) ?? null
      : null;
    enriched.push({
      ...row,
      guest,
      checkedInByName: checkerDisplayName(row, checkedInBy),
    });
  }
  return enriched;
}

async function loadAttendanceForEvent(
  ctx: QueryCtx | MutationCtx,
  eventId: Id<"attendanceEvents">,
  stageStatus?: "waiting" | "called" | "seated" | "done"
) {
  if (stageStatus) {
    return await ctx.db
      .query("eventAttendance")
      .withIndex("by_event_stage", (q) =>
        q.eq("eventId", eventId).eq("stageStatus", stageStatus)
      )
      .collect();
  }
  return await ctx.db
    .query("eventAttendance")
    .withIndex("by_event_checkedInAt", (q) => q.eq("eventId", eventId))
    .order("desc")
    .collect();
}

function computeStats(
  guests: Doc<"eventGuests">[],
  attendance: Doc<"eventAttendance">[]
) {
  const guestById = new Map(guests.map((g) => [g._id, g]));
  let vipGuests = 0;
  for (const g of guests) {
    if (g.vip) vipGuests += 1;
  }

  let vipCheckedIn = 0;
  let waiting = 0;
  let called = 0;
  let seated = 0;
  let done = 0;
  for (const a of attendance) {
    const guest = guestById.get(a.guestId);
    if (guest?.vip) vipCheckedIn += 1;
    if (a.stageStatus === "waiting") waiting += 1;
    else if (a.stageStatus === "called") called += 1;
    else if (a.stageStatus === "seated") seated += 1;
    else if (a.stageStatus === "done") done += 1;
  }

  return {
    totalGuests: guests.length,
    checkedIn: attendance.length,
    notCheckedIn: guests.length - attendance.length,
    vipGuests,
    vipCheckedIn,
    waiting,
    announced: attendance.length - waiting,
    called,
    seated,
    done,
  };
}

export const listByEvent = query({
  args: {
    eventId: v.id("attendanceEvents"),
    vipOnly: v.optional(v.boolean()),
    stageStatus: v.optional(stageStatusValidator),
  },
  handler: async (ctx, { eventId, vipOnly, stageStatus }) => {
    await requireEventAccess(ctx, eventId, "any");

    const rows = await loadAttendanceForEvent(ctx, eventId, stageStatus);
    const enriched = await enrichAttendanceRows(ctx, rows, vipOnly);
    // by_event_checkedInAt already returns newest-first; stage index does not.
    if (stageStatus) {
      return enriched.sort((a, b) => b.checkedInAt - a.checkedInAt);
    }
    return enriched;
  },
});

export const getStats = query({
  args: { eventId: v.id("attendanceEvents") },
  handler: async (ctx, { eventId }) => {
    await requireEventAccess(ctx, eventId, "any");

    const [guests, attendance] = await Promise.all([
      ctx.db
        .query("eventGuests")
        .withIndex("by_event", (q) => q.eq("eventId", eventId))
        .collect(),
      ctx.db
        .query("eventAttendance")
        .withIndex("by_event", (q) => q.eq("eventId", eventId))
        .collect(),
    ]);

    return computeStats(guests, attendance);
  },
});

/**
 * Single subscription for the check-in desk: event + fields + stats + arrivals.
 * Avoids four parallel full-table queries that re-read the same data on every check-in.
 */
export const getCheckInDesk = query({
  args: {
    eventId: v.id("attendanceEvents"),
    vipOnly: v.optional(v.boolean()),
  },
  handler: async (ctx, { eventId, vipOnly }) => {
    const { event } = await requireEventAccess(ctx, eventId, "any");

    const [fields, guests, attendance] = await Promise.all([
      ctx.db
        .query("eventFields")
        .withIndex("by_event", (q) => q.eq("eventId", eventId))
        .collect(),
      ctx.db
        .query("eventGuests")
        .withIndex("by_event", (q) => q.eq("eventId", eventId))
        .collect(),
      ctx.db
        .query("eventAttendance")
        .withIndex("by_event_checkedInAt", (q) => q.eq("eventId", eventId))
        .order("desc")
        .collect(),
    ]);

    const arrivals = await enrichAttendanceRows(ctx, attendance, vipOnly);
    const stats = computeStats(guests, attendance);

    return {
      event,
      fields: fields.sort((a, b) => a.displayOrder - b.displayOrder),
      stats,
      arrivals,
    };
  },
});

export const checkIn = mutation({
  args: {
    guestId: v.id("eventGuests"),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { guestId, notes }) => {
    const guest = await ctx.db.get(guestId);
    if (!guest) throw new Error("Guest not found");
    const { user, event } = await requireEventAccess(
      ctx,
      guest.eventId,
      "checkIn"
    );
    if (event.status === "draft") {
      throw new Error("Publish the event before checking in guests");
    }
    if (event.status === "completed") {
      throw new Error("Cannot check in guests for a completed event");
    }

    const existing = await ctx.db
      .query("eventAttendance")
      .withIndex("by_guest", (q) => q.eq("guestId", guestId))
      .unique();
    if (existing) {
      throw new Error("Guest is already checked in");
    }

    return await ctx.db.insert("eventAttendance", {
      eventId: guest.eventId,
      guestId,
      checkedInAt: Date.now(),
      checkedInBy: user._id,
      stageStatus: initialStageStatus(event.vipEnabled, !!guest.vip),
      notes,
    });
  },
});

/** Create a walk-up guest and check them in immediately. */
export const createWalkupAndCheckIn = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    name: v.string(),
    organization: v.optional(v.string()),
    email: v.optional(v.string()),
    vip: v.optional(v.boolean()),
    customValues: v.optional(v.any()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user, event } = await requireEventAccess(
      ctx,
      args.eventId,
      "checkIn"
    );
    if (event.status === "draft") {
      throw new Error("Publish the event before checking in guests");
    }
    if (event.status === "completed") {
      throw new Error("Cannot check in guests for a completed event");
    }

    const name = args.name.trim();
    if (!name) throw new Error("Name is required");

    const fields = await ctx.db
      .query("eventFields")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .collect();
    const enabled = fields.filter((f) => f.enabled);
    const orgField = enabled.find((f) => f.key === "organization");
    if (orgField?.required && !args.organization?.trim()) {
      throw new Error("Organization is required");
    }
    const emailField = enabled.find((f) => f.key === "email");
    if (emailField?.required && !args.email?.trim()) {
      throw new Error("Email is required");
    }

    const now = Date.now();
    const organization = args.organization?.trim() || undefined;
    const email = normalizeEmail(args.email);
    const vip = event.vipEnabled ? parseVipValue(args.vip) : false;
    const customValues = args.customValues ?? {};

    const guestId = await ctx.db.insert("eventGuests", {
      eventId: args.eventId,
      name,
      organization,
      email,
      vip,
      customValues,
      searchText: buildGuestSearchText({
        name,
        organization,
        email,
        customValues,
      }),
      source: "walkup",
      createdAt: now,
      updatedAt: now,
    });

    const attendanceId = await ctx.db.insert("eventAttendance", {
      eventId: args.eventId,
      guestId,
      checkedInAt: now,
      checkedInBy: user._id,
      stageStatus: initialStageStatus(event.vipEnabled, vip),
      notes: args.notes,
    });

    return { guestId, attendanceId };
  },
});

export const updateStageStatus = mutation({
  args: {
    attendanceId: v.id("eventAttendance"),
    stageStatus: stageStatusValidator,
  },
  handler: async (ctx, { attendanceId, stageStatus }) => {
    const row = await ctx.db.get(attendanceId);
    if (!row) throw new Error("Attendance record not found");
    const { event } = await requireEventAccess(ctx, row.eventId, "stage");
    if (event.status === "completed") {
      throw new Error("Cannot update stage status on a completed event");
    }
    await ctx.db.patch(attendanceId, { stageStatus });
    return attendanceId;
  },
});

export const announceGuest = mutation({
  args: { attendanceId: v.id("eventAttendance") },
  handler: async (ctx, { attendanceId }) => {
    const row = await ctx.db.get(attendanceId);
    if (!row) throw new Error("Attendance record not found");
    const { event } = await requireEventAccess(ctx, row.eventId, "stage");
    if (event.status === "completed") {
      throw new Error("Cannot announce guests on a completed event");
    }
    if (row.stageStatus !== "waiting") {
      throw new Error("Guest was already announced");
    }
    await ctx.db.patch(attendanceId, { stageStatus: "called" });
    return attendanceId;
  },
});

export const undoCheckIn = mutation({
  args: { attendanceId: v.id("eventAttendance") },
  handler: async (ctx, { attendanceId }) => {
    const row = await ctx.db.get(attendanceId);
    if (!row) throw new Error("Attendance record not found");
    const { event } = await requireEventAccess(ctx, row.eventId, "checkIn");
    if (event.status === "completed") {
      throw new Error("Cannot undo check-in on a completed event");
    }
    await ctx.db.delete(attendanceId);
  },
});
