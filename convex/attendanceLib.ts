import { MutationCtx, QueryCtx } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { getCurrentUserOrThrow } from "./users";

export type AttendanceFieldType =
  | "text"
  | "email"
  | "phone"
  | "number"
  | "dropdown"
  | "checkbox"
  | "date"
  | "textarea";

export type FieldVisibility = {
  checkIn: boolean;
  stage: boolean;
  admin: boolean;
  public?: boolean;
};

export function isPublicVisible(visibility: {
  checkIn: boolean;
  stage: boolean;
  admin: boolean;
  public?: boolean;
}) {
  // Older fields may omit public — fall back to check-in visibility
  return visibility.public ?? visibility.checkIn;
}

export function generatePublicToken() {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  let token = "";
  for (let i = 0; i < 24; i++) {
    token += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return token;
}

export const STANDARD_FIELD_KEYS = ["name", "organization", "email", "vip"] as const;

export async function requireAdminOrStaff(ctx: QueryCtx | MutationCtx) {
  const user = await getCurrentUserOrThrow(ctx as QueryCtx);
  if (user.role !== "admin" && user.role !== "staff") {
    throw new Error("Unauthorized: admin or staff access required");
  }
  return user;
}

export async function requireAdmin(ctx: QueryCtx | MutationCtx) {
  const user = await getCurrentUserOrThrow(ctx as QueryCtx);
  if (user.role !== "admin") {
    throw new Error("Unauthorized: admin access required");
  }
  return user;
}

export function isAssignedCheckIn(
  event: Doc<"attendanceEvents">,
  userId: Id<"users">
) {
  return (event.checkInStaffIds ?? []).some((id) => id === userId);
}

export function isAssignedStage(
  event: Doc<"attendanceEvents">,
  userId: Id<"users">
) {
  return (event.stageStaffIds ?? []).some((id) => id === userId);
}

/** Admin always; staff only if assigned to check-in and/or stage for this event. */
export async function requireEventAccess(
  ctx: QueryCtx | MutationCtx,
  eventId: Id<"attendanceEvents">,
  role: "any" | "checkIn" | "stage" | "manage" = "any"
) {
  const user = await requireAdminOrStaff(ctx);
  const event = await getEventOrThrow(ctx, eventId);

  if (user.role === "admin") {
    return { user, event };
  }

  if (role === "manage") {
    throw new Error("Unauthorized: admin access required");
  }

  const canCheckIn = isAssignedCheckIn(event, user._id);
  const canStage = isAssignedStage(event, user._id);

  if (role === "checkIn" && !canCheckIn) {
    throw new Error("You are not assigned to check-in for this event");
  }
  if (role === "stage" && !canStage) {
    throw new Error("You are not assigned to stage for this event");
  }
  if (role === "any" && !canCheckIn && !canStage) {
    throw new Error("You are not assigned to this event");
  }

  return { user, event, canCheckIn, canStage };
}

export function slugifyFieldKey(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48) || "field";
}

export function defaultVisibility(): FieldVisibility {
  return { checkIn: true, stage: true, admin: true, public: true };
}

export function standardFieldSeeds(vipEnabled: boolean) {
  const now = Date.now();
  return [
    {
      key: "name",
      label: "Name",
      type: "text" as const,
      category: "standard" as const,
      required: true,
      placeholder: "Guest full name",
      displayOrder: 0,
      visibility: defaultVisibility(),
      searchable: true,
      csvImportable: true,
      enabled: true,
      createdAt: now,
    },
    {
      key: "organization",
      label: "Organization",
      type: "text" as const,
      category: "standard" as const,
      required: true,
      placeholder: "Organization / ministry",
      displayOrder: 1,
      visibility: defaultVisibility(),
      searchable: true,
      csvImportable: true,
      enabled: true,
      createdAt: now,
    },
    {
      key: "email",
      label: "Email",
      type: "email" as const,
      category: "standard" as const,
      required: false,
      placeholder: "guest@example.com",
      displayOrder: 2,
      visibility: { checkIn: true, stage: false, admin: true, public: true },
      searchable: true,
      csvImportable: true,
      enabled: true,
      createdAt: now,
    },
    {
      key: "vip",
      label: "VIP",
      type: "checkbox" as const,
      category: "standard" as const,
      required: false,
      defaultValue: "false",
      displayOrder: 3,
      visibility: { checkIn: true, stage: true, admin: true, public: false },
      searchable: false,
      csvImportable: true,
      enabled: vipEnabled,
      createdAt: now,
    },
  ];
}

