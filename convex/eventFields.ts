import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  getEventOrThrow,
  requireAdmin,
  requireEventAccess,
  slugifyFieldKey,
  STANDARD_FIELD_KEYS,
} from "./attendanceLib";

const fieldTypeValidator = v.union(
  v.literal("text"),
  v.literal("email"),
  v.literal("phone"),
  v.literal("number"),
  v.literal("dropdown"),
  v.literal("checkbox"),
  v.literal("date"),
  v.literal("textarea")
);

const visibilityValidator = v.object({
  checkIn: v.boolean(),
  stage: v.boolean(),
  admin: v.boolean(),
  public: v.optional(v.boolean()),
});

const optionValidator = v.object({
  id: v.string(),
  label: v.string(),
});

export const listByEvent = query({
  args: { eventId: v.id("attendanceEvents") },
  handler: async (ctx, { eventId }) => {
    await requireEventAccess(ctx, eventId, "any");
    const fields = await ctx.db
      .query("eventFields")
      .withIndex("by_event", (q) => q.eq("eventId", eventId))
      .collect();
    return fields.sort((a, b) => a.displayOrder - b.displayOrder);
  },
});

export const createCustom = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    label: v.string(),
    type: fieldTypeValidator,
    required: v.optional(v.boolean()),
    defaultValue: v.optional(v.string()),
    placeholder: v.optional(v.string()),
    options: v.optional(v.array(optionValidator)),
    visibility: v.optional(visibilityValidator),
    searchable: v.optional(v.boolean()),
    csvImportable: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const event = await getEventOrThrow(ctx, args.eventId);
    if (event.status === "completed") {
      throw new Error("Cannot add fields to a completed event");
    }

    const label = args.label.trim();
    if (!label) throw new Error("Field label is required");

    let key = slugifyFieldKey(label);
    if ((STANDARD_FIELD_KEYS as readonly string[]).includes(key)) {
      key = `custom_${key}`;
    }

    const existing = await ctx.db
      .query("eventFields")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .collect();

    let uniqueKey = key;
    let i = 2;
    while (existing.some((f) => f.key === uniqueKey)) {
      uniqueKey = `${key}_${i}`;
      i += 1;
    }

    if (args.type === "dropdown" && (!args.options || args.options.length === 0)) {
      throw new Error("Dropdown fields need at least one option");
    }

    const maxOrder = existing.reduce((max, f) => Math.max(max, f.displayOrder), -1);

    return await ctx.db.insert("eventFields", {
      eventId: args.eventId,
      key: uniqueKey,
      label,
      type: args.type,
      category: "custom",
      required: args.required ?? false,
      defaultValue: args.defaultValue,
      placeholder: args.placeholder,
      options: args.options,
      displayOrder: maxOrder + 1,
      visibility: args.visibility ?? {
        checkIn: true,
        stage: true,
        admin: true,
        public: true,
      },
      searchable: args.searchable ?? false,
      csvImportable: args.csvImportable ?? true,
      enabled: true,
      createdAt: Date.now(),
    });
  },
});

