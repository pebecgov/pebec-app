import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import { modules } from "./test.setup";
import { withSearchText } from "./lib/userSearch";

const TRACKING_TOKEN =
  "abcdefghijklmnopqrstuvwxyz0123456789ABCD"; // 40 chars, URL-safe

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

async function flushScheduled(t: ReturnType<typeof convexTest>) {
  await t.finishAllScheduledFunctions(vi.runAllTimers);
}

async function seedBase(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const locationId = await ctx.db.insert("locations", {
      name: "Kano International Airport",
      state: "Kano",
      type: "airport",
      active: true,
      createdAt: Date.now(),
    });
    const mdaId = await ctx.db.insert("mdas", {
      name: "Federal Airports Authority of Nigeria",
      assignedUsers: [],
      createdAt: Date.now(),
    });
    const monitorId = await ctx.db.insert(
      "users",
      withSearchText({
        firstName: "Field",
        lastName: "Monitor",
        email: "fm@example.com",
        phoneNumber: "08012345678",
        role: "field_monitor",
        clerkUserId: "clerk_fm_1",
        locationId,
      }),
    );
    const monitor2Id = await ctx.db.insert(
      "users",
      withSearchText({
        firstName: "Other",
        lastName: "Monitor",
        email: "fm2@example.com",
        phoneNumber: "08012345679",
        role: "field_monitor",
        clerkUserId: "clerk_fm_2",
        locationId,
      }),
    );
    await ctx.db.insert(
      "users",
      withSearchText({
        firstName: "No",
        lastName: "Location",
        email: "fm-noloc@example.com",
        phoneNumber: "08012345670",
        role: "field_monitor",
        clerkUserId: "clerk_fm_noloc",
      }),
    );
    await ctx.db.insert(
      "users",
      withSearchText({
        firstName: "Admin",
        lastName: "User",
        email: "admin@example.com",
        phoneNumber: "08011111111",
        role: "admin",
        clerkUserId: "clerk_admin",
      }),
    );
    const citizenId = await ctx.db.insert(
      "users",
      withSearchText({
        firstName: "Citizen",
        lastName: "One",
        email: "citizen@example.com",
        phoneNumber: "08022222222",
        role: "user",
        clerkUserId: "clerk_citizen",
      }),
    );
    return {
      locationId,
      mdaId,
      monitorId,
      monitor2Id,
      citizenId,
    };
  });
}

describe("fieldMonitor.submitEntry", () => {
  it("(a) non-field_monitor users cannot call submitEntry", async () => {
    const t = convexTest(schema, modules);
    await seedBase(t);
    const asAdmin = t.withIdentity({ subject: "clerk_admin" });
    await expect(
      asAdmin.mutation(api.fieldMonitor.submitEntry, {
        clientId: "c1",
        type: "positive",
        citizen: {
          name: "Ada Okeke",
          email: "ada@example.com",
          phone: "08033333333",
        },
        consentGiven: true,
        description: "Great service",
      }),
    ).rejects.toThrow(/Field Monitor access requires/);
  });

  it("(b) submitEntry dedupes on clientId", async () => {
    const t = convexTest(schema, modules);
    const { mdaId } = await seedBase(t);
    const asFm = t.withIdentity({ subject: "clerk_fm_1" });
    const args = {
      clientId: "dedupe-client-1",
      type: "complaint" as const,
      citizen: {
        name: "Bola Ade",
        email: "bola@example.com",
        phone: "08044444444",
      },
      consentGiven: true,
      mdaId,
      title: "Long wait at immigration",
      description: "Waited over two hours without explanation.",
    };
    const first = await asFm.mutation(api.fieldMonitor.submitEntry, args);
    await flushScheduled(t);
    const second = await asFm.mutation(api.fieldMonitor.submitEntry, args);
    expect(first.duplicated).toBe(false);
    expect(second.duplicated).toBe(true);
    expect(second.ticketId).toEqual(first.ticketId);
  });

  it("(c) consent=false is rejected", async () => {
    const t = convexTest(schema, modules);
    await seedBase(t);
    const asFm = t.withIdentity({ subject: "clerk_fm_1" });
    await expect(
      asFm.mutation(api.fieldMonitor.submitEntry, {
        clientId: "c-consent",
        type: "positive",
        citizen: {
          name: "Chioma",
          email: "chioma@example.com",
          phone: "08055555555",
        },
        consentGiven: false,
        description: "Friendly staff",
      }),
    ).rejects.toThrow(/consent/i);
  });

  it("(d) a monitor without a location is rejected", async () => {
    const t = convexTest(schema, modules);
    await seedBase(t);
    const asFm = t.withIdentity({ subject: "clerk_fm_noloc" });
    await expect(
      asFm.mutation(api.fieldMonitor.submitEntry, {
        clientId: "c-noloc",
        type: "positive",
        citizen: {
          name: "Dami",
          email: "dami@example.com",
          phone: "08066666666",
        },
        consentGiven: true,
        description: "Clean terminal",
      }),
    ).rejects.toThrow(/Field Monitor access requires/);
  });
});

