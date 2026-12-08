"use client";

import { useCallback, useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  countPendingEntries,
  getAuthPauseStateAsync,
  isQueueEntryOwnedBy,
  listPendingEntries,
  listQueueEntries,
  resolveMonitorUserId,
  subscribeQueue,
  subscribeSyncState,
  type OfflineQueueEntry,
} from "@/lib/fieldMonitor";

export function usePendingQueueCount(monitorUserId?: string | null) {
  const profile = useQuery(api.fieldMonitor.getMyProfile);
  const [cachedId, setCachedId] = useState<string | null>(null);

  useEffect(() => {
    setCachedId(resolveMonitorUserId(null));
  }, []);

  const effectiveId =
    monitorUserId ?? profile?._id ?? cachedId ?? resolveMonitorUserId(null);

  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const id = effectiveId ?? resolveMonitorUserId(null);
      setCount(await countPendingEntries(id));
    } catch {
      setCount(0);
    }
  }, [effectiveId]);

  useEffect(() => {
    void refresh();
    const unsubQ = subscribeQueue(() => {
      void refresh();
    });
    const unsubS = subscribeSyncState(() => {
      void refresh();
    });
    return () => {
      unsubQ();
      unsubS();
    };
  }, [refresh]);

  return count;
}

export type QueueListRow = OfflineQueueEntry & { locked: boolean };

export function useOfflineQueueList(includeSynced = false) {
  const profile = useQuery(api.fieldMonitor.getMyProfile);
  const [monitorUserId, setMonitorUserId] = useState<string | null>(null);
  const [entries, setEntries] = useState<QueueListRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Prefer live Convex id; fall back to localStorage when offline / still loading.
  useEffect(() => {
    setMonitorUserId(resolveMonitorUserId(profile?._id));
  }, [profile?._id]);

  const refresh = useCallback(async () => {
    try {
      const ownerId = resolveMonitorUserId(monitorUserId);
      const rows = includeSynced
        ? await listQueueEntries()
        : await listPendingEntries(null);
      setEntries(
        rows.map((entry) => ({
          ...entry,
          locked: !isQueueEntryOwnedBy(entry, ownerId),
        })),
      );
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [includeSynced, monitorUserId]);

  useEffect(() => {
    void refresh();
    const unsubQ = subscribeQueue(() => {
      void refresh();
    });
    const unsubS = subscribeSyncState(() => {
      void refresh();
    });
    return () => {
      unsubQ();
      unsubS();
    };
  }, [refresh]);

  return { entries, loading, refresh, monitorUserId };
}

export function useAuthSyncPause() {
  const profile = useQuery(api.fieldMonitor.getMyProfile);
  const [paused, setPaused] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [reason, setReason] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const state = await getAuthPauseStateAsync();
    const ownerId = resolveMonitorUserId(profile?._id);
    setPaused(state.paused);
    setPendingCount(state.paused ? await countPendingEntries(ownerId) : 0);
    setReason(state.reason);
  }, [profile?._id]);

  useEffect(() => {
    void refresh();
    const unsub = subscribeSyncState(() => {
      void refresh();
    });
    return unsub;
  }, [refresh]);

  return { paused, pendingCount, reason, refresh };
}

export function useOnlineStatus() {
  const [online, setOnline] = useState(
    typeof navigator === "undefined" ? true : navigator.onLine,
  );

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    setOnline(navigator.onLine);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  return online;
}
