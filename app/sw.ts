import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { NetworkOnly, Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

/**
 * Field Monitor–oriented service worker.
 * Registered with scope `/field_monitor/` so it does not control the rest of the portal.
 * Clerk / Convex / API traffic stays network-only — never cache authenticated payloads.
 */
const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      matcher: ({ url }) =>
        url.hostname.includes("clerk") ||
        url.hostname.includes("convex.cloud") ||
        url.pathname.startsWith("/api/") ||
        url.pathname.includes("clerk"),
      handler: new NetworkOnly(),
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: "/field_monitor/offline",
        matcher({ request }) {
          // Only for document navigations under the FM shell that are NOT the
          // precached app pages. Precached Capture / Entries / Pending must
          // still open offline; do not replace them with the offline interstitial.
          if (request.destination !== "document") return false;
          const url = new URL(request.url);
          if (!url.pathname.startsWith("/field_monitor")) return false;
          const path = url.pathname.replace(/\/$/, "") || "/field_monitor";
          const shellPages = new Set([
            "/field_monitor",
            "/field_monitor/entries",
            "/field_monitor/pending",
            "/field_monitor/offline",
          ]);
          return !shellPages.has(path);
        },
      },
    ],
  },
});

serwist.addEventListeners();