describe("fieldMonitor.getMyEntries", () => {
  it("(e) never returns another monitor's entries", async () => {
    const t = convexTest(schema, modules);
    const { mdaId } = await seedBase(t);
    const asFm1 = t.withIdentity({ subject: "clerk_fm_1" });
    const asFm2 = t.withIdentity({ subject: "clerk_fm_2" });

    await asFm1.mutation(api.fieldMonitor.submitEntry, {
      clientId: "fm1-entry",
      type: "complaint",
      citizen: {
        name: "Emeka",
        email: "emeka@example.com",
        phone: "08077777777",
      },
      consentGiven: true,
      mdaId,
      title: "FM1 complaint",
      description: "Belonging to monitor 1",
    });
    await flushScheduled(t);
    await asFm2.mutation(api.fieldMonitor.submitEntry, {
      clientId: "fm2-entry",
      type: "positive",
      citizen: {
        name: "Funke",
        email: "funke@example.com",
        phone: "08088888888",
      },
      consentGiven: true,
      description: "Belonging to monitor 2",
    });
    await flushScheduled(t);

    const mine = await asFm1.query(api.fieldMonitor.getMyEntries, {
      limit: 50,
    });
    expect(mine.items.length).toBe(1);
    expect(mine.items[0]!.description).toBe("Belonging to monitor 1");
    expect(
      mine.items.every((item) => item.description !== "Belonging to monitor 2"),
    ).toBe(true);
  });
});

describe("tracking.getByToken", () => {
  it("(f) returns no internal notes or other users' contact info", async () => {
    const t = convexTest(schema, modules);
    const { citizenId, mdaId, monitorId, locationId } = await seedBase(t);

    await t.run(async (ctx) => {
      const ticketId = await ctx.db.insert("tickets", {
        title: "Lost luggage",
        description: "Bag never arrived",
        ticketNumber: "REP-TEST-001",
        status: "open",
        createdBy: citizenId,
        assignedMDA: mdaId,
        fullName: "Secret Citizen",
        email: "secret@example.com",
        phoneNumber: "08099999999",
        incidentDate: Date.now(),
        location: "Kano International Airport",
        state: "Kano",
        address: "Terminal 1",
        createdAt: Date.now(),
        updatedAt: Date.now(),
        source: "field_monitor",
        submittedByFieldMonitorId: monitorId,
        locationId,
        trackingToken: TRACKING_TOKEN,
        resolutionNote: "INTERNAL: do not show while open",
        explanation: "staff-only AI note",
        nextSteps: "escalate privately",
      });
      await ctx.db.insert("ticket_comments", {
        ticketId,
        content: "We are looking into this.",
        authorId: monitorId,
        authorName: "Field Monitor",
        createdAt: Date.now(),
        fileIds: [],
      });
    });

    const view = await t.query(api.tracking.getByToken, {
      token: TRACKING_TOKEN,
    });
    expect(view).not.toBeNull();
    expect(view!.ticketNumber).toBe("REP-TEST-001");
    expect(view!.resolutionNote).toBeNull();
    const serialized = JSON.stringify(view);
    expect(serialized).not.toContain("secret@example.com");
    expect(serialized).not.toContain("08099999999");
    expect(serialized).not.toContain("INTERNAL:");
    expect(serialized).not.toContain("staff-only");
    expect(serialized).not.toContain("escalate privately");
    expect(view).not.toHaveProperty("email");
    expect(view).not.toHaveProperty("phoneNumber");
    expect(view!.comments[0]!.authorLabel).not.toBe("secret@example.com");
  });
});