export const update = mutation({
  args: {
    fieldId: v.id("eventFields"),
    label: v.optional(v.string()),
    type: v.optional(fieldTypeValidator),
    required: v.optional(v.boolean()),
    defaultValue: v.optional(v.string()),
    placeholder: v.optional(v.string()),
    options: v.optional(v.array(optionValidator)),
    visibility: v.optional(visibilityValidator),
    searchable: v.optional(v.boolean()),
    csvImportable: v.optional(v.boolean()),
    enabled: v.optional(v.boolean()),
    confirmTypeChange: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const field = await ctx.db.get(args.fieldId);
    if (!field) throw new Error("Field not found");
    const event = await getEventOrThrow(ctx, field.eventId);

    if (event.status === "completed") {
      throw new Error("Cannot edit fields on a completed event");
    }

    if (field.key === "name" && args.required === false) {
      throw new Error("Name is always required");
    }
    if (field.key === "name" && args.enabled === false) {
      throw new Error("Name field cannot be disabled");
    }

    if (
      args.type !== undefined &&
      args.type !== field.type &&
      event.status === "published" &&
      !args.confirmTypeChange
    ) {
      throw new Error(
        "Changing field type on a published event requires confirmation (confirmTypeChange)"
      );
    }

    if (args.type === "dropdown" || field.type === "dropdown") {
      const options = args.options ?? field.options;
      if ((args.type ?? field.type) === "dropdown" && (!options || options.length === 0)) {
        throw new Error("Dropdown fields need at least one option");
      }
    }

    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (args.label !== undefined) {
      const label = args.label.trim();
      if (!label) throw new Error("Label is required");
      patch.label = label;
    }
    // Standard field keys stay fixed — never patch key
    if (args.type !== undefined && field.category === "custom") {
      patch.type = args.type;
    } else if (args.type !== undefined && field.category === "standard" && field.key !== "vip") {
      // Allow type only for custom; standard types stay
      if (field.key === "email" || field.key === "organization" || field.key === "name") {
        // keep type locked for standard identity fields
      }
    }
    if (args.required !== undefined && field.key !== "name") {
      patch.required = args.required;
    }
    if (args.defaultValue !== undefined) patch.defaultValue = args.defaultValue;
    if (args.placeholder !== undefined) patch.placeholder = args.placeholder;
    if (args.options !== undefined) patch.options = args.options;
    if (args.visibility !== undefined) patch.visibility = args.visibility;
    if (args.searchable !== undefined) patch.searchable = args.searchable;
    if (args.csvImportable !== undefined) patch.csvImportable = args.csvImportable;
    if (args.enabled !== undefined) {
      if (field.key === "vip") {
        patch.enabled = args.enabled;
        await ctx.db.patch(event._id, {
          vipEnabled: args.enabled,
          updatedAt: Date.now(),
        });
      } else if (field.category === "custom") {
        patch.enabled = args.enabled;
      }
    }

    await ctx.db.patch(args.fieldId, patch);
    return args.fieldId;
  },
});

export const reorder = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    orderedFieldIds: v.array(v.id("eventFields")),
  },
  handler: async (ctx, { eventId, orderedFieldIds }) => {
    await requireAdmin(ctx);
    const event = await getEventOrThrow(ctx, eventId);
    if (event.status === "completed") {
      throw new Error("Cannot reorder fields on a completed event");
    }

    const fields = await ctx.db
      .query("eventFields")
      .withIndex("by_event", (q) => q.eq("eventId", eventId))
      .collect();
    const idSet = new Set(fields.map((f) => f._id));
    for (const id of orderedFieldIds) {
      if (!idSet.has(id)) throw new Error("Invalid field id in reorder list");
    }

    const now = Date.now();
    for (let i = 0; i < orderedFieldIds.length; i++) {
      await ctx.db.patch(orderedFieldIds[i], {
        displayOrder: i,
        updatedAt: now,
      });
    }
  },
});

export const remove = mutation({
  args: {
    fieldId: v.id("eventFields"),
    confirmDataLoss: v.optional(v.boolean()),
  },
  handler: async (ctx, { fieldId, confirmDataLoss }) => {
    await requireAdmin(ctx);
    const field = await ctx.db.get(fieldId);
    if (!field) throw new Error("Field not found");
    const event = await getEventOrThrow(ctx, field.eventId);

    if (event.status === "completed") {
      throw new Error("Cannot remove fields from a completed event");
    }
    if (field.category === "standard") {
      throw new Error("Standard fields cannot be removed");
    }

    const guests = await ctx.db
      .query("eventGuests")
      .withIndex("by_event", (q) => q.eq("eventId", field.eventId))
      .collect();
    const withValue = guests.filter((g) => {
      const values = (g.customValues ?? {}) as Record<string, unknown>;
      return values[field.key] !== undefined && values[field.key] !== "";
    });

    if (withValue.length > 0 && !confirmDataLoss) {
      throw new Error(
        `${withValue.length} guest(s) have data for this field. Pass confirmDataLoss to remove anyway.`
      );
    }

    if (event.status === "published" && !confirmDataLoss) {
      throw new Error(
        "Removing a field from a published event requires confirmation (confirmDataLoss)"
      );
    }

    for (const guest of withValue) {
      const values = { ...((guest.customValues ?? {}) as Record<string, unknown>) };
      delete values[field.key];
      await ctx.db.patch(guest._id, {
        customValues: values,
        updatedAt: Date.now(),
      });
    }

    await ctx.db.delete(fieldId);
  },
});
