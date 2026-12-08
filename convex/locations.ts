import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getCurrentUserOrThrow } from "./users";
import { logAuditEvent } from "./utils/auditLog";

// Pilot seed (manual — do not auto-seed): create "Kano International Airport"
// with state "Kano" and type "airport" before assigning Field Monitors.

const locationTypeValidator = v.union(v.literal("airport"), v.literal("other"));

export const listLocations = query({
  args: {
    activeOnly: v.optional(v.boolean()),
  },
  handler: async (ctx, { activeOnly }) => {
    await getCurrentUserOrThrow(ctx);
    const locations = await ctx.db.query("locations").collect();
    if (activeOnly) {
      return locations.filter((location) => location.active);
    }
    return locations;
  },
});

export const createLocation = mutation({
  args: {
    name: v.string(),
    state: v.string(),
    type: locationTypeValidator,
    active: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const admin = await getCurrentUserOrThrow(ctx);
    if (admin.role !== "admin") {
      throw new Error("Unauthorized: Only admins can create locations");
    }

    const name = args.name.trim();
    const state = args.state.trim();
    if (!name || !state) {
      throw new Error("Name and state are required");
    }

    const locationId = await ctx.db.insert("locations", {
      name,
      state,
      type: args.type,
      active: args.active ?? true,
      createdAt: Date.now(),
    });

    await logAuditEvent(ctx, {
      action: "location.created",
      category: "location",
      summary: `Created location "${name}" (${args.type}) in ${state}`,
      actor: admin,
      target: {
        type: "location",
        id: locationId,
        label: name,
      },
      metadata: {
        name,
        state,
        type: args.type,
        active: args.active ?? true,
      },
    });

    return locationId;
  },
});

export const updateLocation = mutation({
  args: {
    locationId: v.id("locations"),
    name: v.optional(v.string()),
    state: v.optional(v.string()),
    type: v.optional(locationTypeValidator),
  },
  handler: async (ctx, args) => {
    const admin = await getCurrentUserOrThrow(ctx);
    if (admin.role !== "admin") {
      throw new Error("Unauthorized: Only admins can update locations");
    }

    const location = await ctx.db.get(args.locationId);
    if (!location) {
      throw new Error("Location not found");
    }

    const patch: {
      name?: string;
      state?: string;
      type?: "airport" | "other";
    } = {};
    if (args.name !== undefined) {
      const name = args.name.trim();
      if (!name) throw new Error("Name cannot be empty");
      patch.name = name;
    }
    if (args.state !== undefined) {
      const state = args.state.trim();
      if (!state) throw new Error("State cannot be empty");
      patch.state = state;
    }
    if (args.type !== undefined) {
      patch.type = args.type;
    }

    if (Object.keys(patch).length === 0) {
      return args.locationId;
    }

    await ctx.db.patch(args.locationId, patch);

    await logAuditEvent(ctx, {
      action: "location.updated",
      category: "location",
      summary: `Updated location "${patch.name ?? location.name}"`,
      actor: admin,
      target: {
        type: "location",
        id: args.locationId,
        label: patch.name ?? location.name,
      },
      metadata: {
        before: {
          name: location.name,
          state: location.state,
          type: location.type,
        },
        after: {
          name: patch.name ?? location.name,
          state: patch.state ?? location.state,
          type: patch.type ?? location.type,
        },
      },
    });

    return args.locationId;
  },
});

export const setLocationActive = mutation({
  args: {
    locationId: v.id("locations"),
    active: v.boolean(),
  },
  handler: async (ctx, { locationId, active }) => {
    const admin = await getCurrentUserOrThrow(ctx);
    if (admin.role !== "admin") {
      throw new Error("Unauthorized: Only admins can change location status");
    }

    const location = await ctx.db.get(locationId);
    if (!location) {
      throw new Error("Location not found");
    }

    await ctx.db.patch(locationId, { active });

    await logAuditEvent(ctx, {
      action: "location.set_active",
      category: "location",
      summary: `${active ? "Activated" : "Deactivated"} location "${location.name}"`,
      actor: admin,
      target: {
        type: "location",
        id: locationId,
        label: location.name,
      },
      metadata: {
        beforeActive: location.active,
        afterActive: active,
      },
    });

    return locationId;
  },
});
