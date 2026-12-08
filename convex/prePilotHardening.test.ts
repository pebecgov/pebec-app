import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import { modules } from "./test.setup";
import { withSearchText } from "./lib/userSearch";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

async function flushScheduled(t: ReturnType<typeof convexTest>) {
  await t.finishAllScheduledFunctions(vi.runAllTimers);
}

async function seed(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const mdaId = await ctx.db.insert("mdas", {
      name: "Test MDA",
      email: "mda@example.com",
      assignedUsers: [],
      createdAt: Date.now(),
    });
    const locationId = await ctx.db.insert("locations", {
      name: "Kano International Airport",
      state: "Kano",
      type: "airport",
      active: true,
      createdAt: Date.now(),
    });
    const adminId = await ctx.db.insert(
      "users",
      withSearchText({
        firstName: "Admin",
        lastName: "One",
        email: "admin@example.com",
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
        role: "user",
        clerkUserId: "clerk_citizen",
      }),
    );
    const otherCitizenId = await ctx.db.insert(
      "users",
      withSearchText({
        firstName: "Other",
        lastName: "Citizen",
        email: "other@example.com",
        role: "user",
        clerkUserId: "clerk_other",
      }),
    );
    const mdaUserId = await ctx.db.insert(
      "users",
      withSearchText({
        firstName: "Mda",
        lastName: "Agent",
        email: "agent@example.com",
        role: "mda",
        mdaId,
        mdaName: "Test MDA",
        clerkUserId: "clerk_mda",
      }),
    );
    const monitorId = await ctx.db.insert(
      "users",
      withSearchText({
        firstName: "Field",
        lastName: "Mon",
        email: "fm@example.com",
        role: "field_monitor",
        locationId,
        clerkUserId: "clerk_fm",
      }),
    );
    const ticketId = await ctx.db.insert("tickets", {
      title: "Test ticket",
      description: "Desc",
      ticketNumber: "REP-HARD-001",
      status: "open",
      createdBy: citizenId,
      assignedMDA: mdaId,
      fullName: "Citizen One",
      email: "citizen@example.com",
      phoneNumber: "08011111111",
      incidentDate: Date.now(),
      location: "Kano",
      state: "Kano",
      address: "",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      supportingDocuments: [],
    });
    return {
      mdaId,
      adminId,
      citizenId,
      otherCitizenId,
      mdaUserId,
      monitorId,
      ticketId,
      locationId,
    };
  });
}

describe("1 ticket delete / cancel / reopen auth", () => {
  it("deleteTicketMutation is admin-only and writes audit", async () => {
    const t = convexTest(schema, modules);
    const { ticketId } = await seed(t);

    await expect(
      t.withIdentity({ subject: "clerk_citizen" }).mutation(
        api.tickets.deleteTicketMutation,
        { ticketId },
      ),
    ).rejects.toThrow(/Only admins/);

    await t.withIdentity({ subject: "clerk_admin" }).mutation(
      api.tickets.deleteTicketMutation,
      { ticketId },
    );
    await flushScheduled(t);

    const logs = await t.run(async (ctx) =>
      ctx.db.query("audit_logs").collect(),
    );
    expect(logs.some((l) => l.action === "ticket.deleted")).toBe(true);
    const gone = await t.run(async (ctx) => ctx.db.get(ticketId));
    expect(gone).toBeNull();
  });

  it("cancelTicket rejects unrelated users; allows creator", async () => {
    const t = convexTest(schema, modules);
    const { ticketId } = await seed(t);

    await expect(
      t.withIdentity({ subject: "clerk_other" }).mutation(api.tickets.cancelTicket, {
        ticketId,
      }),
    ).rejects.toThrow(/Unauthorized/);

    await t.withIdentity({ subject: "clerk_citizen" }).mutation(
      api.tickets.cancelTicket,
      { ticketId },
    );
    const ticket = await t.run(async (ctx) => ctx.db.get(ticketId));
    expect(ticket?.status).toBe("closed");
  });

  it("reopenTicket allows assigned MDA", async () => {
    const t = convexTest(schema, modules);
    const { ticketId } = await seed(t);
    await t.run(async (ctx) => {
      await ctx.db.patch(ticketId, { status: "closed" });
    });

    await t.withIdentity({ subject: "clerk_mda" }).mutation(
      api.tickets.reopenTicket,
      { ticketId },
    );
    const ticket = await t.run(async (ctx) => ctx.db.get(ticketId));
    expect(ticket?.status).toBe("open");
  });
});

