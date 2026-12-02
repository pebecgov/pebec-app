"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { format } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  CheckCircle2,
  Clock,
  Crown,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import GuestFormFields, {
  emptyGuestForm,
  GuestFormState,
} from "./GuestFormFields";
import {
  AttendanceLoadingState,
  ConfirmActionDialog,
  EmptyStateCard,
  GuestAvatar,
  VipBadge,
} from "./AttendancePrimitives";
import { EventGuest, EventStatus } from "./types";
import { cn } from "@/lib/utils";

type CheckInFilter = "all" | "checked_in" | "pending";

export default function GuestList({
  eventId,
  status,
}: {
  eventId: Id<"attendanceEvents">;
  status: EventStatus;
}) {
  const [search, setSearch] = useState("");
  const [vipOnly, setVipOnly] = useState(false);
  const [checkInFilter, setCheckInFilter] = useState<CheckInFilter>("all");

  const guests = useQuery(api.eventGuests.listByEvent, {
    eventId,
    search: search || undefined,
    vipOnly: vipOnly || undefined,
  });
  const fields = useQuery(api.eventFields.listByEvent, { eventId });
  const createGuest = useMutation(api.eventGuests.create);
  const updateGuest = useMutation(api.eventGuests.update);
  const removeGuest = useMutation(api.eventGuests.remove);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<EventGuest | null>(null);
  const [form, setForm] = useState<GuestFormState>(emptyGuestForm([]));
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<EventGuest | null>(null);
  const [deleting, setDeleting] = useState(false);

  const enabledFields = useMemo(
    () => (fields ?? []).filter((f) => f.enabled),
    [fields]
  );
  const readOnly = status === "completed";

  const visibleGuests = useMemo(() => {
    if (!guests) return [];
    if (checkInFilter === "all") return guests;
    if (checkInFilter === "checked_in") return guests.filter((g) => !!g.attendance);
    return guests.filter((g) => !g.attendance);
  }, [guests, checkInFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyGuestForm(enabledFields));
    setDialogOpen(true);
  };

  const openEdit = (guest: EventGuest) => {
    setEditing(guest);
    const custom: Record<string, string> = {};
    const raw = (guest.customValues ?? {}) as Record<string, unknown>;
    for (const [k, v] of Object.entries(raw)) {
      custom[k] = String(v ?? "");
    }
    setForm({
      name: guest.name,
      organization: guest.organization ?? "",
      email: guest.email ?? "",
      vip: guest.vip,
      customValues: custom,
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (editing) {
        await updateGuest({
          guestId: editing._id,
          name: form.name,
          organization: form.organization || undefined,
          email: form.email || undefined,
          vip: form.vip,
          customValues: form.customValues,
        });
        toast.success("Guest updated");
      } else {
        await createGuest({
          eventId,
          name: form.name,
          organization: form.organization || undefined,
          email: form.email || undefined,
          vip: form.vip,
          customValues: form.customValues,
          source: "manual",
        });
        toast.success("Guest added");
      }
      setDialogOpen(false);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to save guest");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await removeGuest({ guestId: deleteTarget._id });
      toast.success("Guest removed");
      setDeleteTarget(null);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to remove guest");
    } finally {
      setDeleting(false);
    }
  };

  const sourceBadge = (source: string) => {
    const cls =
      source === "csv"
        ? "bg-sky-50 text-sky-700 border-sky-200"
        : source === "walkup"
          ? "bg-amber-50 text-amber-800 border-amber-200"
          : "bg-slate-100 text-slate-700 border-slate-200";
    const label =
      source === "csv" ? "CSV" : source === "walkup" ? "Walk-up" : "Manual";
    return (
      <span
        className={cn(
          "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
          cls
        )}
      >
        {label}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm flex flex-col sm:flex-row gap-4 sm:items-center justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold text-slate-900">Guest directory</h2>
            {guests !== undefined && (
              <span className="inline-flex items-center rounded-full bg-green-50 border border-green-200/80 px-2.5 py-0.5 text-xs font-semibold text-green-800">
                {guests.length} {guests.length === 1 ? "guest" : "guests"}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500">
            Pre-register expected guests manually or review CSV & walk-up arrivals
          </p>
        </div>
        {!readOnly && (
          <Button
            onClick={openCreate}
            className="rounded-xl bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 text-white shadow-sm shrink-0"
          >
            <Plus className="w-4 h-4 mr-2" />
            Add guest
          </Button>
        )}
      </div>

      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            className="pl-10 rounded-xl bg-white border-slate-200 focus-visible:ring-green-600"
            placeholder="Search by name, organization, or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
            {(
              [
                ["all", "All"],
                ["checked_in", "Checked in"],
                ["pending", "Pending"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setCheckInFilter(val)}
                className={cn(
                  "rounded-lg px-3 py-1 text-xs font-semibold transition-all",
                  checkInFilter === val
                    ? "bg-green-700 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => setVipOnly((v) => !v)}
            className={cn(
              "rounded-xl transition-all",
              vipOnly
                ? "border-amber-300 bg-gradient-to-r from-amber-50 to-yellow-50 text-amber-900 shadow-sm hover:bg-amber-100"
                : "bg-white text-slate-700"
            )}
          >
            <Crown
              className={cn(
                "w-3.5 h-3.5 mr-1.5",
                vipOnly ? "text-amber-600 fill-amber-400/40" : "text-slate-400"
              )}
            />
            VIP only
          </Button>
        </div>
      </div>

      {guests === undefined ? (
        <AttendanceLoadingState label="Loading guests…" cards={3} />
      ) : visibleGuests.length === 0 ? (
        <EmptyStateCard
          icon={<Users className="w-6 h-6" />}
          title={
            search || vipOnly || checkInFilter !== "all"
              ? "No matching guests"
              : "No guests registered yet"
          }
          description={
            search || vipOnly || checkInFilter !== "all"
              ? "Try clearing your search or status filter to see everyone on the list."
              : "Import a CSV spreadsheet or add guests manually. Check-in staff can also register walk-ups on the spot."
          }
          action={
            !readOnly && !search && !vipOnly && checkInFilter === "all" ? (
              <Button
                onClick={openCreate}
                className="rounded-xl bg-green-700 hover:bg-green-800 text-white"
              >
                <UserPlus className="w-4 h-4 mr-2" />
                Add first guest
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-50/80">
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-xs font-semibold text-slate-600">
                  Guest
                </TableHead>
                <TableHead className="text-xs font-semibold text-slate-600">
                  Organization
                </TableHead>
                <TableHead className="text-xs font-semibold text-slate-600">
                  Tier
                </TableHead>
                <TableHead className="text-xs font-semibold text-slate-600">
                  Source
                </TableHead>
                <TableHead className="text-xs font-semibold text-slate-600">
                  Check-in
                </TableHead>
                <TableHead className="text-right text-xs font-semibold text-slate-600">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleGuests.map((guest) => (
                <TableRow
                  key={guest._id}
                  className="hover:bg-green-50/30 transition-colors"
                >
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <GuestAvatar name={guest.name} vip={guest.vip} size="sm" />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">
                          {guest.name}
                        </p>
                        {guest.email && (
                          <p className="text-xs text-slate-500 truncate">
                            {guest.email}
                          </p>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-slate-700">
                    {guest.organization || (
                      <span className="text-slate-400">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {guest.vip ? (
                      <VipBadge size="xs" />
                    ) : (
                      <span className="text-xs text-slate-400">Standard</span>
                    )}
                  </TableCell>
                  <TableCell>{sourceBadge(guest.source)}</TableCell>
                  <TableCell>
                    {guest.attendance ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 border border-green-200/80 px-2.5 py-0.5 text-xs font-medium text-green-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-green-600" />
                        {format(
                          new Date(guest.attendance.checkedInAt),
                          "MMM d · h:mm a"
                        )}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200/80 px-2.5 py-0.5 text-xs font-medium text-slate-500">
                        <Clock className="w-3 h-3" />
                        Pending
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="rounded-xl text-slate-600 hover:text-green-700 hover:bg-green-50 h-8 px-2.5"
                        onClick={() => openEdit(guest)}
                      >
                        <Pencil className="w-3.5 h-3.5 mr-1" />
                        Edit
                      </Button>
                      {!readOnly && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 h-8 w-8"
                          onClick={() => setDeleteTarget(guest)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border-slate-200 p-0">
          <div className="bg-gradient-to-br from-green-50 via-emerald-50/50 to-white px-6 pt-6 pb-4 border-b border-green-100/80">
            <DialogHeader className="text-left">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-green-700 text-white shadow-sm">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <DialogTitle className="text-lg font-bold text-slate-900">
                    {editing ? "Edit guest details" : "Add guest"}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-slate-500 mt-0.5">
                    {editing
                      ? "Update guest information for this event"
                      : "Pre-register a guest for fast check-in"}
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>
          </div>

          <div className="px-6 py-5">
            <GuestFormFields
              fields={enabledFields}
              values={form}
              onChange={setForm}
              visibilityKey="admin"
            />
          </div>

          <DialogFooter className="bg-slate-50/70 border-t border-slate-100 px-6 py-4 gap-2 sm:gap-2">
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => setDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              className="rounded-xl bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 text-white shadow-sm"
              disabled={saving || readOnly}
              onClick={handleSave}
            >
              {saving ? "Saving…" : editing ? "Save changes" : "Add guest"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Remove ${deleteTarget?.name ?? "guest"}?`}
        description="This removes the guest from the event list and clears any attendance record for them."
        confirmLabel="Remove guest"
        destructive
        busy={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
