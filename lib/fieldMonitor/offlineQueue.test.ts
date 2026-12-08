import { describe, expect, it } from "vitest";
import { isQueueEntryOwnedBy } from "./offlineQueue";
import type { OfflineQueueEntry } from "./types";

function entry(partial: Partial<OfflineQueueEntry>): OfflineQueueEntry {
  return {
    clientId: "c1",
    monitorUserId: "user_a",
    payload: {
      clientId: "c1",
      type: "positive",
      citizen: { name: "A", email: "a@example.com", phone: "08011111111" },
      consentGiven: true,
      description: "ok",
    },
    localFiles: [],
    status: "queued",
    attemptCount: 0,
    lastError: null,
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  };
}

describe("offline queue monitor isolation", () => {
  it("owns only matching monitorUserId", () => {
    expect(isQueueEntryOwnedBy(entry({ monitorUserId: "user_a" }), "user_a")).toBe(
      true,
    );
    expect(isQueueEntryOwnedBy(entry({ monitorUserId: "user_a" }), "user_b")).toBe(
      false,
    );
  });

  it("locks legacy entries without monitorUserId for everyone", () => {
    expect(
      isQueueEntryOwnedBy(entry({ monitorUserId: "" }), "user_a"),
    ).toBe(false);
    expect(isQueueEntryOwnedBy(entry({ monitorUserId: "" }), null)).toBe(false);
  });
});
