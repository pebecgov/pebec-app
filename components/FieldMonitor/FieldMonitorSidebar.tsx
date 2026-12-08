"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SignOutButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  CloudUpload,
  FilePlus2,
  LogOut,
  MapPin,
} from "lucide-react";
import { usePendingQueueCount } from "@/hooks/useFieldMonitorQueue";
import { useFieldMonitorOfflineNav } from "@/hooks/useFieldMonitorOfflineNav";
import { useFieldMonitorPaths } from "@/components/FieldMonitor/FieldMonitorBasePath";
import { readCachedProfile, type CachedFmProfile } from "@/lib/fieldMonitor";

export default function FieldMonitorSidebar({
  isOpen,
  setIsOpen,
}: {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
}) {
  const pathname = usePathname();
  const pendingCount = usePendingQueueCount();
  const { onShellLinkClick } = useFieldMonitorOfflineNav();
  const paths = useFieldMonitorPaths();
  const profile = useQuery(api.fieldMonitor.getMyProfile);
  const [cachedProfile, setCachedProfile] = useState<CachedFmProfile | null>(
    null,
  );

  useEffect(() => {
    setCachedProfile(readCachedProfile());
  }, []);

  const locationLabel =
    profile?.locationName ?? cachedProfile?.locationName ?? null;
  const locationState =
    profile?.locationState ?? cachedProfile?.locationState ?? null;

  const handleCloseSidebar = () => {
    if (window.innerWidth < 768) {
      setIsOpen(false);
    }
  };

  const menuSections = [
    {
      name: "New Entry",
      description: "Submit complaint or feedback",
      icon: <FilePlus2 className="h-5 w-5 shrink-0" />,
      path: paths.capture,
      match: (path: string) =>
        path === paths.capture || path === `${paths.capture}/`,
      badge: 0,
    },
    {
      name: "My Submissions",
      description: "View submitted records",
      icon: <ClipboardList className="h-5 w-5 shrink-0" />,
      path: paths.entries,
      match: (path: string) => path.startsWith(paths.entries),
      badge: 0,
    },
    {
      name: "Pending Sync",
      description: "Offline queue & retries",
      icon: <CloudUpload className="h-5 w-5 shrink-0" />,
      path: paths.pending,
      match: (path: string) => path.startsWith(paths.pending),
      badge: pendingCount,
    },
  ];

  return (
    <>
      <aside
        className={`fixed z-50 flex h-screen flex-col border-r border-slate-200 bg-white shadow-sm transition-all duration-300
        ${isOpen ? "w-64 translate-x-0" : "w-64 -translate-x-full"}
        md:relative md:translate-x-0 ${isOpen ? "md:w-64" : "md:w-[72px]"}`}
      >
        <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-4">
          <div className={`min-w-0 ${isOpen ? "block" : "hidden"}`}>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Field Operations
            </span>
            <h2 className="truncate text-base font-bold text-slate-900">
              Field Monitor
            </h2>
          </div>

          <button
            type="button"
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 md:flex"
            onClick={() => setIsOpen(!isOpen)}
            aria-label={isOpen ? "Collapse sidebar" : "Expand sidebar"}
            title={isOpen ? "Collapse sidebar" : "Expand sidebar"}
          >
            {isOpen ? (
              <ChevronsLeft className="h-4 w-4" />
            ) : (
              <ChevronsRight className="h-4 w-4" />
            )}
          </button>
        </div>

        {isOpen && locationLabel && (
          <div className="mx-3 mt-3 rounded-xl border border-emerald-200/70 bg-emerald-50/70 px-3 py-2.5">
            <div className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-800/80">
                  Assigned Site
                </p>
                <p className="truncate text-xs font-semibold text-slate-900">
                  {locationLabel}
                </p>
                {locationState && (
                  <p className="truncate text-[11px] text-slate-600">
                    {locationState}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        <nav className="mt-4 flex-1 space-y-1.5 overflow-y-auto px-3">
          {isOpen && (
            <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Workspace
            </p>
          )}
          {menuSections.map((section) => {
            const active = section.match(pathname);
            return (
              <Link
                key={section.name}
                href={section.path}
                title={!isOpen ? section.name : undefined}
                onClick={(event) => {
                  handleCloseSidebar();
                  onShellLinkClick(event, section.path);
                }}
                className="block"
              >
                <div
                  className={`group flex items-center rounded-xl px-3 py-2.5 transition-all duration-150 ${
                    isOpen ? "gap-3" : "justify-center"
                  } ${
                    active
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "text-slate-700 hover:bg-emerald-50/80 hover:text-emerald-900"
                  }`}
                >
                  <span className="relative flex items-center justify-center">
                    {section.icon}
                    {!isOpen && section.badge > 0 && (
                      <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
                        {section.badge > 99 ? "99+" : section.badge}
                      </span>
                    )}
                  </span>

                  {isOpen && (
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold leading-tight">
                        {section.name}
                      </p>
                      <p
                        className={`truncate text-[11px] leading-tight mt-0.5 ${
                          active ? "text-emerald-100" : "text-slate-500"
                        }`}
                      >
                        {section.description}
                      </p>
                    </div>
                  )}

                  {isOpen && section.badge > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                        active
                          ? "bg-white text-emerald-700"
                          : "bg-amber-500 text-white"
                      }`}
                    >
                      {section.badge > 99 ? "99+" : section.badge}
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto border-t border-slate-200/80 p-3">
          <SignOutButton redirectUrl="/">
            <button
              type="button"
              title={!isOpen ? "Sign out" : undefined}
              className={`flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 text-sm font-semibold text-red-700 transition hover:bg-red-600 hover:text-white hover:border-red-600 ${
                isOpen ? "w-full px-4 py-2.5" : "mx-auto h-11 w-11"
              }`}
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span className={isOpen ? "block" : "hidden"}>Sign Out</span>
            </button>
          </SignOutButton>
        </div>
      </aside>

      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[1px] md:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}
    </>
  );
}
