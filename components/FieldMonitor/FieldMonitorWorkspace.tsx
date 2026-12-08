"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ClipboardList, CloudUpload, FilePlus2, MapPin } from "lucide-react";
import FieldMonitorCaptureForm from "@/components/FieldMonitor/FieldMonitorCaptureForm";
import FieldMonitorEntries from "@/components/FieldMonitor/FieldMonitorEntries";
import FieldMonitorPending from "@/components/FieldMonitor/FieldMonitorPending";
import FieldMonitorSyncProvider, {
  OnlineIndicator,
} from "@/components/FieldMonitor/FieldMonitorSyncProvider";
import {
  FieldMonitorBasePathProvider,
  type FieldMonitorBasePath,
  type FieldMonitorView,
} from "@/components/FieldMonitor/FieldMonitorBasePath";
import { useOnlineStatus, usePendingQueueCount } from "@/hooks/useFieldMonitorQueue";

function viewFromPath(pathname: string | null, basePath: string): FieldMonitorView {
  if (!pathname) return "capture";
  if (pathname.startsWith(`${basePath}/pending`)) return "pending";
  if (pathname.startsWith(`${basePath}/entries`)) return "entries";
  return "capture";
}

function pathForView(basePath: string, view: FieldMonitorView): string {
  if (view === "entries") return `${basePath}/entries`;
  if (view === "pending") return `${basePath}/pending`;
  return basePath;
}

/**
 * Staff-embedded Field Monitor: New Entry / My Submissions / Pending Sync switch in-page.
 * Offline App Router navigations fail (no SW under /staff), so tabs never
 * leave this document when offline — avoids bouncing to the landing page.
 */
export default function FieldMonitorWorkspace({
  basePath,
}: {
  basePath: FieldMonitorBasePath;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const online = useOnlineStatus();
  const pending = usePendingQueueCount();

  const [view, setView] = useState<FieldMonitorView>(() =>
    viewFromPath(pathname, basePath),
  );

  useEffect(() => {
    setView(viewFromPath(pathname, basePath));
  }, [pathname, basePath]);

  const goToView = useCallback(
    (next: FieldMonitorView) => {
      setView(next);
      const href = pathForView(basePath, next);
      if (online) {
        router.push(href);
      } else {
        try {
          window.history.replaceState(null, "", href);
        } catch {
          /* ignore */
        }
      }
    },
    [basePath, online, router],
  );

  const items: Array<{
    id: FieldMonitorView;
    name: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: "capture",
      name: "New Entry",
      icon: <FilePlus2 className="h-4 w-4" />,
    },
    {
      id: "entries",
      name: "My Submissions",
      icon: <ClipboardList className="h-4 w-4" />,
    },
    {
      id: "pending",
      name: "Pending Sync",
      icon: <CloudUpload className="h-4 w-4" />,
      badge: pending,
    },
  ];

  return (
    <FieldMonitorBasePathProvider basePath={basePath} goToView={goToView}>
      <FieldMonitorSyncProvider>
        <div className="mx-auto max-w-5xl space-y-6">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                  <MapPin className="h-5 w-5" />
                </div>
                <div>
                  <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
                    Field Monitor
                  </h1>
                  <p className="mt-0.5 text-sm text-slate-600">
                    Record citizen complaints and feedback for your assigned
                    location. Offline entries sync automatically when you
                    reconnect.
                  </p>
                </div>
              </div>
              <div className="shrink-0">
                <OnlineIndicator />
              </div>
            </div>

            <div
              className="mt-5 inline-flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1.5"
              role="tablist"
              aria-label="Field Monitor views"
            >
              {items.map((item) => {
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => goToView(item.id)}
                    className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
                      active
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "text-slate-600 hover:bg-white hover:text-slate-900"
                    }`}
                  >
                    {item.icon}
                    <span>{item.name}</span>
                    {!!item.badge && item.badge > 0 && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                          active
                            ? "bg-white text-emerald-700"
                            : "bg-amber-500 text-white"
                        }`}
                      >
                        {item.badge > 99 ? "99+" : item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {view === "capture" && <FieldMonitorCaptureForm />}
          {view === "entries" && <FieldMonitorEntries />}
          {view === "pending" && <FieldMonitorPending />}
        </div>
      </FieldMonitorSyncProvider>
    </FieldMonitorBasePathProvider>
  );
}
