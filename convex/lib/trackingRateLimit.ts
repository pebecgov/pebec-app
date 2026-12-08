import type { MutationCtx, QueryCtx } from "../_generated/server";

export const TRACKING_GET_WINDOW_MS = 5 * 60 * 1000;
export const TRACKING_GET_MAX = 60;
export const TRACKING_COMMENT_WINDOW_MS = 15 * 60 * 1000;
export const TRACKING_COMMENT_MAX = 5;

/** Per Field Monitor submitEntry: generous hour cap to stop sync runaway loops. */
export const FM_SUBMIT_WINDOW_MS = 60 * 60 * 1000;
export const FM_SUBMIT_MAX = 60;
/** Soft flag (audit) when a monitor exceeds this many creates in the window. */
export const FM_SUBMIT_ANOMALY_VOLUME = 30;
/** Soft flag when the same citizen contact appears this many times recently. */
export const FM_SUBMIT_ANOMALY_REPEAT = 3;

/**
 * Increment a per-key counter inside a sliding fixed window.
 * Throws a generic error (no token leak) when over the limit.
 */
export async function consumeTrackingRateLimit(
  ctx: MutationCtx,
  args: { key: string; max: number; windowMs: number },
): Promise<void> {
  const now = Date.now();
  const existing = await ctx.db
    .query("tracking_rate_limits")
    .withIndex("byKey", (q) => q.eq("key", args.key))
    .first();

  if (!existing) {
    await ctx.db.insert("tracking_rate_limits", {
      key: args.key,
      windowStartedAt: now,
      count: 1,
    });
    return;
  }

  const windowExpired = now - existing.windowStartedAt >= args.windowMs;
  if (windowExpired) {
    await ctx.db.patch(existing._id, {
      windowStartedAt: now,
      count: 1,
    });
    return;
  }

  if (existing.count >= args.max) {
    throw new Error("Too many requests. Please try again later.");
  }

  await ctx.db.patch(existing._id, {
    count: existing.count + 1,
  });
}

/** Read-only peek used by public queries (cannot increment from a query). */
export async function isTrackingRateLimited(
  ctx: QueryCtx,
  args: { key: string; max: number; windowMs: number },
): Promise<boolean> {
  const now = Date.now();
  const existing = await ctx.db
    .query("tracking_rate_limits")
    .withIndex("byKey", (q) => q.eq("key", args.key))
    .first();
  if (!existing) return false;
  if (now - existing.windowStartedAt >= args.windowMs) return false;
  return existing.count >= args.max;
}

/** Current count in the active window (0 if expired / missing). */
export async function getTrackingRateLimitCount(
  ctx: MutationCtx | QueryCtx,
  key: string,
  windowMs: number,
): Promise<number> {
  const now = Date.now();
  const existing = await ctx.db
    .query("tracking_rate_limits")
    .withIndex("byKey", (q) => q.eq("key", key))
    .first();
  if (!existing) return 0;
  if (now - existing.windowStartedAt >= windowMs) return 0;
  return existing.count;
}
