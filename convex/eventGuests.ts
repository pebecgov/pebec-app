import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { Id } from "./_generated/dataModel";
import {
  buildGuestSearchText,
  getEventOrThrow,
  guestMatchKey,
  isEmailValid,
  normalizeEmail,
  parseVipValue,
  requireAdmin,
  requireAdminOrStaff,
  requireEventAccess,
  suggestFieldKey,
} from "./attendanceLib";

type GuestInput = {
  name: string;
  organization?: string;
  email?: string;
  vip?: boolean;
  customValues?: Record<string, string | number | boolean>;
};

async function getEnabledFields(ctx: { db: any }, eventId: Id<"attendanceEvents">) {
  const fields = await ctx.db
    .query("eventFields")
    .withIndex("by_event", (q: any) => q.eq("eventId", eventId))
    .collect();
  return (fields as Array<{
    _id: Id<"eventFields">;
    key: string;
    label: string;
    type: string;
    required: boolean;
    category: string;
    enabled: boolean;
    searchable: boolean;
    csvImportable: boolean;
    displayOrder: number;
  }>)
    .filter((f) => f.enabled)
    .sort((a, b) => a.displayOrder - b.displayOrder);
}

function validateGuestAgainstFields(
  guest: GuestInput,
  fields: Array<{
    key: string;
    label: string;
    type: string;
    required: boolean;
    category: string;
  }>
): string[] {
  const errors: string[] = [];
  for (const field of fields) {
    let value: unknown;
    if (field.key === "name") value = guest.name;
    else if (field.key === "organization") value = guest.organization;
    else if (field.key === "email") value = guest.email;
    else if (field.key === "vip") value = guest.vip;
    else value = guest.customValues?.[field.key];

    const empty =
      value === undefined ||
      value === null ||
      value === "" ||
      (typeof value === "string" && value.trim() === "");

    if (field.required && empty && field.key !== "vip") {
      errors.push(`${field.label} is required`);
    }

    if (!empty && field.type === "email" && typeof value === "string" && !isEmailValid(value)) {
      errors.push(`${field.label} is not a valid email`);
    }
    if (!empty && field.type === "number" && Number.isNaN(Number(value))) {
      errors.push(`${field.label} must be a number`);
    }
  }
  // Name is always required for real guest records (check-in / named imports).
  // Organization-only CSV imports use importOrganizations instead.
  if (!guest.name?.trim()) errors.push("Name is required");
  return errors;
}

function splitStandardAndCustom(
  raw: Record<string, string | number | boolean | undefined>,
  fieldKeys: Set<string>
): GuestInput {
  const customValues: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined || value === "") continue;
    if (key === "name" || key === "organization" || key === "email" || key === "vip") continue;
    if (fieldKeys.has(key)) customValues[key] = value as string | number | boolean;
  }
  return {
    name: String(raw.name ?? "").trim(),
    organization: raw.organization != null ? String(raw.organization).trim() : undefined,
    email: normalizeEmail(raw.email != null ? String(raw.email) : undefined),
    vip: parseVipValue(raw.vip as string | boolean | undefined),
    customValues,
  };
}