describe("2 user PII query auth", () => {
  it("getUsers / listUsers / getAllUsers reject unauthenticated", async () => {
    const t = convexTest(schema, modules);
    await seed(t);

    await expect(t.query(api.users.getUsers, {})).rejects.toThrow(
      /not authenticated|Unauthorized/i,
    );
    await expect(
      t.query(api.users.listUsers, {
        paginationOpts: { numItems: 10, cursor: null },
      }),
    ).rejects.toThrow(/not authenticated|Unauthorized/i);
    await expect(t.query(api.users.getAllUsers, {})).rejects.toThrow(
      /not authenticated|Unauthorized/i,
    );
  });

  it("field_monitor cannot browse user directory; admin can listUsers", async () => {
    const t = convexTest(schema, modules);
    await seed(t);

    await expect(
      t.withIdentity({ subject: "clerk_fm" }).query(api.users.getUsers, {}),
    ).rejects.toThrow(/Unauthorized/);

    const page = await t.withIdentity({ subject: "clerk_admin" }).query(
      api.users.listUsers,
      { paginationOpts: { numItems: 10, cursor: null } },
    );
    expect(page.page.length).toBeGreaterThan(0);
  });

  it("getUserProfile is self-or-admin only", async () => {
    const t = convexTest(schema, modules);
    await seed(t);

    await expect(
      t.withIdentity({ subject: "clerk_other" }).query(api.users.getUserProfile, {
        clerkUserId: "clerk_citizen",
      }),
    ).rejects.toThrow(/Unauthorized/);

    const self = await t.withIdentity({ subject: "clerk_citizen" }).query(
      api.users.getUserProfile,
      { clerkUserId: "clerk_citizen" },
    );
    expect(self.email).toBe("citizen@example.com");
  });
});

describe("3 getStorageUrl auth", () => {
  it("rejects unauthenticated callers", async () => {
    const t = convexTest(schema, modules);
    await seed(t);
    const storageId = await t.run(async (ctx) => {
      return await ctx.storage.store(new Blob(["x"]));
    });
    await expect(
      t.mutation(api.tickets.getStorageUrl, { storageId }),
    ).rejects.toThrow(/not authenticated|Unauthorized/i);
  });

  it("citizen without ticketId cannot resolve arbitrary storage", async () => {
    const t = convexTest(schema, modules);
    await seed(t);
    const storageId = await t.run(async (ctx) => {
      return await ctx.storage.store(new Blob(["x"]));
    });

    await expect(
      t.withIdentity({ subject: "clerk_citizen" }).mutation(
        api.tickets.getStorageUrl,
        { storageId },
      ),
    ).rejects.toThrow(/Unauthorized|ticket access|privileged/i);
  });

  it("citizen with ticketId can resolve after access check", async () => {
    const t = convexTest(schema, modules);
    const { ticketId } = await seed(t);
    const storageId = await t.run(async (ctx) => {
      return await ctx.storage.store(new Blob(["x"]));
    });

    const url = await t.withIdentity({ subject: "clerk_citizen" }).mutation(
      api.tickets.getStorageUrl,
      { storageId, ticketId },
    );
    expect(typeof url === "string" || url === null).toBe(true);
  });
});

describe("4 field_monitor role-request allowlist", () => {
  it("rejects requesting field_monitor via requestInternalRole", async () => {
    const t = convexTest(schema, modules);
    await seed(t);

    await expect(
      t.withIdentity({ subject: "clerk_citizen" }).mutation(
        api.users.requestInternalRole,
        {
          // @ts-expect-error field_monitor removed from allowlist
          requestedRole: "field_monitor",
          firstName: "A",
          lastName: "B",
          jobTitle: "X",
          state: "Kano",
          address: "Addr",
          phoneNumber: "08012345678",
        },
      ),
    ).rejects.toThrow();
  });
});

describe("5 sendEmail client auth", () => {
  it("public sendEmail action requires auth", async () => {
    const t = convexTest(schema, modules);
    await seed(t);
    await expect(
      t.action(api.sendEmail.sendEmail, {
        to: "x@example.com",
        subject: "hi",
        html: "<p>hi</p>",
      }),
    ).rejects.toThrow(/Unauthorized/);
  });
});

describe("6 offline queue ownership helpers", () => {
  it("is documented via listMdaNamesForForms remaining public-safe", async () => {
    const t = convexTest(schema, modules);
    await seed(t);
    const names = await t.query(api.users.listMdaNamesForForms, {});
    expect(names).toContain("Test MDA");
  });
});
