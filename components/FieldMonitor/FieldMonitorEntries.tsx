"use client";

import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import { useOnlineStatus } from "@/hooks/useFieldMonitorQueue";
import {
  useFieldMonitorNavClick,
  useFieldMonitorPaths,
} from "@/components/FieldMonitor/FieldMonitorBasePath";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertCircle,
  Building2,
  ClipboardList,
  Eye,
  FilePlus2,
  Mail,
  Phone,
  Search,
  ThumbsDown,
  ThumbsUp,
  Ticket,
  WifiOff,
  X,
} from "lucide-react";

type EntryKind = "complaint" | "positive" | "negative";
type FilterKind = "all" | EntryKind;

function kindLabel(kind: EntryKind): string {
  switch (kind) {
    case "complaint":
      return "Complaint";
    case "positive":
      return "Positive Feedback";
    case "negative":
      return "Negative Feedback";
  }
}

function kindBadgeClass(kind: EntryKind): string {
  switch (kind) {
    case "complaint":
      return "bg-amber-100 text-amber-900 border-amber-200";
    case "positive":
      return "bg-emerald-100 text-emerald-900 border-emerald-200";
    case "negative":
      return "bg-rose-100 text-rose-900 border-rose-200";
  }
}

function kindIcon(kind: EntryKind) {
  switch (kind) {
    case "complaint":
      return <AlertCircle className="h-3.5 w-3.5" />;
    case "positive":
      return <ThumbsUp className="h-3.5 w-3.5" />;
    case "negative":
      return <ThumbsDown className="h-3.5 w-3.5" />;
  }
}