export const listByEvent = query({
  args: {
    eventId: v.id("attendanceEvents"),
    search: v.optional(v.string()),
    vipOnly: v.optional(v.boolean()),
  },
  handler: async (ctx, { eventId, search, vipOnly }) => {
    await requireEventAccess(ctx, eventId, "any");

    const fields = await getEnabledFields(ctx, eventId);
    const searchableKeys = fields.filter((f) => f.searchable).map((f) => f.key);

    let guests = await ctx.db
      .query("eventGuests")
      .withIndex("by_event", (q) => q.eq("eventId", eventId))
      .collect();

    if (vipOnly) {
      guests = guests.filter((g) => g.vip);
    }

    const q = search?.trim().toLowerCase();
    if (q) {
      guests = guests.filter((guest) => {
        const haystacks: string[] = [];
        if (searchableKeys.includes("name")) haystacks.push(guest.name);
        if (searchableKeys.includes("organization") && guest.organization) {
          haystacks.push(guest.organization);
        }
        if (searchableKeys.includes("email") && guest.email) haystacks.push(guest.email);
        const custom = (guest.customValues ?? {}) as Record<string, unknown>;
        for (const key of searchableKeys) {
          if (key === "name" || key === "organization" || key === "email" || key === "vip") continue;
          const val = custom[key];
          if (val != null) haystacks.push(String(val));
        }
        return haystacks.some((h) => h.toLowerCase().includes(q));
      });
    }

    const attendance = await ctx.db
      .query("eventAttendance")
      .withIndex("by_event", (q) => q.eq("eventId", eventId))
      .collect();
    const byGuest = new Map(attendance.map((a) => [a.guestId, a]));

    return guests
      .map((guest) => ({
        ...guest,
        attendance: byGuest.get(guest._id) ?? null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const searchGuests = query({
  args: {
    eventId: v.id("attendanceEvents"),
    query: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, { eventId, query: searchQuery, limit }) => {
    await requireEventAccess(ctx, eventId, "checkIn");
    const q = searchQuery.trim();
    if (!q) return [];

    const cap = Math.min(Math.max(limit ?? 20, 1), 40);

    // Search index scoped by event — avoids full guest-table scans on typeahead.
    let matches = await ctx.db
      .query("eventGuests")
      .withSearchIndex("search_guests", (sq) =>
        sq.search("searchText", q).eq("eventId", eventId)
      )
      .take(cap);

    // Fallback for events not yet backfilled (missing searchText).
    if (matches.length === 0) {
      const needle = q.toLowerCase();
      const guests = await ctx.db
        .query("eventGuests")
        .withIndex("by_event", (q2) => q2.eq("eventId", eventId))
        .collect();
      const needsBackfill = guests.some((g) => !g.searchText);
      if (needsBackfill) {
        matches = guests
          .filter((guest) => {
            const haystack = buildGuestSearchText({
              name: guest.name,
              organization: guest.organization,
              email: guest.email,
              customValues: (guest.customValues ?? {}) as Record<
                string,
                unknown
              >,
            });
            return haystack.includes(needle);
          })
          .slice(0, cap);
      }
    }

    const withStatus = await Promise.all(
      matches.map(async (g) => {
        const attendance = await ctx.db
          .query("eventAttendance")
          .withIndex("by_guest", (q2) => q2.eq("guestId", g._id))
          .unique();
        return { ...g, isCheckedIn: attendance != null };
      })
    );

    return withStatus;
  },
});

/** One-time (per event) fill of searchText so typeahead can use searchIndex. */
export const backfillGuestSearchText = mutation({
  args: { eventId: v.id("attendanceEvents") },
  handler: async (ctx, { eventId }) => {
    await requireEventAccess(ctx, eventId, "any");
    const event = await getEventOrThrow(ctx, eventId);
    if (event.guestSearchBackfilled) {
      return { updated: 0, skipped: true as const };
    }

    const guests = await ctx.db
      .query("eventGuests")
      .withIndex("by_event", (q) => q.eq("eventId", eventId))
      .collect();

    let updated = 0;
    for (const guest of guests) {
      const searchText = buildGuestSearchText({
        name: guest.name,
        organization: guest.organization,
        email: guest.email,
        customValues: (guest.customValues ?? {}) as Record<string, unknown>,
      });
      if (guest.searchText === searchText) continue;
      await ctx.db.patch(guest._id, { searchText });
      updated += 1;
    }

    await ctx.db.patch(eventId, { guestSearchBackfilled: true });
    return { updated, skipped: false as const };
  },
});

export const create = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    name: v.string(),
    organization: v.optional(v.string()),
    email: v.optional(v.string()),
    vip: v.optional(v.boolean()),
    customValues: v.optional(v.any()),
    source: v.optional(
      v.union(
        v.literal("manual"),
        v.literal("walkup"),
        v.literal("csv"),
        v.literal("public")
      )
    ),
  },
  handler: async (ctx, args) => {
    const { event } = await requireEventAccess(ctx, args.eventId, "any");
    if (event.status === "completed") {
      throw new Error("Cannot add guests to a completed event");
    }

    const fields = await getEnabledFields(ctx, args.eventId);
    const guest: GuestInput = {
      name: args.name.trim(),
      organization: args.organization?.trim() || undefined,
      email: normalizeEmail(args.email),
      vip: event.vipEnabled ? (args.vip ?? false) : false,
      customValues: (args.customValues ?? {}) as Record<string, string | number | boolean>,
    };

    const errors = validateGuestAgainstFields(guest, fields);
    if (errors.length) throw new Error(errors.join("; "));

    const now = Date.now();
    const customValues = guest.customValues ?? {};
    return await ctx.db.insert("eventGuests", {
      eventId: args.eventId,
      name: guest.name,
      organization: guest.organization,
      email: guest.email,
      vip: guest.vip ?? false,
      customValues,
      searchText: buildGuestSearchText({
        name: guest.name,
        organization: guest.organization,
        email: guest.email,
        customValues,
      }),
      source: args.source ?? "manual",
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const update = mutation({
  args: {
    guestId: v.id("eventGuests"),
    name: v.optional(v.string()),
    organization: v.optional(v.string()),
    email: v.optional(v.string()),
    vip: v.optional(v.boolean()),
    customValues: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const guest = await ctx.db.get(args.guestId);
    if (!guest) throw new Error("Guest not found");
    const { event } = await requireEventAccess(ctx, guest.eventId, "any");
    if (event.status === "completed") {
      throw new Error("Cannot edit guests on a completed event");
    }

    const fields = await getEnabledFields(ctx, guest.eventId);
    const next: GuestInput = {
      name: args.name !== undefined ? args.name.trim() : guest.name,
      organization:
        args.organization !== undefined
          ? args.organization.trim() || undefined
          : guest.organization,
      email:
        args.email !== undefined ? normalizeEmail(args.email) : guest.email,
      vip:
        args.vip !== undefined
          ? event.vipEnabled
            ? args.vip
            : false
          : guest.vip,
      customValues:
        args.customValues !== undefined
          ? (args.customValues as Record<string, string | number | boolean>)
          : ((guest.customValues ?? {}) as Record<string, string | number | boolean>),
    };

    const errors = validateGuestAgainstFields(next, fields);
    if (errors.length) throw new Error(errors.join("; "));

    const customValues = next.customValues ?? {};
    await ctx.db.patch(args.guestId, {
      ...next,
      customValues,
      searchText: buildGuestSearchText({
        name: next.name,
        organization: next.organization,
        email: next.email,
        customValues,
      }),
      updatedAt: Date.now(),
    });

    // Keep stage queue in sync when VIP status changes after check-in.
    if (args.vip !== undefined && !!guest.vip !== !!next.vip) {
      const attendance = await ctx.db
        .query("eventAttendance")
        .withIndex("by_guest", (q) => q.eq("guestId", args.guestId))
        .unique();
      if (attendance) {
        if (next.vip && event.vipEnabled && attendance.stageStatus === "done") {
          await ctx.db.patch(attendance._id, { stageStatus: "waiting" });
        } else if (
          !next.vip &&
          event.vipEnabled &&
          attendance.stageStatus === "waiting"
        ) {
          await ctx.db.patch(attendance._id, { stageStatus: "done" });
        }
      }
    }

    return args.guestId;
  },
});

export const remove = mutation({
  args: { guestId: v.id("eventGuests") },
  handler: async (ctx, { guestId }) => {
    await requireAdmin(ctx);
    const guest = await ctx.db.get(guestId);
    if (!guest) throw new Error("Guest not found");
    const event = await getEventOrThrow(ctx, guest.eventId);
    if (event.status === "completed") {
      throw new Error("Cannot remove guests from a completed event");
    }

    const attendance = await ctx.db
      .query("eventAttendance")
      .withIndex("by_guest", (q) => q.eq("guestId", guestId))
      .collect();
    for (const row of attendance) await ctx.db.delete(row._id);
    await ctx.db.delete(guestId);
  },
});

export const suggestMappings = query({
  args: {
    eventId: v.id("attendanceEvents"),
    csvColumns: v.array(v.string()),
  },
  handler: async (ctx, { eventId, csvColumns }) => {
    await requireAdminOrStaff(ctx);
    const fields = (await getEnabledFields(ctx, eventId)).filter(
      (f) => f.csvImportable
    );

    const saved = await ctx.db
      .query("eventCsvMappings")
      .withIndex("by_event", (q) => q.eq("eventId", eventId))
      .first();
    const savedMap = new Map(
      (saved?.mappings ?? []).map((m) => [m.csvColumn.toLowerCase(), m.fieldKey])
    );

    return csvColumns.map((csvColumn) => {
      const fromSaved = savedMap.get(csvColumn.trim().toLowerCase());
      if (fromSaved && fields.some((f) => f.key === fromSaved)) {
        return { csvColumn, fieldKey: fromSaved, source: "saved" as const };
      }
      const suggested = suggestFieldKey(csvColumn, fields);
      return {
        csvColumn,
        fieldKey: suggested,
        source: suggested ? ("suggested" as const) : ("none" as const),
      };
    });
  },
});

export const saveMappings = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    mappings: v.array(
      v.object({
        csvColumn: v.string(),
        fieldKey: v.string(),
      })
    ),
  },
  handler: async (ctx, { eventId, mappings }) => {
    const user = await requireAdmin(ctx);
    await getEventOrThrow(ctx, eventId);
    const existing = await ctx.db
      .query("eventCsvMappings")
      .withIndex("by_event", (q) => q.eq("eventId", eventId))
      .first();
    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, {
        mappings,
        updatedAt: now,
        updatedBy: user._id,
      });
      return existing._id;
    }
    return await ctx.db.insert("eventCsvMappings", {
      eventId,
      mappings,
      updatedAt: now,
      updatedBy: user._id,
    });
  },
});

export const validateImport = query({
  args: {
    eventId: v.id("attendanceEvents"),
    rows: v.array(v.any()),
    mappings: v.array(
      v.object({
        csvColumn: v.string(),
        fieldKey: v.string(),
      })
    ),
  },
  handler: async (ctx, { eventId, rows, mappings }) => {
    await requireAdminOrStaff(ctx);
    await getEventOrThrow(ctx, eventId);
    const fields = (await getEnabledFields(ctx, eventId)).filter(
      (f) => f.csvImportable
    );
    const fieldKeys = new Set<string>(fields.map((f) => f.key));
    const mapByColumn = new Map(
      mappings.filter((m) => m.fieldKey).map((m) => [m.csvColumn, m.fieldKey])
    );

    const existingGuests = await ctx.db
      .query("eventGuests")
      .withIndex("by_event", (q) => q.eq("eventId", eventId))
      .collect();
    const existingKeys = new Set(existingGuests.map(guestMatchKey));

    const seenInFile = new Set<string>();
    let valid = 0;
    let missingRequired = 0;
    let typeErrors = 0;
    let duplicatesInFile = 0;
    let alreadyExists = 0;
    const rejected: Array<{ rowIndex: number; row: any; reasons: string[] }> = [];

    rows.forEach((row, rowIndex) => {
      const raw: Record<string, string | number | boolean | undefined> = {};
      for (const [csvColumn, fieldKey] of mapByColumn.entries()) {
        if (!fieldKeys.has(fieldKey)) continue;
        raw[fieldKey] = row[csvColumn];
      }
      const guest = splitStandardAndCustom(raw, fieldKeys);
      const errors = validateGuestAgainstFields(guest, fields);
      const matchKey = guestMatchKey(guest);

      if (seenInFile.has(matchKey) && guest.name) {
        duplicatesInFile += 1;
        errors.push("Duplicate guest within CSV");
      } else if (guest.name) {
        seenInFile.add(matchKey);
      }

      if (existingKeys.has(matchKey) && guest.name) {
        alreadyExists += 1;
        errors.push("Guest already exists in event");
      }

      const hasTypeError = errors.some(
        (e) => e.includes("valid email") || e.includes("must be a number")
      );
      const hasMissing = errors.some((e) => e.includes("required"));
      if (hasTypeError) typeErrors += 1;
      if (hasMissing) missingRequired += 1;

      // "already exists" is not a hard reject for preview — still counted separately
      const hardErrors = errors.filter((e) => e !== "Guest already exists in event");
      if (hardErrors.length > 0) {
        rejected.push({ rowIndex, row, reasons: hardErrors });
      } else {
        valid += 1;
      }
    });

    return {
      totalRows: rows.length,
      valid,
      missingRequired,
      typeErrors,
      duplicatesInFile,
      alreadyExists,
      rejected,
    };
  },
});

export const importGuests = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    rows: v.array(v.any()),
    mappings: v.array(
      v.object({
        csvColumn: v.string(),
        fieldKey: v.string(),
      })
    ),
    duplicateMode: v.union(v.literal("skip"), v.literal("update")),
  },
  handler: async (ctx, { eventId, rows, mappings, duplicateMode }) => {
    const user = await requireAdmin(ctx);
    const event = await getEventOrThrow(ctx, eventId);
    if (event.status === "completed") {
      throw new Error("Cannot import into a completed event");
    }

    const fields = (await getEnabledFields(ctx, eventId)).filter(
      (f) => f.csvImportable
    );
    const fieldKeys = new Set<string>(fields.map((f) => f.key));
    const mapByColumn = new Map(
      mappings.filter((m) => m.fieldKey).map((m) => [m.csvColumn, m.fieldKey])
    );

    // Persist mappings for next time
    const existingMapping = await ctx.db
      .query("eventCsvMappings")
      .withIndex("by_event", (q) => q.eq("eventId", eventId))
      .first();
    const now = Date.now();
    if (existingMapping) {
      await ctx.db.patch(existingMapping._id, {
        mappings,
        updatedAt: now,
        updatedBy: user._id,
      });
    } else {
      await ctx.db.insert("eventCsvMappings", {
        eventId,
        mappings,
        updatedAt: now,
        updatedBy: user._id,
      });
    }

    const existingGuests = await ctx.db
      .query("eventGuests")
      .withIndex("by_event", (q) => q.eq("eventId", eventId))
      .collect();
    const existingByKey = new Map(
      existingGuests.map((g) => [guestMatchKey(g), g])
    );

    let imported = 0;
    let updated = 0;
    let skipped = 0;
    const rejected: Array<{ rowIndex: number; reasons: string[] }> = [];
    const seenInFile = new Set<string>();

    for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
      const row = rows[rowIndex];
      const raw: Record<string, string | number | boolean | undefined> = {};
      for (const [csvColumn, fieldKey] of mapByColumn.entries()) {
        if (!fieldKeys.has(fieldKey)) continue;
        raw[fieldKey] = row[csvColumn];
      }
      const guest = splitStandardAndCustom(raw, fieldKeys);
      if (!event.vipEnabled) guest.vip = false;

      const errors = validateGuestAgainstFields(guest, fields);
      const matchKey = guestMatchKey(guest);

      if (seenInFile.has(matchKey)) {
        errors.push("Duplicate guest within CSV");
      } else {
        seenInFile.add(matchKey);
      }

      if (errors.length) {
        rejected.push({ rowIndex, reasons: errors });
        continue;
      }

      const existing = existingByKey.get(matchKey);
      if (existing) {
        if (duplicateMode === "skip") {
          skipped += 1;
          continue;
        }
        const customValues = guest.customValues ?? {};
        await ctx.db.patch(existing._id, {
          name: guest.name,
          organization: guest.organization,
          email: guest.email,
          vip: guest.vip ?? false,
          customValues,
          searchText: buildGuestSearchText({
            name: guest.name,
            organization: guest.organization,
            email: guest.email,
            customValues,
          }),
          updatedAt: now,
        });
        updated += 1;
        continue;
      }

      const customValues = guest.customValues ?? {};
      const searchText = buildGuestSearchText({
        name: guest.name,
        organization: guest.organization,
        email: guest.email,
        customValues,
      });
      const id = await ctx.db.insert("eventGuests", {
        eventId,
        name: guest.name,
        organization: guest.organization,
        email: guest.email,
        vip: guest.vip ?? false,
        customValues,
        searchText,
        source: "csv",
        createdAt: now,
        updatedAt: now,
      });
      existingByKey.set(matchKey, {
        _id: id,
        _creationTime: now,
        eventId,
        name: guest.name,
        organization: guest.organization,
        email: guest.email,
        vip: guest.vip ?? false,
        customValues,
        searchText,
        source: "csv",
        createdAt: now,
        updatedAt: now,
      });
      imported += 1;
    }

    await ctx.db.patch(eventId, { guestSearchBackfilled: true });
    return { imported, updated, skipped, rejected };
  },
});

