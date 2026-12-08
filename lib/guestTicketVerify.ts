export const GUEST_TICKET_VERIFY_KEY = "reportgov_guest_ticket_verify";

export type GuestTicketVerifyPayload = {
  ticketId: string;
  ticketNumber: string;
  email?: string;
  phoneNumber?: string;
};

export function storeGuestTicketVerify(payload: GuestTicketVerifyPayload) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(GUEST_TICKET_VERIFY_KEY, JSON.stringify(payload));
}

export function readGuestTicketVerify(
  ticketId: string,
): GuestTicketVerifyPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(GUEST_TICKET_VERIFY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GuestTicketVerifyPayload;
    if (
      !parsed?.ticketId ||
      !parsed?.ticketNumber ||
      parsed.ticketId !== ticketId
    ) {
      return null;
    }
    if (!parsed.email && !parsed.phoneNumber) return null;
    return parsed;
  } catch {
    return null;
  }
}
