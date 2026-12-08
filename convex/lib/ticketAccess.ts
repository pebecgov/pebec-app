import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { getCurrentUserOrThrow } from "../users";

export const PRIVILEGED_TICKET_ROLES = [
  "admin",
  "staff",
  "president",
  "vice_president",
] as const;

/** Roles that may resolve arbitrary storage ids (materials / reports UIs). */
export const STORAGE_URL_ROLES = [
  "admin",
  "staff",
  "mda",
  "president",
  "vice_president",
  "reform_champion",
  "saber_agent",
  "deputies",
  "magistrates",
  "state_governor",
  "federal",
  "world_bank",
  "ngf",
  "dmo",
] as const;

export function isPrivilegedTicketRole(role: string | undefined | null) {
  return (
    !!role &&
    (PRIVILEGED_TICKET_ROLES as readonly string[]).includes(role)
  );
}

export function canResolveArbitraryStorageUrl(role: string | undefined | null) {
  return (
    !!role && (STORAGE_URL_ROLES as readonly string[]).includes(role)
  );
}

/** Ticket creator, assigned MDA users, or privileged staff roles. */
export async function assertCanAccessTicket(
  ctx: QueryCtx | MutationCtx,
  ticket: Doc<"tickets">,
) {
  const user = await getCurrentUserOrThrow(ctx as QueryCtx);
  if (isPrivilegedTicketRole(user.role)) {
    return user;
  }
  if (ticket.createdBy === user._id) {
    return user;
  }
  if (
    user.role === "mda" &&
    user.mdaId &&
    ticket.assignedMDA &&
    user.mdaId === ticket.assignedMDA
  ) {
    return user;
  }
  throw new Error("Unauthorized: You do not have access to this ticket.");
}

/** Admin-only ticket destructive ops. */
export async function assertAdminTicketOp(ctx: QueryCtx | MutationCtx) {
  const user = await getCurrentUserOrThrow(ctx as QueryCtx);
  if (user.role !== "admin") {
    throw new Error("Unauthorized: Only admins can delete tickets");
  }
  return user;
}

export function publicTicketContactMatches(
  ticket: Doc<"tickets">,
  email?: string,
  phoneNumber?: string,
) {
  const isEmailMatch =
    !!email && ticket.email?.toLowerCase() === email.toLowerCase();
  const isPhoneMatch = !!phoneNumber && ticket.phoneNumber === phoneNumber;
  return Boolean(isEmailMatch || isPhoneMatch);
}
