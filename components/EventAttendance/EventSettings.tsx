"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { toast } from "sonner";
import { format } from "date-fns";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Link2,
  MapPin,
  MonitorPlay,
  RefreshCw,
  Rocket,
  Save,
  ScanLine,
  Search,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import {
  AttendanceEvent,
  EventStatus,
  STATUS_LABELS,
  getInitials,
} from "./types";
import { ConfirmActionDialog, StatusBadge } from "./AttendancePrimitives";
import { cn } from "@/lib/utils";

function toLocalInput(ts: number) {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function StaffPicker({
  label,
  description,
  icon,
  staff,
  selected,
  onChange,
  disabled,
}: {
  label: string;
  description: string;
  icon: React.ReactNode;
  staff: Array<{
    _id: Id<"users">;
    name: string;
    email: string;
    staffStream: string | null;
  }>;
  selected: Id<"users">[];
  onChange: (next: Id<"users">[]) => void;
  disabled?: boolean;
}) {
  const [query, setQuery] = useState("");
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const filteredStaff = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter((p) =>
      `${p.name} ${p.email} ${p.staffStream ?? ""}`.toLowerCase().includes(q)
    );
  }, [staff, query]);

  const toggle = (id: Id<"users">) => {
    if (disabled) return;
    if (selectedSet.has(id)) {
      onChange(selected.filter((x) => x !== id));
    } else {
      onChange([...selected, id]);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200 text-green-700 shadow-sm">
            {icon}
          </div>
          <div>
            <Label className="text-sm font-semibold text-slate-900">
              {label}
            </Label>
            <p className="text-xs text-slate-500">{description}</p>
          </div>
        </div>
        <span className="inline-flex items-center rounded-full bg-green-50 border border-green-200 px-2.5 py-0.5 text-xs font-semibold text-green-800 shrink-0">
          {selected.length} assigned
        </span>
      </div>

      {staff.length > 5 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            className="h-8 pl-8 text-xs rounded-xl bg-white border-slate-200"
            placeholder="Filter staff by name or stream…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      )}

      <div className="rounded-xl border border-slate-200/80 bg-white max-h-56 overflow-y-auto divide-y divide-slate-100">
        {filteredStaff.length === 0 ? (
          <p className="p-4 text-xs text-center text-slate-500">
            {staff.length === 0
              ? "No staff users found"
              : "No staff match that filter"}
          </p>
        ) : (
          filteredStaff.map((person) => {
            const checked = selectedSet.has(person._id);
            return (
              <button
                key={person._id}
                type="button"
                disabled={disabled}
                onClick={() => toggle(person._id)}
                className={cn(
                  "w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors",
                  disabled
                    ? "opacity-60 cursor-not-allowed"
                    : checked
                      ? "bg-green-50/60 hover:bg-green-50"
                      : "hover:bg-slate-50"
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold border",
                      checked
                        ? "bg-green-700 text-white border-green-700"
                        : "bg-slate-100 text-slate-600 border-slate-200"
                    )}
                  >
                    {getInitials(person.name)}
                  </div>
                  <div className="min-w-0">
                    <span className="block text-sm font-medium text-slate-900 truncate">
                      {person.name}
                    </span>
                    <span className="block text-xs text-slate-500 truncate">
                      {person.email}
                      {person.staffStream ? ` · ${person.staffStream}` : ""}
                    </span>
                  </div>
                </div>

                <div
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                    checked
                      ? "bg-green-700 border-green-700 text-white"
                      : "bg-white border-slate-300"
                  )}
                >
                  {checked && <Check className="w-3.5 h-3.5" />}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function EventSettings({
  event,
}: {
  event: AttendanceEvent & {
    guestCount: number;
    checkedInCount: number;
  };
}) {
  const router = useRouter();
  const staffOptions = useQuery(api.attendanceEvents.listStaffOptions);
  const update = useMutation(api.attendanceEvents.update);
  const setStatus = useMutation(api.attendanceEvents.setStatus);
  const remove = useMutation(api.attendanceEvents.remove);
  const setPublicAttendance = useMutation(api.publicAttendance.setPublicAttendance);
  const regeneratePublicToken = useMutation(
    api.publicAttendance.regeneratePublicToken
  );

  const [name, setName] = useState(event.name);
  const [venue, setVenue] = useState(event.venue);
  const [date, setDate] = useState(toLocalInput(event.date));
  const [vipEnabled, setVipEnabled] = useState(event.vipEnabled);
  const [showExpectedGuests, setShowExpectedGuests] = useState(
    event.showExpectedGuests !== false
  );
  const [publicEnabled, setPublicEnabled] = useState(
    event.publicAttendanceEnabled ?? false
  );
  const [publicToken, setPublicToken] = useState(event.publicToken ?? "");
  const [checkInStaffIds, setCheckInStaffIds] = useState<Id<"users">[]>(
    event.checkInStaffIds ?? []
  );
  const [stageStaffIds, setStageStaffIds] = useState<Id<"users">[]>(
    event.stageStaffIds ?? []
  );
  const [saving, setSaving] = useState(false);
  const [publicBusy, setPublicBusy] = useState(false);

  const [pendingStatus, setPendingStatus] = useState<EventStatus | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setName(event.name);
    setVenue(event.venue);
    setDate(toLocalInput(event.date));
    setVipEnabled(event.vipEnabled);
    setShowExpectedGuests(event.showExpectedGuests !== false);
    setPublicEnabled(event.publicAttendanceEnabled ?? false);
    setPublicToken(event.publicToken ?? "");
    setCheckInStaffIds(event.checkInStaffIds ?? []);
    setStageStaffIds(event.stageStaffIds ?? []);
  }, [event]);

  const publicLink =
    typeof window !== "undefined" && publicToken
      ? `${window.location.origin}/attend/${publicToken}`
      : publicToken
        ? `/attend/${publicToken}`
        : "";

  const handlePublicToggle = async (enabled: boolean) => {
    setPublicBusy(true);
    try {
      const res = await setPublicAttendance({
        eventId: event._id,
        enabled,
      });
      setPublicEnabled(res.enabled);
      setPublicToken(res.publicToken ?? "");
      toast.success(
        enabled
          ? "Public attendance link enabled"
          : "Public attendance link disabled"
      );
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to update public link");
    } finally {
      setPublicBusy(false);
    }
  };

  const handleCopyLink = async () => {
    if (!publicLink) return;
    try {
      await navigator.clipboard.writeText(publicLink);
      toast.success("Link copied");
    } catch {
      toast.error("Could not copy link");
    }
  };

  const handleRegenerateLink = async () => {
    if (
      !window.confirm(
        "Regenerate the public link? The old link will stop working immediately."
      )
    ) {
      return;
    }
    setPublicBusy(true);
    try {
      const res = await regeneratePublicToken({ eventId: event._id });
      setPublicToken(res.publicToken);
      toast.success("New public link generated");
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to regenerate link");
    } finally {
      setPublicBusy(false);
    }
  };

  const readOnly = event.status === "completed";

  const handleSave = async () => {
    setSaving(true);
    try {
      await update({
        eventId: event._id,
        name,
        venue,
        date: new Date(date).getTime(),
        vipEnabled,
        showExpectedGuests,
        checkInStaffIds,
        stageStaffIds,
      });
      toast.success("Settings saved");
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const confirmStatusChange = async () => {
    if (!pendingStatus) return;
    setStatusBusy(true);
    try {
      await setStatus({ eventId: event._id, status: pendingStatus });
      toast.success(`Status set to ${STATUS_LABELS[pendingStatus]}`);
      setPendingStatus(null);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to update status");
    } finally {
      setStatusBusy(false);
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await remove({ eventId: event._id });
      toast.success("Event deleted");
      router.push("/admin/attendance");
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to delete");
      setDeleting(false);
    }
  };

  const statusPrompts: Record<EventStatus, { title: string; desc: string; cta: string }> = {
    draft: {
      title: "Move event back to draft?",
      desc: "Check-in and stage consoles will pause until you publish the event again.",
      cta: "Move to draft",
    },
    published: {
      title: "Publish this event?",
      desc: "Assigned staff will immediately get access to Check-in and Stage consoles for this event.",
      cta: "Publish event",
    },
    completed: {
      title: "Mark event as completed?",
      desc: "Fields, guests, and check-ins will become read-only to preserve your official attendance record.",
      cta: "Mark completed",
    },
  };

  return (
    <div className="space-y-6 min-w-0">
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-6 items-start min-w-0">
        <div className="space-y-6 min-w-0">
          {/* Event Details Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Event details
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Created {format(new Date(event.createdAt), "MMM d, yyyy")} ·{" "}
                  {event.guestCount} guests · {event.checkedInCount} checked in
                </p>
              </div>
              <StatusBadge status={event.status} />
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">
                  Event name
                </Label>
                <div className="relative">
                  <Sparkles className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    className="pl-9 rounded-xl border-slate-200 focus-visible:ring-green-600"
                    value={name}
                    disabled={readOnly}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">
                  Venue
                </Label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    className="pl-9 rounded-xl border-slate-200 focus-visible:ring-green-600"
                    value={venue}
                    disabled={readOnly}
                    onChange={(e) => setVenue(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">
                  Date & time
                </Label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    type="datetime-local"
                    className="pl-9 rounded-xl border-slate-200 focus-visible:ring-green-600"
                    value={date}
                    disabled={readOnly}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>
              </div>

              <div
                className={cn(
                  "flex items-center justify-between rounded-2xl border px-4 py-3 transition-colors",
                  vipEnabled
                    ? "border-amber-200 bg-gradient-to-r from-amber-50/80 to-yellow-50/40"
                    : "border-slate-200 bg-slate-50/50"
                )}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-xl border",
                      vipEnabled
                        ? "bg-amber-100 text-amber-700 border-amber-200"
                        : "bg-white text-slate-400 border-slate-200"
                    )}
                  >
                    <Crown className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      VIP reception enabled
                    </p>
                    <p className="text-xs text-slate-500">
                      Enables VIP badges, filters & stage spotlight
                    </p>
                  </div>
                </div>
                <Switch
                  checked={vipEnabled}
                  disabled={readOnly}
                  onCheckedChange={setVipEnabled}
                />
              </div>

              <div
                className={cn(
                  "flex items-center justify-between rounded-2xl border px-4 py-3 transition-colors",
                  showExpectedGuests
                    ? "border-green-200 bg-gradient-to-r from-green-50/80 to-emerald-50/40"
                    : "border-slate-200 bg-slate-50/50"
                )}
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Show expected guest list
                  </p>
                  <p className="text-xs text-slate-500">
                    On when you imported named guests. Off for walk-up only
                    events that just use an organization directory.
                  </p>
                  {(event.knownOrganizations?.length ?? 0) > 0 && (
                    <p className="text-[11px] text-slate-500 mt-1">
                      {event.knownOrganizations!.length} organizations in
                      autocomplete directory
                    </p>
                  )}
                </div>
                <Switch
                  checked={showExpectedGuests}
                  disabled={readOnly}
                  onCheckedChange={setShowExpectedGuests}
                />
              </div>
            </div>
          </div>

          {/* Public attendance link */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-violet-600" />
                  Public attendance link
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Share a link so guests can submit their own attendance. The
                  form uses your field settings (Public visibility). Event must
                  be published for the link to work.
                </p>
              </div>
              <Switch
                checked={publicEnabled}
                disabled={readOnly || publicBusy}
                onCheckedChange={handlePublicToggle}
              />
            </div>

            {publicEnabled && publicToken ? (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    readOnly
                    value={publicLink}
                    className="rounded-xl border-slate-200 text-xs font-mono"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-xl shrink-0"
                    onClick={handleCopyLink}
                  >
                    <Copy className="w-4 h-4 mr-1.5" />
                    Copy
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-xl"
                    disabled={readOnly || publicBusy}
                    onClick={handleRegenerateLink}
                  >
                    <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                    Regenerate link
                  </Button>
                  {event.status !== "published" && (
                    <p className="text-xs text-amber-700 self-center">
                      Publish the event before sharing — the form only works
                      while published.
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Turn this on to generate a shareable `/attend/…` link for this
                event.
              </p>
            )}
          </div>

          {/* Lifecycle Status Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Lifecycle & publishing
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Publish when ready for staff check-in; mark completed after the
                event ends.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              {(["draft", "published", "completed"] as EventStatus[]).map(
                (stepKey, idx) => {
                  const active = event.status === stepKey;
                  const passed =
                    (event.status === "published" && idx === 0) ||
                    (event.status === "completed" && idx < 2);
                  return (
                    <div
                      key={stepKey}
                      className={cn(
                        "rounded-xl border px-2 py-2.5 text-xs font-semibold transition-colors",
                        active
                          ? "border-green-300 bg-green-50 text-green-800 shadow-sm"
                          : passed
                            ? "border-green-100 bg-green-50/40 text-green-700"
                            : "border-slate-200/70 bg-slate-50 text-slate-400"
                      )}
                    >
                      {idx + 1}. {STATUS_LABELS[stepKey]}
                    </div>
                  );
                }
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {event.status !== "draft" && event.status !== "completed" && (
                <Button
                  variant="outline"
                  className="rounded-xl"
                  onClick={() => setPendingStatus("draft")}
                >
                  Move to draft
                </Button>
              )}
              {event.status === "draft" && (
                <Button
                  className="rounded-xl bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 text-white shadow-sm"
                  onClick={() => setPendingStatus("published")}
                >
                  <Rocket className="w-4 h-4 mr-2" />
                  Publish event
                </Button>
              )}
              {event.status === "published" && (
                <Button
                  variant="outline"
                  className="rounded-xl border-sky-200 text-sky-800 hover:bg-sky-50"
                  onClick={() => setPendingStatus("completed")}
                >
                  <CheckCircle2 className="w-4 h-4 mr-2" />
                  Mark completed
                </Button>
              )}
            </div>
          </div>

          {event.status === "draft" && (
            <div className="rounded-2xl border border-rose-200/80 bg-rose-50/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-rose-950">
                    Delete draft event
                  </p>
                  <p className="text-xs text-rose-700/80 mt-0.5">
                    Permanently removes this draft, its custom fields, and
                    imported guests.
                  </p>
                </div>
              </div>
              <Button
                variant="destructive"
                className="rounded-xl shrink-0"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Delete event
              </Button>
            </div>
          )}
        </div>

        {/* Staff Assignments Card */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-5 min-w-0">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-green-50 border border-green-100 text-green-700">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Staff assignments
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Assigned staff see this event in their Event Attendance sidebar
                with only the permissions you grant.
              </p>
            </div>
          </div>

          {staffOptions === undefined ? (
            <p className="text-sm text-slate-500 py-4">Loading staff list…</p>
          ) : (
            <div className="space-y-4">
              <StaffPicker
                label="Check-in desk staff"
                description="Can search, add walk-ups, and check in guests"
                icon={<ScanLine className="w-4 h-4" />}
                staff={staffOptions}
                selected={checkInStaffIds}
                onChange={setCheckInStaffIds}
                disabled={readOnly}
              />
              <StaffPicker
                label="Stage & MC staff"
                description="Can view live arrivals and announce guests on stage"
                icon={<MonitorPlay className="w-4 h-4" />}
                staff={staffOptions}
                selected={stageStaffIds}
                onChange={setStageStaffIds}
                disabled={readOnly}
              />
            </div>
          )}

          {!readOnly && (
            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <Button
                className="rounded-xl bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 text-white shadow-sm px-6"
                onClick={handleSave}
                disabled={saving}
              >
                <Save className="w-4 h-4 mr-2" />
                {saving ? "Saving…" : "Save settings & staff"}
              </Button>
            </div>
          )}
        </div>
      </div>

      <ConfirmActionDialog
        open={!!pendingStatus}
        onOpenChange={(open) => {
          if (!open) setPendingStatus(null);
        }}
        title={pendingStatus ? statusPrompts[pendingStatus].title : ""}
        description={pendingStatus ? statusPrompts[pendingStatus].desc : ""}
        confirmLabel={pendingStatus ? statusPrompts[pendingStatus].cta : "Confirm"}
        busy={statusBusy}
        onConfirm={confirmStatusChange}
      />

      <ConfirmActionDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this attendance event?"
        description="This permanently removes the event along with all fields, guests, and attendance logs. This cannot be undone."
        confirmLabel="Delete permanently"
        destructive
        busy={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
