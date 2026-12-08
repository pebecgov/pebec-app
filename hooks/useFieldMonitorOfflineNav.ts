"use client";

import { useCallback } from "react";
import { useOnlineStatus } from "@/hooks/useFieldMonitorQueue";

/**
 * Next.js App Router soft navigations need RSC network fetches.
 * When offline, force a full document load so the service worker can serve
 * precached Field Monitor shell pages (Capture / Entries / Pending).
 */
export function useFieldMonitorOfflineNav() {
  const online = useOnlineStatus();

  const onShellLinkClick = useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>, href: string) => {
      if (online) return;
      event.preventDefault();
      window.location.assign(href);
    },
    [online],
  );

  return { online, onShellLinkClick };
}
