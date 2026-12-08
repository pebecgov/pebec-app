/** localStorage cache so offline UI/sync can resolve the signed-in monitor. */

export const FM_PROFILE_CACHE_KEY = "pebec.fm.profileCache";
export const FM_MDA_CACHE_KEY = "pebec.fm.mdaNamesCache";

export type CachedFmProfile = {
  _id: string;
  locationName: string;
  locationState: string;
};

export function readCachedProfile(): CachedFmProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(FM_PROFILE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedFmProfile;
    if (!parsed?._id || typeof parsed._id !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeCachedProfile(profile: CachedFmProfile): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(FM_PROFILE_CACHE_KEY, JSON.stringify(profile));
  } catch {
    /* ignore quota */
  }
}

export function readCachedMonitorUserId(): string | null {
  return readCachedProfile()?._id ?? null;
}

export function readCachedMdaNames(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(FM_MDA_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeCachedMdaNames(names: string[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(FM_MDA_CACHE_KEY, JSON.stringify(names));
  } catch {
    /* ignore quota */
  }
}

/** Live Convex profile id, else last cached id from this device. */
export function resolveMonitorUserId(
  liveProfileId: string | null | undefined,
): string | null {
  if (liveProfileId) return liveProfileId;
  return readCachedMonitorUserId();
}
