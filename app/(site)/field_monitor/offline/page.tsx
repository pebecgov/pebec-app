"use client";

import Link from "next/link";
import { WifiOff } from "lucide-react";
import { useFieldMonitorOfflineNav } from "@/hooks/useFieldMonitorOfflineNav";

export default function FieldMonitorOfflineFallbackPage() {
  const { onShellLinkClick } = useFieldMonitorOfflineNav();

  return (
    <div className="mx-auto mt-8 max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-600">
        <WifiOff className="h-6 w-6" />
      </div>
      <h1 className="mt-4 text-xl font-bold text-slate-900">You are offline</h1>
      <p className="mt-2 text-sm text-slate-600">
        The Field Monitor workspace is available offline. Open New Entry to
        queue a submission, or Pending Sync to manage entries waiting on this
        device.
      </p>
      <div className="mt-6 flex flex-col gap-2.5">
        <Link
          href="/field_monitor"
          onClick={(event) => onShellLinkClick(event, "/field_monitor")}
          className="rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
        >
          New Entry
        </Link>
        <Link
          href="/field_monitor/pending"
          onClick={(event) => onShellLinkClick(event, "/field_monitor/pending")}
          className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-800 transition hover:bg-slate-50"
        >
          Pending Sync
        </Link>
        <Link
          href="/field_monitor/entries"
          onClick={(event) => onShellLinkClick(event, "/field_monitor/entries")}
          className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-800 transition hover:bg-slate-50"
        >
          My Submissions
        </Link>
      </div>
    </div>
  );
}
