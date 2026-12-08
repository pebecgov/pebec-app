"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  deleteQueueEntry,
  MAX_SYNC_ATTEMPTS,
  retryEntry,
  type OfflineQueueEntry,
} from "@/lib/fieldMonitor";
import { useOfflineQueueList } from "@/hooks/useFieldMonitorQueue";
import {
  useFieldMonitorNavClick,
  useFieldMonitorPaths,
} from "@/components/FieldMonitor/FieldMonitorBasePath";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Building2,
  CheckCircle2,
  CloudUpload,
  FilePlus2,
  Lock,
  Paperclip,
  RefreshCw,
  Trash2,
} from "lucide-react";

function formatDate(ms: number) {
  return new Date(ms).toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function statusClass(status: OfflineQueueEntry["status"]) {
  switch (status) {
    case "queued":
      return "border-amber-200 bg-amber-100 text-amber-900";
    case "syncing":
      return "border-blue-200 bg-blue-100 text-blue-900";
    case "failed":
      return "border-red-200 bg-red-100 text-red-800";
    case "synced":
      return "border-emerald-200 bg-emerald-100 text-emerald-800";
  }
}

function categoryLabel(type: string) {
  switch (type) {
    case "complaint":
      return "Complaint";
    case "positive":
      return "Positive Feedback";
    case "negative":
      return "Negative Feedback";
    default:
      return type;
  }
}

export default function FieldMonitorPending() {
  const paths = useFieldMonitorPaths();
  const onNavClick = useFieldMonitorNavClick();
  const { entries, loading, refresh } = useOfflineQueueList(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const onRetry = async (clientId: string) => {
    setBusyId(clientId);
    try {
      await retryEntry(clientId);
      toast.success("Retry started");
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Retry failed");
    } finally {
      setBusyId(null);
    }
  };

  const onConfirmDelete = async () => {
    if (!deleteId) return;
    setBusyId(deleteId);
    try {
      await deleteQueueEntry(deleteId);
      toast.success("Entry removed from this device");
      setDeleteId(null);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Pending Sync</h1>
          <p className="text-sm text-slate-600">
            Entries saved locally on this device until they finish syncing to
            the server.
          </p>
        </div>
        <Button
          asChild
          className="h-10 rounded-xl bg-emerald-600 px-4 font-semibold hover:bg-emerald-700"
        >
          <Link
            href={paths.capture}
            onClick={(event) => onNavClick(event, paths.capture, "capture")}
          >
            <FilePlus2 className="mr-2 h-4 w-4" />
            New Entry
          </Link>
        </Button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
          Loading local sync queue…
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            All caught up
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            No pending entries on this device. Captures made offline will appear
            here until synced.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {entries.map((entry) => (
            <li
              key={entry.clientId}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300 sm:p-5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase ${statusClass(entry.status)}`}
                >
                  <CloudUpload className="h-3 w-3" />
                  {entry.status}
                </span>
                {entry.locked && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold uppercase text-slate-800">
                    <Lock className="h-3 w-3" />
                    Locked — other monitor
                  </span>
                )}
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  {categoryLabel(entry.payload.type)}
                </span>
                <span className="ml-auto text-xs text-slate-500">
                  {formatDate(entry.createdAt)}
                </span>
              </div>

              <p className="mt-2.5 font-semibold text-slate-900">
                {entry.locked
                  ? "Hidden citizen details"
                  : entry.payload.citizen.name}
              </p>

              {!entry.locked && (
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="h-3.5 w-3.5 text-slate-400" />
                    {entry.payload.mdaName || "No MDA assigned"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Paperclip className="h-3.5 w-3.5 text-slate-400" />
                    {entry.localFiles.length} attachment
                    {entry.localFiles.length === 1 ? "" : "s"}
                  </span>
                </div>
              )}

              {entry.locked ? (
                <p className="mt-2.5 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                  Captured under a different Field Monitor account on this
                  device. Sign in as that monitor to sync — this session will
                  never submit it.
                </p>
              ) : (
                <>
                  <p className="mt-2 text-xs text-slate-500">
                    Sync attempts: {entry.attemptCount} / {MAX_SYNC_ATTEMPTS}
                  </p>
                  {entry.lastError && (
                    <p className="mt-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                      {entry.lastError}
                    </p>
                  )}
                  <div className="mt-3.5 flex flex-wrap gap-2">
                    {(entry.status === "failed" ||
                      entry.status === "queued") && (
                      <Button
                        type="button"
                        size="sm"
                        className="h-9 rounded-lg bg-emerald-600 px-3.5 font-semibold hover:bg-emerald-700"
                        disabled={busyId === entry.clientId}
                        onClick={() => onRetry(entry.clientId)}
                      >
                        <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                        Retry Now
                      </Button>
                    )}
                    {entry.status !== "synced" &&
                      entry.status !== "syncing" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-9 rounded-lg border-red-200 text-red-700 hover:bg-red-50"
                          disabled={busyId === entry.clientId}
                          onClick={() => setDeleteId(entry.clientId)}
                        >
                          <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                          Remove
                        </Button>
                      )}
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={deleteId !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteId(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove queued entry?</DialogTitle>
            <DialogDescription>
              This removes the entry from this device only and cannot be undone.
              Records already synced to the server are not affected.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteId(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={onConfirmDelete}
              disabled={busyId === deleteId}
            >
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