export async function seedStandardFields(
  ctx: MutationCtx,
  eventId: Id<"attendanceEvents">,
  vipEnabled: boolean
) {
  const seeds = standardFieldSeeds(vipEnabled);
  for (const seed of seeds) {
    await ctx.db.insert("eventFields", {
      eventId,
      ...seed,
    });
  }
}

export async function getEventOrThrow(
  ctx: QueryCtx | MutationCtx,
  eventId: Id<"attendanceEvents">
) {
  const event = await ctx.db.get(eventId);
  if (!event) throw new Error("Attendance event not found");
  return event;
}

export async function assertEventEditable(
  event: Doc<"attendanceEvents">,
  allowPublishedFieldEdits = false
) {
  if (event.status === "completed") {
    throw new Error("This event is completed and cannot be edited");
  }
  if (event.status === "published" && !allowPublishedFieldEdits) {
    // Caller decides which published edits are allowed
  }
}

export function isEmailValid(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function parseVipValue(raw: string | boolean | undefined | null): boolean {
  if (typeof raw === "boolean") return raw;
  if (raw == null) return false;
  const v = String(raw).trim().toLowerCase();
  return ["yes", "y", "true", "1", "vip"].includes(v);
}

/** Stage queue is VIP-only when VIP mode is on; otherwise everyone can be announced. */
export function initialStageStatus(
  vipEnabled: boolean,
  vip: boolean
): "waiting" | "done" {
  if (!vipEnabled) return "waiting";
  return vip ? "waiting" : "done";
}

export function normalizeEmail(email?: string | null): string | undefined {
  if (!email) return undefined;
  const trimmed = email.trim().toLowerCase();
  return trimmed || undefined;
}

/** Denormalized text for Convex searchIndex on eventGuests. */
export function buildGuestSearchText(guest: {
  name: string;
  organization?: string | null;
  email?: string | null;
  customValues?: Record<string, unknown> | null;
}): string {
  const parts: string[] = [guest.name];
  if (guest.organization?.trim()) parts.push(guest.organization.trim());
  if (guest.email?.trim()) parts.push(guest.email.trim());
  const custom = guest.customValues ?? {};
  for (const value of Object.values(custom)) {
    if (value == null || value === "") continue;
    parts.push(String(value));
  }
  return parts.join(" ").replace(/\s+/g, " ").trim().toLowerCase();
}

/** Match guest: email when present, else name + organization. */
export function guestMatchKey(guest: {
  name: string;
  organization?: string;
  email?: string;
}): string {
  const email = normalizeEmail(guest.email);
  if (email) return `email:${email}`;
  return `nameorg:${guest.name.trim().toLowerCase()}|${(guest.organization ?? "").trim().toLowerCase()}`;
}

export const CSV_ALIASES: Record<string, string> = {
  name: "name",
  "full name": "name",
  "guest name": "name",
  "first name": "name",
  organization: "organization",
  organisation: "organization",
  ministry: "organization",
  "heads of mdas": "organization",
  "head of mda": "organization",
  mda: "organization",
  "mda name": "organization",
  agency: "organization",
  org: "organization",
  company: "organization",
  email: "email",
  "email address": "email",
  "e-mail": "email",
  vip: "vip",
  "vip status": "vip",
  "is vip": "vip",
  designation: "designation",
  "job title": "designation",
  title: "designation",
  phone: "phone",
  "phone number": "phone",
  mobile: "phone",
  telephone: "phone",
};

export function suggestFieldKey(
  csvColumn: string,
  fields: Array<{ key: string; label: string }>
): string | null {
  const normalized = csvColumn.trim().toLowerCase();
  const byLabel = fields.find((f) => f.label.trim().toLowerCase() === normalized);
  if (byLabel) return byLabel.key;
  const byKey = fields.find((f) => f.key === normalized);
  if (byKey) return byKey.key;
  const alias = CSV_ALIASES[normalized];
  if (alias && fields.some((f) => f.key === alias)) return alias;
  return null;
}