describe("fieldMonitor.escalateFeedback", () => {
  it("(g) escalating twice is rejected", async () => {
    const t = convexTest(schema, modules);
    const { mdaId } = await seedBase(t);
    const asFm = t.withIdentity({ subject: "clerk_fm_1" });
    const asAdmin = t.withIdentity({ subject: "clerk_admin" });

    const created = await asFm.mutation(api.fieldMonitor.submitEntry, {
      clientId: "neg-1",
      type: "negative",
      citizen: {
        name: "Grace",
        email: "grace@example.com",
        phone: "08100000001",
      },
      consentGiven: true,
      mdaId,
      description: "Rude officer at check-in",
    });
    await flushScheduled(t);
    expect(created.feedbackId).toBeTruthy();

    await asAdmin.mutation(api.fieldMonitor.escalateFeedback, {
      feedbackId: created.feedbackId!,
      title: "Escalated rudeness complaint",
    });
    await flushScheduled(t);

    await expect(
      asAdmin.mutation(api.fieldMonitor.escalateFeedback, {
        feedbackId: created.feedbackId!,
      }),
    ).rejects.toThrow(/already escalated/);
  });
});

describe("Phase 0 security re-check", () => {
  it("unauthenticated callers cannot read tickets or comments", async () => {
    const t = convexTest(schema, modules);
    const { citizenId, mdaId, monitorId, locationId } = await seedBase(t);

    const { ticketId, commentId } = await t.run(async (ctx) => {
      const ticketId = await ctx.db.insert("tickets", {
        title: "PII ticket",
        description: "Contains PII",
        ticketNumber: "REP-SEC-001",
        status: "open",
        createdBy: citizenId,
        assignedMDA: mdaId,
        fullName: "Private Person",
        email: "private@example.com",
        phoneNumber: "08111111111",
        incidentDate: Date.now(),
        location: "Kano",
        state: "Kano",
        address: "",
        createdAt: Date.now(),
        updatedAt: Date.now(),
        source: "field_monitor",
        submittedByFieldMonitorId: monitorId,
        locationId,
        trackingToken: TRACKING_TOKEN + "X",
      });
      const commentId = await ctx.db.insert("ticket_comments", {
        ticketId,
        content: "Internal follow-up note",
        authorId: citizenId,
        createdAt: Date.now(),
        fileIds: [],
      });
      return { ticketId, commentId };
    });

    await expect(
      t.query(api.tickets.getTicketById, { ticketId }),
    ).rejects.toThrow(/not authenticated|Unauthorized/i);

    await expect(
      t.query(api.ticket_comments.getTicketComments, { ticketId }),
    ).rejects.toThrow(/not authenticated|Unauthorized/i);

    await expect(
      t.mutation(api.ticket_comments.deleteTicketComment, { commentId }),
    ).rejects.toThrow(/not authenticated|Unauthorized/i);

    await expect(
      t.query(api.fieldMonitor.listFeedbackForReview, {}),
    ).rejects.toThrow(/not authenticated|Unauthorized/i);
  });

  it("tracking getByToken and addCommentByToken respect rate limits", async () => {
    const t = convexTest(schema, modules);
    await seedBase(t);

    const getToken = "ratelimit-token-getxxxxxxxxxxxxxxxxxxxx";
    const commentToken = "abcdefghijklmnopqrstuvwxyz0123456789AB";

    await t.run(async (ctx) => {
      await ctx.db.insert("tracking_rate_limits", {
        key: `get:${getToken}`,
        windowStartedAt: Date.now(),
        count: 60,
      });
      await ctx.db.insert("tracking_rate_limits", {
        key: `comment:${commentToken}`,
        windowStartedAt: Date.now(),
        count: 5,
      });
    });

    const limitedGet = await t.query(api.tracking.getByToken, {
      token: getToken,
    });
    expect(limitedGet).toBeNull();

    await expect(
      t.mutation(api.tracking.addCommentByToken, {
        token: commentToken,
        content: "Should fail once comment window is exhausted",
      }),
    ).rejects.toThrow(/Too many requests/);
  });
});
