import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  getEventOrThrow,
  isAssignedCheckIn,
  isAssignedStage,
  requireAdmin,
  requireAdminOrStaff,
  requireEventAccess,
  seedStandardFields,
} from "./attendanceLib";

async function enrichEvent(ctx: { db: any }, event: any) {
  const guests = await ctx.db
    .query("eventGuests")
    .withIndex("by_event", (q: any) => q.eq("eventId", event._id))
    .collect();
  const attendance = await ctx.db
    .query("eventAttendance")
    .withIndex("by_event", (q: any) => q.eq("eventId", event._id))
    .collect();
  const fields = await ctx.db
    .query("eventFields")
    .withIndex("by_event", (q: any) => q.eq("eventId", event._id))
    .collect();
  return {
    ...event,
    guestCount: guests.length,
    checkedInCount: attendance.length,
    fieldCount: fields.filter((f: any) => f.enabled).length,
    customFieldCount: fields.filter(
      (f: any) => f.category === "custom" && f.enabled
    ).length,
    standardFieldCount: fields.filter(
      (f: any) => f.category === "standard" && f.enabled
    ).length,
  };
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const events = await ctx.db.query("attendanceEvents").collect();
    const enriched = await Promise.all(
      events.map((event) => enrichEvent(ctx, event))
    );
    return enriched.sort((a, b) => b.date - a.date);
  },
});

/** Staff: events where they are assigned to check-in and/or stage. */
export const listAssignedToMe = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireAdminOrStaff(ctx);
    if (user.role === "admin") {
      const events = await ctx.db.query("attendanceEvents").collect();
      const enriched = await Promise.all(
        events.map(async (event) => ({
          ...(await enrichEvent(ctx, event)),
          myRoles: {
            checkIn: true,
            stage: true,
          },
        }))
      );
      return enriched.sort((a, b) => b.date - a.date);
    }

    const events = await ctx.db.query("attendanceEvents").collect();
    const mine = events.filter(
      (event) =>
        isAssignedCheckIn(event, user._id) || isAssignedStage(event, user._id)
    );
    const enriched = await Promise.all(
      mine.map(async (event) => ({
        ...(await enrichEvent(ctx, event)),
        myRoles: {
          checkIn: isAssignedCheckIn(event, user._id),
          stage: isAssignedStage(event, user._id),
        },
      }))
    );
    return enriched.sort((a, b) => b.date - a.date);
  },
});

