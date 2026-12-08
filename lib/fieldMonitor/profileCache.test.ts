import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  readCachedMonitorUserId,
  resolveMonitorUserId,
  writeCachedProfile,
  FM_PROFILE_CACHE_KEY,
} from "./profileCache";

describe("resolveMonitorUserId", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    });
    // profileCache checks typeof window
    vi.stubGlobal("window", { localStorage: globalThis.localStorage });
  });

  it("prefers the live Convex profile id", () => {
    writeCachedProfile({
      _id: "cached_user",
      locationName: "Kano",
      locationState: "Kano",
    });
    expect(resolveMonitorUserId("live_user")).toBe("live_user");
  });

  it("falls back to cached id when Convex profile is unavailable offline", () => {
    writeCachedProfile({
      _id: "cached_user",
      locationName: "Kano International Airport",
      locationState: "Kano",
    });
    expect(resolveMonitorUserId(null)).toBe("cached_user");
    expect(resolveMonitorUserId(undefined)).toBe("cached_user");
    expect(readCachedMonitorUserId()).toBe("cached_user");
    expect(localStorage.getItem(FM_PROFILE_CACHE_KEY)).toContain("cached_user");
  });
});
