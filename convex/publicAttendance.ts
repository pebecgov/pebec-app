import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { Id } from "./_generated/dataModel";
import {
  buildGuestSearchText,
  generatePublicToken,
  initialStageStatus,
  isEmailValid,
  isPublicVisible,
  normalizeEmail,
  parseVipValue,
  requireAdmin,
} from "./attendanceLib";

async function getPublishedPublicEvent(ctx: { db: any }, token: string) {
  const trimmed = token.trim();
  if (!trimmed) return null;
  const event = await ctx.db
    .query("attendanceEvents")
    .withIndex("by_publicToken", (q: any) => q.eq("publicToken", trimmed))
    .unique();
  if (!event) return null;
  if (!event.publicAttendanceEnabled) return null;
  if (event.status !== "published") return null;
  return event;
}

/** Admin: enable/disable public form and ensure a token exists. */
export const setPublicAttendance = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    enabled: v.boolean(),
  },
  handler: async (ctx, { eventId, enabled }) => {
    await requireAdmin(ctx);
    const event = await ctx.db.get(eventId);
    if (!event) throw new Error("Event not found");
    if (event.status === "completed") {
      throw new Error("Completed events cannot change public attendance settings");
    }

    const patch: Record<string, unknown> = {
      publicAttendanceEnabled: enabled,
      updatedAt: Date.now(),
    };
    if (enabled && !event.publicToken) {
      patch.publicToken = generatePublicToken();
    }
    await ctx.db.patch(eventId, patch);
    const updated = await ctx.db.get(eventId);
    return {
      enabled: updated!.publicAttendanceEnabled ?? false,
      publicToken: updated!.publicToken ?? null,
    };
  },
});

export const regeneratePublicToken = mutation({
  args: { eventId: v.id("attendanceEvents") },
  handler: async (ctx, { eventId }) => {
    await requireAdmin(ctx);
    const event = await ctx.db.get(eventId);
    if (!event) throw new Error("Event not found");
    if (event.status === "completed") {
      throw new Error("Completed events cannot regenerate public links");
    }
    const publicToken = generatePublicToken();
    await ctx.db.patch(eventId, {
      publicToken,
      updatedAt: Date.now(),
    });
    return { publicToken };
  },
});

/** Public: load form config by share token (no auth). */
export const getFormByToken = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const event = await getPublishedPublicEvent(ctx, token);
    if (!event) return null;

    const fields = await ctx.db
      .query("eventFields")
      .withIndex("by_event", (q) => q.eq("eventId", event._id))
      .collect();

    const publicFields = fields
      .filter((f) => {
        if (!f.enabled || !isPublicVisible(f.visibility)) return false;
        // VIP only appears when the event has VIP enabled
        if (f.key === "vip" && !event.vipEnabled) return false;
        return true;
      })
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((f) => ({
        key: f.key,
        label: f.label,
        type: f.type,
        required: f.required,
        placeholder: f.placeholder,
        defaultValue: f.defaultValue,
        options: f.options,
        displayOrder: f.displayOrder,
      }));

    return {
      eventId: event._id,
      name: event.name,
      date: event.date,
      venue: event.venue,
      vipEnabled: event.vipEnabled,
      fields: publicFields,
      hasOrganizationDirectory: (event.knownOrganizations ?? []).length > 0,
    };
  },
});

export const listOrganizationsByToken = query({
  args: {
    token: v.string(),
    query: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, { token, query: searchQuery, limit }) => {
    const event = await getPublishedPublicEvent(ctx, token);
    if (!event) return [];

    const set = new Set<string>();
    for (const org of event.knownOrganizations ?? []) {
      const trimmed = org.trim();
      if (trimmed) set.add(trimmed);
    }

    let orgs = Array.from(set).sort((a, b) => a.localeCompare(b));
    const q = searchQuery?.trim().toLowerCase();
    if (q) orgs = orgs.filter((org) => org.toLowerCase().includes(q));
    return orgs.slice(0, limit ?? 10);
  },
});