export const listStaffOptions = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db
      .query("users")
      .withIndex("byRole", (q) => q.eq("role", "staff"))
      .collect();
    return users
      .map((u) => ({
        _id: u._id,
        name:
          [u.firstName, u.lastName].filter(Boolean).join(" ").trim() ||
          u.email,
        email: u.email,
        staffStream: u.staffStream ?? null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const get = query({
  args: { eventId: v.id("attendanceEvents") },
  handler: async (ctx, { eventId }) => {
    const { user, event } = await requireEventAccess(ctx, eventId, "any");
    const enriched = await enrichEvent(ctx, event);
    return {
      ...enriched,
      myRoles: {
        checkIn:
          user.role === "admin" || isAssignedCheckIn(event, user._id),
        stage: user.role === "admin" || isAssignedStage(event, user._id),
        manage: user.role === "admin",
      },
    };
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    date: v.number(),
    venue: v.string(),
    vipEnabled: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const user = await requireAdmin(ctx);
    const name = args.name.trim();
    if (!name) throw new Error("Event name is required");
    if (!args.venue.trim()) throw new Error("Venue is required");

    const vipEnabled = args.vipEnabled ?? true;
    const now = Date.now();
    const eventId = await ctx.db.insert("attendanceEvents", {
      name,
      date: args.date,
      venue: args.venue.trim(),
      status: "draft",
      vipEnabled,
      showExpectedGuests: true,
      knownOrganizations: [],
      createdBy: user._id,
      createdAt: now,
      updatedAt: now,
    });
    await seedStandardFields(ctx, eventId, vipEnabled);
    return eventId;
  },
});

export const update = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    name: v.optional(v.string()),
    date: v.optional(v.number()),
    venue: v.optional(v.string()),
    vipEnabled: v.optional(v.boolean()),
    showExpectedGuests: v.optional(v.boolean()),
    checkInStaffIds: v.optional(v.array(v.id("users"))),
    stageStaffIds: v.optional(v.array(v.id("users"))),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const event = await getEventOrThrow(ctx, args.eventId);
    if (event.status === "completed") {
      throw new Error("Completed events cannot be edited");
    }

    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (args.name !== undefined) {
      const name = args.name.trim();
      if (!name) throw new Error("Event name is required");
      patch.name = name;
    }
    if (args.date !== undefined) patch.date = args.date;
    if (args.venue !== undefined) {
      const venue = args.venue.trim();
      if (!venue) throw new Error("Venue is required");
      patch.venue = venue;
    }
    if (args.showExpectedGuests !== undefined) {
      patch.showExpectedGuests = args.showExpectedGuests;
    }
    if (args.checkInStaffIds !== undefined) {
      patch.checkInStaffIds = args.checkInStaffIds;
    }
    if (args.stageStaffIds !== undefined) {
      patch.stageStaffIds = args.stageStaffIds;
    }
    if (args.vipEnabled !== undefined) {
      patch.vipEnabled = args.vipEnabled;
      const vipField = await ctx.db
        .query("eventFields")
        .withIndex("by_event_key", (q) =>
          q.eq("eventId", args.eventId).eq("key", "vip")
        )
        .unique();
      if (vipField) {
        await ctx.db.patch(vipField._id, {
          enabled: args.vipEnabled,
          updatedAt: Date.now(),
        });
      }
    }

    await ctx.db.patch(args.eventId, patch);
    return args.eventId;
  },
});

export const setStatus = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    status: v.union(
      v.literal("draft"),
      v.literal("published"),
      v.literal("completed")
    ),
  },
  handler: async (ctx, { eventId, status }) => {
    await requireAdmin(ctx);
    const event = await getEventOrThrow(ctx, eventId);

    if (event.status === "completed" && status !== "completed") {
      throw new Error("Completed events cannot be reopened from this screen");
    }
    if (status === "published") {
      const fields = await ctx.db
        .query("eventFields")
        .withIndex("by_event", (q) => q.eq("eventId", eventId))
        .collect();
      const nameField = fields.find((f) => f.key === "name" && f.enabled);
      if (!nameField) throw new Error("Name field is required before publishing");
    }

    await ctx.db.patch(eventId, { status, updatedAt: Date.now() });
    return eventId;
  },
});

export const remove = mutation({
  args: { eventId: v.id("attendanceEvents") },
  handler: async (ctx, { eventId }) => {
    await requireAdmin(ctx);
    const event = await getEventOrThrow(ctx, eventId);
    if (event.status === "published") {
      throw new Error("Unpublish or complete the event before deleting, or set it back to draft");
    }

    const fields = await ctx.db
      .query("eventFields")
      .withIndex("by_event", (q) => q.eq("eventId", eventId))
      .collect();
    for (const field of fields) await ctx.db.delete(field._id);

    const guests = await ctx.db
      .query("eventGuests")
      .withIndex("by_event", (q) => q.eq("eventId", eventId))
      .collect();
    for (const guest of guests) await ctx.db.delete(guest._id);

    const attendance = await ctx.db
      .query("eventAttendance")
      .withIndex("by_event", (q) => q.eq("eventId", eventId))
      .collect();
    for (const row of attendance) await ctx.db.delete(row._id);

    const mappings = await ctx.db
      .query("eventCsvMappings")
      .withIndex("by_event", (q) => q.eq("eventId", eventId))
      .collect();
    for (const mapping of mappings) await ctx.db.delete(mapping._id);

    for (const file of event.agendaFiles ?? []) {
      try {
        await ctx.storage.delete(file.storageId);
      } catch {
        // Ignore missing storage objects on delete.
      }
    }

    await ctx.db.delete(eventId);
  },
});
