import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { modules } from "./test.setup";
import { withSearchText } from "./lib/userSearch";
import {
  VERIFICATION_CODE_TTL_MS,
  VERIFICATION_MAX_ATTEMPTS,
} from "./sendEmail";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

async function seed(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const mdaId = await ctx.db.insert("mdas", {
      name: "Public Safe MDA",
      email: "mda@example.com",
      assignedUsers: [],
      createdAt: Date.now(),
    });
    // assignedUsers filled after user insert
    const adminId = await ctx.db.insert(
      "users",
      withSearchText({
        firstName: "Admin",
        lastName: "One",
        email: "admin@example.com",
        role: "admin",
        clerkUserId: "clerk_admin_fp",
      }),
    );
    await ctx.db.patch(mdaId, { assignedUsers: [adminId] });
    return { mdaId, adminId };
  });
}

describe("1 email.ts is internal-only", () => {
  it("unauthenticated api.sendEmail.sendEmail is rejected", async () => {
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

  it("scheduler can use internal.email.sendEmail", async () => {
    const t = convexTest(schema, modules);
    await seed(t);
    // Calling the internal action directly succeeds at the auth boundary
    // (SendGrid may fail in tests; we only assert it is invokable as internal).
    const result = await t.action(internal.email.sendEmail, {
      to: "x@example.com",
      subject: "hi",
      html: "<p>hi</p>",
    });
    expect(result).toHaveProperty("success");
  });
});

describe("2 verification codes are internal + expiry/attempts", () => {
  it("clients cannot query/store codes via public API references", async () => {
    const t = convexTest(schema, modules);
    await seed(t);
    // Public api must not expose store/get — only send/verify actions.
    expect(
      Object.prototype.hasOwnProperty.call(api.sendEmail, "storeVerificationCode"),
    ).toBe(false);
    expect(
      Object.prototype.hasOwnProperty.call(api.sendEmail, "getVerificationCode"),
    ).toBe(false);

    // Internal path works for the guest flow helpers.
    await t.run(async (ctx) => {
      // seed via internal mutation through action surface is enough below
    });
    await t.mutation(internal.sendEmail.storeVerificationCode, {
      email: "internal-only@example.com",
      code: "424242",
    });
    const row = await t.query(internal.sendEmail.getVerificationCode, {
      email: "internal-only@example.com",
    });
    expect(row?.code).toBe("424242");
  });

  it("verifyEmailCode accepts a fresh code and rejects after expiry", async () => {
    const t = convexTest(schema, modules);
    await seed(t);

    await t.run(async (ctx) => {
      await ctx.db.insert("email_verifications", {
        email: "guest@example.com",
        code: "123456",
        createdAt: Date.now(),
        attempts: 0,
      });
    });

    const ok = await t.action(api.sendEmail.verifyEmailCode, {
      email: "guest@example.com",
      code: "123456",
    });
    expect(ok.verified).toBe(true);

    await t.run(async (ctx) => {
      await ctx.db.insert("email_verifications", {
        email: "guest2@example.com",
        code: "654321",
        createdAt: Date.now() - VERIFICATION_CODE_TTL_MS - 1000,
        attempts: 0,
      });
    });
    const expired = await t.action(api.sendEmail.verifyEmailCode, {
      email: "guest2@example.com",
      code: "654321",
    });
    expect(expired.verified).toBe(false);
    expect((expired as { reason?: string }).reason).toBe("expired");
  });

  it("locks after too many failed attempts", async () => {
    const t = convexTest(schema, modules);
    await seed(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("email_verifications", {
        email: "guest3@example.com",
        code: "111111",
        createdAt: Date.now(),
        attempts: VERIFICATION_MAX_ATTEMPTS - 1,
      });
    });

    const locked = await t.action(api.sendEmail.verifyEmailCode, {
      email: "guest3@example.com",
      code: "000000",
    });
    expect(locked.verified).toBe(false);
    expect((locked as { reason?: string }).reason).toBe("locked");

    const gone = await t.run(async (ctx) =>
      ctx.db
        .query("email_verifications")
        .withIndex("byEmail", (q) => q.eq("email", "guest3@example.com"))
        .first(),
    );
    expect(gone).toBeNull();
  });
});

describe("3 getMDAs strips assignedUsers for non-admin", () => {
  it("unauthenticated callers do not receive assignedUsers", async () => {
    const t = convexTest(schema, modules);
    await seed(t);
    const mdas = await t.query(api.users.getMDAs, {});
    expect(mdas.length).toBeGreaterThan(0);
    for (const mda of mdas) {
      expect(mda).not.toHaveProperty("assignedUsers");
      expect(mda.name).toBeTruthy();
    }
  });

  it("admin callers still receive assignedUsers", async () => {
    const t = convexTest(schema, modules);
    await seed(t);
    const mdas = await t
      .withIdentity({ subject: "clerk_admin_fp" })
      .query(api.users.getMDAs, {});
    expect(mdas[0]).toHaveProperty("assignedUsers");
    expect(
      Array.isArray(
        (mdas[0] as unknown as { assignedUsers: unknown }).assignedUsers,
      ),
    ).toBe(true);
  });
});