/** Public: self-submit attendance (creates guest + check-in). */
export const submitByToken = mutation({
  args: {
    token: v.string(),
    name: v.string(),
    organization: v.optional(v.string()),
    email: v.optional(v.string()),
    vip: v.optional(v.boolean()),
    customValues: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const event = await getPublishedPublicEvent(ctx, args.token);
    if (!event) {
      throw new Error("This attendance link is invalid or no longer accepting submissions");
    }

    const fields = await ctx.db
      .query("eventFields")
      .withIndex("by_event", (q) => q.eq("eventId", event._id))
      .collect();
    const publicFields = fields.filter((f) => {
      if (!f.enabled || !isPublicVisible(f.visibility)) return false;
      if (f.key === "vip" && !event.vipEnabled) return false;
      return true;
    });
    const vipFieldPublic = publicFields.some((f) => f.key === "vip");

    const name = args.name.trim();
    if (!name) throw new Error("Name is required");

    const organization = args.organization?.trim() || undefined;
    const email = normalizeEmail(args.email);
    const vip =
      event.vipEnabled && vipFieldPublic
        ? parseVipValue(args.vip)
        : false;
    const customValues = (args.customValues ?? {}) as Record<
      string,
      string | number | boolean
    >;

    for (const field of publicFields) {
      let value: unknown;
      if (field.key === "name") value = name;
      else if (field.key === "organization") value = organization;
      else if (field.key === "email") value = email;
      else if (field.key === "vip") value = vip;
      else value = customValues[field.key];

      const empty =
        value === undefined ||
        value === null ||
        value === "" ||
        (typeof value === "string" && value.trim() === "");

      if (field.required && empty && field.key !== "vip") {
        throw new Error(`${field.label} is required`);
      }
      if (
        !empty &&
        field.type === "email" &&
        typeof value === "string" &&
        !isEmailValid(value)
      ) {
        throw new Error(`${field.label} is not a valid email`);
      }
    }

    // Prefer matching existing guest by email, else name+organization
    let guestId: Id<"eventGuests"> | null = null;
    if (email) {
      const byEmail = await ctx.db
        .query("eventGuests")
        .withIndex("by_event_email", (q) =>
          q.eq("eventId", event._id).eq("email", email)
        )
        .collect();
      guestId = byEmail[0]?._id ?? null;
    }
    if (!guestId) {
      const byName = await ctx.db
        .query("eventGuests")
        .withIndex("by_event_name", (q) =>
          q.eq("eventId", event._id).eq("name", name)
        )
        .collect();
      const match = byName.find(
        (g) =>
          (g.organization ?? "").trim().toLowerCase() ===
          (organization ?? "").trim().toLowerCase()
      );
      guestId = match?._id ?? null;
    }

    const now = Date.now();
    let resolvedVip = vip;
    if (guestId) {
      const existing = await ctx.db.get(guestId);
      if (!existing) throw new Error("Guest record missing");
      const mergedCustom = {
        ...(existing.customValues as object),
        ...customValues,
      } as Record<string, string | number | boolean>;
      const nextEmail = email ?? existing.email;
      resolvedVip = vipFieldPublic ? vip : !!existing.vip;
      await ctx.db.patch(guestId, {
        name,
        organization,
        email: nextEmail,
        vip: resolvedVip,
        customValues: mergedCustom,
        searchText: buildGuestSearchText({
          name,
          organization,
          email: nextEmail,
          customValues: mergedCustom,
        }),
        updatedAt: now,
      });
    } else {
      guestId = await ctx.db.insert("eventGuests", {
        eventId: event._id,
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
        source: "public",
        createdAt: now,
        updatedAt: now,
      });
    }

    const existingAttendance = await ctx.db
      .query("eventAttendance")
      .withIndex("by_guest", (q) => q.eq("guestId", guestId))
      .unique();

    if (existingAttendance) {
      return {
        alreadyCheckedIn: true,
        guestId,
        attendanceId: existingAttendance._id,
        eventName: event.name,
      };
    }

    const attendanceId = await ctx.db.insert("eventAttendance", {
      eventId: event._id,
      guestId,
      checkedInAt: now,
      stageStatus: initialStageStatus(event.vipEnabled, resolvedVip),
      notes: "Self-submitted via public attendance link",
    });

    return {
      alreadyCheckedIn: false,
      guestId,
      attendanceId,
      eventName: event.name,
    };
  },
});
