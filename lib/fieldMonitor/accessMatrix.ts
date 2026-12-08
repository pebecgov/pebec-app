/**
 * Pure mirror of middleware.ts role ↔ route gates for Field Monitor isolation.
 * Keep in sync with middleware.ts when routes change.
 */

export type AppRole =
  | "user"
  | "admin"
  | "staff"
  | "mda"
  | "reform_champion"
  | "federal"
  | "saber_agent"
  | "deputies"
  | "magistrates"
  | "state_governor"
  | "president"
  | "vice_president"
  | "world_bank"
  | "ngf"
  | "dmo"
  | "field_monitor";

const ROLE_ONLY_PREFIXES: Array<{ prefix: string; roles: AppRole[] }> = [
  { prefix: "/admin", roles: ["admin", "staff"] },
  { prefix: "/user", roles: ["user"] },
  { prefix: "/feedback", roles: ["user"] },
  { prefix: "/reportgov", roles: ["user"] },
  { prefix: "/mda", roles: ["mda"] },
  { prefix: "/staff", roles: ["staff"] },
  { prefix: "/reform_champion", roles: ["reform_champion"] },
  { prefix: "/federal", roles: ["federal"] },
  { prefix: "/deputies", roles: ["deputies"] },
  { prefix: "/magistrates", roles: ["magistrates"] },
  { prefix: "/state_governor", roles: ["state_governor"] },
  { prefix: "/president", roles: ["president"] },
  { prefix: "/vice_president", roles: ["vice_president"] },
  { prefix: "/saber_agent", roles: ["saber_agent"] },
  { prefix: "/field_monitor", roles: ["field_monitor"] },
];

function pathMatches(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** Returns true when middleware would allow the role onto this path. */
export function canRoleAccessPath(
  role: AppRole | undefined,
  pathname: string,
): boolean {
  if (!role) return false;

  for (const { prefix, roles } of ROLE_ONLY_PREFIXES) {
    if (pathMatches(pathname, prefix) && !roles.includes(role)) {
      return false;
    }
  }

  // world_bank / ngf / dmo are confined to /world_bank and /dmo (middleware).
  if (role === "world_bank" || role === "ngf" || role === "dmo") {
    if (
      !pathMatches(pathname, "/world_bank") &&
      !pathMatches(pathname, "/dmo")
    ) {
      return false;
    }
  }

  // Messaging is not for citizens or Field Monitors.
  if (
    pathMatches(pathname, "/chat") &&
    (role === "user" || role === "field_monitor")
  ) {
    return false;
  }

  return true;
}

export const FIELD_MONITOR_BLOCKED_PATHS = [
  "/admin",
  "/admin/users",
  "/user",
  "/mda",
  "/staff",
  "/deputies",
  "/reform_champion",
  "/saber_agent",
  "/federal",
  "/president",
  "/vice_president",
  "/magistrates",
  "/state_governor",
] as const;

/** Roles that middleware still blocks from the dedicated `/field_monitor` shell. */
export const OTHER_ROLES_BLOCKED_FROM_FIELD_MONITOR: AppRole[] = [
  "user",
  "admin",
  "staff",
  "mda",
  "reform_champion",
  "federal",
  "saber_agent",
  "deputies",
  "magistrates",
  "state_governor",
  "president",
  "vice_president",
  "world_bank",
  "ngf",
  "dmo",
];
