"use client";

import { useEffect } from "react";

/**
 * Registers the Serwist-built worker with scope `/field_monitor/` only.
 * Disabled in development (Serwist `disable: true` there); production uses
 * `/field_monitor/sw.js`.
 */
export default function FieldMonitorSwRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV === "development") return;

    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = "/manifest.webmanifest";
    if (!document.querySelector('link[rel="manifest"]')) {
      document.head.appendChild(link);
    }

    void navigator.serviceWorker
      .register("/field_monitor/sw.js", { scope: "/field_monitor/" })
      .catch((err) => {
        console.warn("Field Monitor service worker registration failed", err);
      });
  }, []);

  return null;
}
