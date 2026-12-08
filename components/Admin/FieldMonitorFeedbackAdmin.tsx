"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  Inbox,
  Mail,
  MapPin,
  MessageSquareText,
  Phone,
  RotateCcw,
  Search,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  XCircle,
} from "lucide-react";

type FeedbackType = "positive" | "negative" | "all";
type FeedbackStatus = "new" | "escalated" | "dismissed" | "all";

function formatDate(ms: number) {
  return new Date(ms).toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function statusBadge(status: "new" | "escalated" | "dismissed") {
  switch (status) {
    case "new":
      return {
        label: "New",
        cls: "border-amber-200 bg-amber-50 text-amber-800",
      };
    case "escalated":
      return {
        label: "Escalated",
        cls: "border-blue-200 bg-blue-50 text-blue-800",
      };
    case "dismissed":
      return {
        label: "Dismissed",
        cls: "border-slate-200 bg-slate-100 text-slate-600",
      };
  }
}

export default function FieldMonitorFeedbackAdmin() {
  const [type, setType] = useState<FeedbackType>("all");
  const [status, setStatus] = useState<FeedbackStatus>("new");
  const [locationId, setLocationId] = useState<string>("all");
  const [mdaId, setMdaId] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<Id<"citizen_feedback"> | null>(
    null,
  );
  const [confirmAction, setConfirmAction] = useState<
    null | "escalate" | "dismiss"
  >(null);
  const [escalateTitle, setEscalateTitle] = useState("");
  const [submittingAction, setSubmittingAction] = useState(false);

  const locations =
    useQuery(api.locations.listLocations, { activeOnly: false }) ?? [];
  const mdas = useQuery(api.users.getMDAs) ?? [];

  const listArgs = {
    type: type === "all" ? undefined : type,
    status: status === "all" ? undefined : status,
    locationId:
      locationId === "all" ? undefined : (locationId as Id<"locations">),
    mdaId: mdaId === "all" ? undefined : (mdaId as Id<"mdas">),
    limit: 200,
  };

  const rows = useQuery(api.fieldMonitor.listFeedbackForReview, listArgs);
  const escalate = useMutation(api.fieldMonitor.escalateFeedback);
  const dismiss = useMutation(api.fieldMonitor.dismissFeedback);

  const locationName = (id: Id<"locations">) =>
    locations.find((l) => l._id === id)?.name ?? "Unknown location";
  const mdaName = (id?: Id<"mdas">) =>
    id ? mdas.find((m) => m._id === id)?.name ?? "—" : "No MDA assigned";

  const filteredRows = useMemo(() => {
    if (!rows) return undefined;
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.citizenName.toLowerCase().includes(q) ||
        r.citizenEmail.toLowerCase().includes(q) ||
        r.citizenPhone.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q),
    );
  }, [rows, search]);

  const stats = useMemo(() => {
    const items = filteredRows ?? [];
    return {
      total: items.length,
      positive: items.filter((r) => r.type === "positive").length,
      negative: items.filter((r) => r.type === "negative").length,
      pending: items.filter((r) => r.status === "new").length,
    };
  }, [filteredRows]);

  const selected = useMemo(
    () => filteredRows?.find((r) => r._id === selectedId) ?? null,
    [filteredRows, selectedId],
  );

  const hasActiveFilters =
    type !== "all" ||
    status !== "new" ||
    locationId !== "all" ||
    mdaId !== "all" ||
    search.trim() !== "";

  const resetFilters = () => {
    setType("all");
    setStatus("new");
    setLocationId("all");
    setMdaId("all");
    setSearch("");
  };

  const runConfirm = async () => {
    if (!selected || !confirmAction || submittingAction) return;
    setSubmittingAction(true);
    try {
      if (confirmAction === "escalate") {
        const result = await escalate({
          feedbackId: selected._id,
          title: escalateTitle.trim() || undefined,
        });
        toast.success(
          `Escalated to ${result.ticketNumber}. Tracking email scheduled.`,
        );
      } else {
        await dismiss({ feedbackId: selected._id });
        toast.success("Feedback dismissed");
      }
      setConfirmAction(null);
      setEscalateTitle("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setSubmittingAction(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
            <MessageSquareText className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
              Field Monitor Feedback
            </h1>
            <p className="mt-0.5 text-sm text-slate-600">
              Review positive and negative citizen feedback captured on-site.
              Escalate negative entries to ReportGov tickets when follow-up is
              needed.
            </p>
          </div>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Showing
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {filteredRows === undefined ? "—" : stats.total}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
            Awaiting Review
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-900">
            {filteredRows === undefined ? "—" : stats.pending}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
            Positive
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-900">
            {filteredRows === undefined ? "—" : stats.positive}
          </p>
        </div>
        <div className="rounded-2xl border border-rose-200/80 bg-rose-50/40 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wide text-rose-800">
            Negative
          </p>
          <p className="mt-1 text-2xl font-bold text-rose-900">
            {filteredRows === undefined ? "—" : stats.negative}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="space-y-1.5 lg:col-span-2">
            <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Search
            </Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Citizen name, email, or feedback text…"
                className="h-10 rounded-xl border-slate-200 pl-9 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Feedback Type
            </Label>
            <Select
              value={type}
              onValueChange={(v) => setType(v as FeedbackType)}
            >
              <SelectTrigger className="h-10 rounded-xl border-slate-200">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="positive">Positive</SelectItem>
                <SelectItem value="negative">Negative</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Status
            </Label>
            <Select
              value={status}
              onValueChange={(v) => setStatus(v as FeedbackStatus)}
            >
              <SelectTrigger className="h-10 rounded-xl border-slate-200">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="new">New</SelectItem>
                <SelectItem value="escalated">Escalated</SelectItem>
                <SelectItem value="dismissed">Dismissed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Location
            </Label>
            <Select value={locationId} onValueChange={setLocationId}>
              <SelectTrigger className="h-10 rounded-xl border-slate-200">
                <SelectValue placeholder="All locations" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All locations</SelectItem>
                {locations.map((loc) => (
                  <SelectItem key={loc._id} value={loc._id}>
                    {loc.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              MDA
            </Label>
            <Select value={mdaId} onValueChange={setMdaId}>
              <SelectTrigger className="h-10 rounded-xl border-slate-200">
                <SelectValue placeholder="All MDAs" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All MDAs</SelectItem>
                {mdas
                  .filter((m) => m.name?.trim())
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((mda) => (
                    <SelectItem key={mda._id} value={mda._id}>
                      {mda.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="mt-3 flex justify-end border-t border-slate-100 pt-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetFilters}
              className="h-8 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Reset filters
            </Button>
          </div>
        )}
      </div>

      {/* Master-detail inbox */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* List pane */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-3">
            <span className="text-sm font-bold text-slate-900">
              Feedback Inbox
            </span>
            {filteredRows && (
              <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-600 border border-slate-200">
                {filteredRows.length}{" "}
                {filteredRows.length === 1 ? "entry" : "entries"}
              </span>
            )}
          </div>

          {filteredRows === undefined ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Loading field monitor feedback…
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="p-10 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <Inbox className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-800">
                No feedback entries found
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Try switching status or clearing active filters.
              </p>
            </div>
          ) : (
            <ul className="max-h-[68vh] divide-y divide-slate-100 overflow-y-auto">
              {filteredRows.map((row) => {
                const isSelected = selectedId === row._id;
                const badge = statusBadge(row.status);
                return (
                  <li key={row._id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(row._id)}
                      className={`w-full border-l-4 px-4 py-3.5 text-left transition ${
                        isSelected
                          ? "border-l-emerald-600 bg-emerald-50/50"
                          : row.type === "positive"
                            ? "border-l-transparent hover:bg-slate-50"
                            : "border-l-transparent hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            row.type === "positive"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-rose-200 bg-rose-50 text-rose-800"
                          }`}
                        >
                          {row.type === "positive" ? (
                            <ThumbsUp className="h-3 w-3" />
                          ) : (
                            <ThumbsDown className="h-3 w-3" />
                          )}
                          {row.type === "positive" ? "Positive" : "Negative"}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        <span className="ml-auto text-[11px] text-slate-500">
                          {formatDate(row.createdAt)}
                        </span>
                      </div>

                      <p className="mt-2 font-semibold text-slate-900">
                        {row.citizenName}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                        {row.description}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-slate-400" />
                          {locationName(row.locationId)}
                        </span>
                        {row.mdaId && (
                          <span className="inline-flex items-center gap-1 truncate">
                            <Building2 className="h-3 w-3 text-slate-400" />
                            {mdaName(row.mdaId)}
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Detail pane */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7 sm:p-6">
          {!selected ? (
            <div className="flex h-full min-h-[320px] flex-col items-center justify-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <MessageSquareText className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-800">
                Select a feedback entry
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Click any item from the inbox on the left to inspect citizen
                details, review the message, or escalate it to a ticket.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Detail Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        selected.type === "positive"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-rose-200 bg-rose-50 text-rose-800"
                      }`}
                    >
                      {selected.type === "positive" ? (
                        <ThumbsUp className="h-3.5 w-3.5" />
                      ) : (
                        <ThumbsDown className="h-3.5 w-3.5" />
                      )}
                      {selected.type === "positive"
                        ? "Positive Feedback"
                        : "Negative Feedback"}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusBadge(selected.status).cls}`}
                    >
                      {statusBadge(selected.status).label}
                    </span>
                  </div>
                  <h2 className="mt-2 text-lg font-bold text-slate-900">
                    {selected.citizenName}
                  </h2>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <Clock className="h-3.5 w-3.5" />
                    Captured {formatDate(selected.createdAt)}
                  </p>
                </div>

                {selected.consentGiven && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Citizen Consent Verified
                  </span>
                )}
              </div>

              {/* Metadata Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Citizen Contact
                  </p>
                  <div className="space-y-1.5 text-sm text-slate-800">
                    <p className="flex items-center gap-2 text-xs">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{selected.citizenEmail}</span>
                    </p>
                    <p className="flex items-center gap-2 text-xs">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>{selected.citizenPhone || "Not provided"}</span>
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Site & Agency
                  </p>
                  <div className="space-y-1.5 text-xs text-slate-800">
                    <p className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span className="font-medium">
                        {locationName(selected.locationId)}
                      </span>
                    </p>
                    <p className="flex items-center gap-2">
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>{mdaName(selected.mdaId)}</span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Description */}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Feedback Description
                </p>
                <div className="mt-1.5 whitespace-pre-wrap rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 text-sm leading-relaxed text-slate-800">
                  {selected.description}
                </div>
              </div>

              {/* Escalated ticket notice */}
              {selected.escalatedTicketId && (
                <div className="flex flex-col gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
                    <div>
                      <p className="text-sm font-semibold text-blue-950">
                        Escalated to ReportGov Ticket
                      </p>
                      <p className="text-xs text-blue-800/80">
                        A formal complaint ticket was created from this
                        feedback.
                      </p>
                    </div>
                  </div>
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="shrink-0 border-blue-300 bg-white text-blue-900 hover:bg-blue-100"
                  >
                    <Link href={`/admin/tickets/${selected.escalatedTicketId}`}>
                      View Ticket
                      <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
                <Button
                  type="button"
                  className="h-10 rounded-xl bg-emerald-600 px-4 font-semibold text-white hover:bg-emerald-700"
                  disabled={
                    selected.type !== "negative" ||
                    selected.status === "escalated" ||
                    !selected.mdaId
                  }
                  onClick={() => setConfirmAction("escalate")}
                >
                  <AlertTriangle className="mr-2 h-4 w-4" />
                  Escalate to Complaint
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  className="h-10 rounded-xl border-slate-200 px-4 text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                  disabled={
                    selected.status === "escalated" ||
                    selected.status === "dismissed"
                  }
                  onClick={() => setConfirmAction("dismiss")}
                >
                  <XCircle className="mr-2 h-4 w-4" />
                  Dismiss
                </Button>

                {selected.type === "negative" &&
                  !selected.mdaId &&
                  selected.status !== "escalated" && (
                    <span className="text-xs text-amber-700">
                      Cannot escalate: no MDA assigned to this feedback.
                    </span>
                  )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Dialog */}
      <Dialog
        open={confirmAction !== null}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmAction(null);
            setEscalateTitle("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirmAction === "escalate"
                ? "Escalate feedback to formal complaint?"
                : "Dismiss this feedback?"}
            </DialogTitle>
            <DialogDescription>
              {confirmAction === "escalate"
                ? "This creates a ReportGov complaint ticket assigned to the MDA, emails the citizen a tracking link, and marks this feedback as escalated."
                : "This marks the feedback as dismissed. It will no longer appear in the New queue."}
            </DialogDescription>
          </DialogHeader>
          {confirmAction === "escalate" && (
            <div className="space-y-1.5">
              <Label htmlFor="escalate-title">Ticket title (optional)</Label>
              <Input
                id="escalate-title"
                value={escalateTitle}
                onChange={(e) => setEscalateTitle(e.target.value)}
                placeholder={
                  selected
                    ? `Escalated feedback: ${selected.citizenName}`
                    : "Escalated feedback…"
                }
              />
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submittingAction}
              onClick={() => {
                setConfirmAction(null);
                setEscalateTitle("");
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={submittingAction}
              className={
                confirmAction === "escalate"
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : ""
              }
              variant={confirmAction === "dismiss" ? "destructive" : "default"}
              onClick={runConfirm}
            >
              {submittingAction ? "Processing…" : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
