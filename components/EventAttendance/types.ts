import { Doc, Id } from "@/convex/_generated/dataModel";

export type AttendanceEvent = Doc<"attendanceEvents">;
export type EventField = Doc<"eventFields">;
export type EventGuest = Doc<"eventGuests">;
export type EventAttendanceRow = Doc<"eventAttendance">;

export type AttendanceEventId = Id<"attendanceEvents">;
export type EventFieldId = Id<"eventFields">;
export type EventGuestId = Id<"eventGuests">;

export type FieldType = EventField["type"];
export type EventStatus = AttendanceEvent["status"];

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  text: "Text",
  email: "Email",
  phone: "Phone",
  number: "Number",
  dropdown: "Dropdown",
  checkbox: "Yes / No",
  date: "Date",
  textarea: "Text area",
};

export const STATUS_LABELS: Record<EventStatus, string> = {
  draft: "Draft",
  published: "Published",
  completed: "Completed",
};

export function statusBadgeClass(status: EventStatus): string {
  switch (status) {
    case "draft":
      return "bg-slate-100/90 text-slate-700 border-slate-200/80";
    case "published":
      return "bg-green-50 text-green-800 border-green-200/80";
    case "completed":
      return "bg-sky-50 text-sky-800 border-sky-200/80";
  }
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