/** Unique organizations for autocomplete: known list + guest organizations. */
export const listOrganizations = query({
  args: {
    eventId: v.id("attendanceEvents"),
    query: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, { eventId, query: searchQuery, limit }) => {
    await requireEventAccess(ctx, eventId, "any");
    const event = await getEventOrThrow(ctx, eventId);
    const guests = await ctx.db
      .query("eventGuests")
      .withIndex("by_event", (q) => q.eq("eventId", eventId))
      .collect();

    const set = new Set<string>();
    for (const org of event.knownOrganizations ?? []) {
      const trimmed = org.trim();
      if (trimmed) set.add(trimmed);
    }
    for (const guest of guests) {
      const trimmed = guest.organization?.trim();
      if (trimmed) set.add(trimmed);
    }

    let orgs = Array.from(set).sort((a, b) => a.localeCompare(b));
    const q = searchQuery?.trim().toLowerCase();
    if (q) {
      orgs = orgs.filter((org) => org.toLowerCase().includes(q));
    }
    return orgs.slice(0, limit ?? 12);
  },
});

/**
 * Import organization names only (no person/guest records).
 * Use when the CSV is a ministry/MDA list without guest names.
 */
export const importOrganizations = mutation({
  args: {
    eventId: v.id("attendanceEvents"),
    rows: v.array(v.any()),
    mappings: v.array(
      v.object({
        csvColumn: v.string(),
        fieldKey: v.string(),
      })
    ),
  },
  handler: async (ctx, { eventId, rows, mappings }) => {
    const user = await requireAdmin(ctx);
    const event = await getEventOrThrow(ctx, eventId);
    if (event.status === "completed") {
      throw new Error("Cannot import into a completed event");
    }

    const orgMapping = mappings.find((m) => m.fieldKey === "organization");
    if (!orgMapping) {
      throw new Error("Map a column to Organization to import an organization list");
    }

    const existingMapping = await ctx.db
      .query("eventCsvMappings")
      .withIndex("by_event", (q) => q.eq("eventId", eventId))
      .first();
    const now = Date.now();
    if (existingMapping) {
      await ctx.db.patch(existingMapping._id, {
        mappings,
        updatedAt: now,
        updatedBy: user._id,
      });
    } else {
      await ctx.db.insert("eventCsvMappings", {
        eventId,
        mappings,
        updatedAt: now,
        updatedBy: user._id,
      });
    }

    const existing = new Set(
      (event.knownOrganizations ?? []).map((o) => o.trim().toLowerCase())
    );
    const next = [...(event.knownOrganizations ?? [])];
    let imported = 0;
    let skipped = 0;
    let empty = 0;

    for (const row of rows) {
      const raw = String(row[orgMapping.csvColumn] ?? "").trim();
      if (!raw) {
        empty += 1;
        continue;
      }
      const key = raw.toLowerCase();
      if (existing.has(key)) {
        skipped += 1;
        continue;
      }
      existing.add(key);
      next.push(raw);
      imported += 1;
    }

    await ctx.db.patch(eventId, {
      knownOrganizations: next,
      // Org-only CSV = directory for autocomplete, not a named guest list
      showExpectedGuests: false,
      updatedAt: now,
    });

    return { imported, skipped, empty, totalOrganizations: next.length };
  },
});
