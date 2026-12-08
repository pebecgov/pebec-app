/**
 * Shared Field Monitor access rules (Convex + UI + middleware mirror).
 *
 * Dedicated `field_monitor` role still works.
 * Staff may act as a monitor when granted `/field_monitor` and a location.
 * Admins manage locations/users only — they do not capture as Field Monitors.
 */

export const FIELD_MONITOR_PERMISSION = "/field_monitor";

export type FieldMonitorAccessUser = {
  role?: string | null;
  locationId?: string | null;
  permissions?: string[] | null;
};

export function hasFieldMonitorPermission(
  permissions: string[] | null | undefined,
): boolean {
  return (permissions ?? []).includes(FIELD_MONITOR_PERMISSION);
}

/** True when this account may use Field Monitor capture/sync APIs. */
export function canActAsFieldMonitor(user: FieldMonitorAccessUser): boolean {
  if (!user.locationId) return false;
  if (user.role === "field_monitor") return true;
  if (user.role === "staff" && hasFieldMonitorPermission(user.permissions)) {
    return true;
  }
  return false;
}

/** Roles that use the dedicated `/field_monitor` shell (staff use `/staff/field-monitor`). */
export const FIELD_MONITOR_ROUTE_ROLES = ["field_monitor"] as const;