function formatDate(ms: number): string {
  try {
    return new Date(ms).toLocaleString("en-NG", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return "—";
  }
}

type SubmissionEntry = {
  id: string;
  kind: EntryKind;
  status: string;
  createdAt: number;
  title: string | null;
  citizenName: string;
  citizenEmail: string;
  citizenPhone: string;
  mdaName: string | null;
  ticketNumber: string | null;
  description: string;
};

function SubmissionDetails({
  entry,
  onClose,
}: {
  entry: SubmissionEntry;
  onClose?: () => void;
}) {
  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${kindBadgeClass(entry.kind)}`}
        >
          {kindIcon(entry.kind)}
          {kindLabel(entry.kind)}
        </span>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-slate-700">
          {entry.status}
        </span>
        {onClose && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto h-8 w-8 p-0 text-slate-500"
            onClick={onClose}
            aria-label="Close details"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
      <div>
        <h2 className="text-lg font-bold text-slate-900">
          {entry.title || entry.citizenName}
        </h2>
        <p className="text-xs text-slate-500">
          Submitted {formatDate(entry.createdAt)}
        </p>
      </div>

      <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Citizen Contact
        </p>
        <p className="font-semibold text-slate-900">{entry.citizenName}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5 text-slate-400" />
            {entry.citizenEmail}
          </span>
          {entry.citizenPhone && (
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-slate-400" />
              {entry.citizenPhone}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Assigned MDA
          </p>
          <p className="mt-1 font-medium text-slate-800">
            {entry.mdaName || "—"}
          </p>
        </div>
        {entry.ticketNumber && (
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Ticket Number
            </p>
            <p className="mt-1 font-semibold text-emerald-700">
              {entry.ticketNumber}
            </p>
          </div>
        )}
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Description
        </p>
        <p className="mt-1.5 whitespace-pre-wrap rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 text-sm leading-relaxed text-slate-800">
          {entry.description}
        </p>
      </div>
    </div>
  );
}

export default function FieldMonitorEntries() {
  const online = useOnlineStatus();
  const onNavClick = useFieldMonitorNavClick();
  const paths = useFieldMonitorPaths();
  const data = useQuery(
    api.fieldMonitor.getMyEntries,
    online ? { limit: 50 } : "skip",
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [kindFilter, setKindFilter] = useState<FilterKind>("all");
  const [search, setSearch] = useState("");

  const filteredItems = useMemo(() => {
    const items = data?.items ?? [];
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (kindFilter !== "all" && item.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        item.citizenName.toLowerCase().includes(q) ||
        item.citizenEmail.toLowerCase().includes(q) ||
        (item.mdaName ?? "").toLowerCase().includes(q) ||
        (item.ticketNumber ?? "").toLowerCase().includes(q) ||
        (item.title ?? "").toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [data, kindFilter, search]);

  const selected = useMemo(
    () => filteredItems.find((e) => e.id === selectedId) ?? null,
    [filteredItems, selectedId],
  );

  const openEntry = (id: string) => {
    const desktop = window.matchMedia("(min-width: 1024px)").matches;
    if (desktop) {
      setSelectedId((current) => (current === id ? null : id));
      setDetailsOpen(false);
      return;
    }
    setSelectedId(id);
    setDetailsOpen(true);
  };

  if (!online) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">My Submissions</h1>
            <p className="text-sm text-slate-600">
              Synced submission history requires an internet connection.
            </p>
          </div>
          <Button
            asChild
            className="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700"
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
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <WifiOff className="h-6 w-6" />
          </div>
          <p className="mt-3 text-sm font-medium text-slate-800">
            You are currently offline
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Synced entries cannot be loaded right now.{" "}
            <Link
              href={paths.pending}
              className="font-semibold text-emerald-700 underline underline-offset-2"
              onClick={(event) => onNavClick(event, paths.pending, "pending")}
            >
              Open Pending Sync
            </Link>{" "}
            to view submissions saved on this device.
          </p>
        </div>
      </div>
    );
  }

  if (data === undefined) {
    return (
      <div className="mx-auto max-w-5xl rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
        Loading your submitted entries…
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">My Submissions</h1>
          <p className="text-sm text-slate-600">
            Complaints and feedback submitted by your account.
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

      {/* Filters */}
      {data.items.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { value: "all", label: "All" },
                { value: "complaint", label: "Complaints" },
                { value: "positive", label: "Positive" },
                { value: "negative", label: "Negative" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setKindFilter(tab.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  kindFilter === tab.value
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search citizen, MDA, ticket…"
              className="h-9 rounded-xl border-slate-200 pl-9 text-sm"
            />
          </div>
        </div>
      )}

      {data.items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <ClipboardList className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            No submissions yet
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Once you submit a complaint or citizen feedback, it will appear
            here.
          </p>
          <Button
            asChild
            className="mt-5 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700"
          >
            <Link
              href={paths.capture}
              onClick={(event) => onNavClick(event, paths.capture, "capture")}
            >
              Record First Entry
            </Link>
          </Button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
          No entries match your current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <ul className="space-y-2.5 lg:col-span-6">
            {filteredItems.map((entry) => {
              const active = selectedId === entry.id;
              return (
                <li key={entry.id}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => openEntry(entry.id)}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        openEntry(entry.id);
                      }
                    }}
                    className={`w-full cursor-pointer rounded-2xl border bg-white p-4 text-left shadow-xs transition hover:border-emerald-400 ${
                      active
                        ? "border-emerald-600 ring-2 ring-emerald-500/20"
                        : "border-slate-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${kindBadgeClass(entry.kind)}`}
                      >
                        {kindIcon(entry.kind)}
                        {kindLabel(entry.kind)}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        {entry.status}
                      </span>
                      <span className="ml-auto text-xs text-slate-500">
                        {formatDate(entry.createdAt)}
                      </span>
                      <button
                        type="button"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 lg:hidden"
                        aria-label={`View details for ${entry.citizenName}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedId(entry.id);
                          setDetailsOpen(true);
                        }}
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    </div>

                    <p className="mt-2.5 font-semibold text-slate-900">
                      {entry.title || entry.citizenName}
                    </p>
                    {entry.title && (
                      <p className="text-xs font-medium text-slate-600">
                        Citizen: {entry.citizenName}
                      </p>
                    )}

                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="h-3.5 w-3.5" />
                        {entry.mdaName || "No MDA assigned"}
                      </span>
                      {entry.ticketNumber && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                          <Ticket className="h-3 w-3" />
                          {entry.ticketNumber}
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="hidden lg:col-span-6 lg:block">
            {selected ? (
              <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <SubmissionDetails
                  entry={selected}
                  onClose={() => setSelectedId(null)}
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 p-10 text-center text-sm text-slate-500">
                Select a submission on the left to inspect full citizen and
                entry details.
              </div>
            )}
          </div>
        </div>
      )}

      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Submission details</DialogTitle>
          </DialogHeader>
          {selected ? <SubmissionDetails entry={selected} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
