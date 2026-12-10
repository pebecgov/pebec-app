"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { format } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Crown,
  Edit3,
  Loader2,
  Lock,
  MapPin,
  Megaphone,
  MonitorPlay,
  Plus,
  Save,
  Search,
  Sparkles,
  StickyNote,
} from "lucide-react";
import {
  AttendanceLoadingState,
  EmptyStateCard,
  GuestAvatar,
  StatusBadge,
  VipBadge,
} from "./AttendancePrimitives";
import { cn } from "@/lib/utils";
import EventChatWidget from "./EventChatWidget";

function formatTime12(time: string) {
  if (!time) return "";
  const [h, m] = time.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return time;
  const date = new Date();
  date.setHours(h, m, 0, 0);
  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function formatTimeRange(from: string, to?: string | null) {
  const start = formatTime12(from);
  const end = to ? formatTime12(to) : "";
  if (start && end) return `${start} – ${end}`;
  return start || end;
}

type StageAgendaItem = {
  id: string;
  time: string;
  timeTo?: string;
  title: string;
  detail: string;
  stageNote?: string;
};

function StageAgendaItemCard({
  item,
  eventId,
  readOnly,
}: {
  item: StageAgendaItem;
  eventId: Id<"attendanceEvents">;
  readOnly: boolean;
}) {
  const saveStageNote = useMutation(api.publicEventPage.saveAgendaStageNote);
  const hasNote = Boolean(item.stageNote?.trim());
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.stageNote ?? "");
  const [saving, setSaving] = useState(false);

  const timeLabel = formatTimeRange(item.time, item.timeTo);

  const startEditing = () => {
    setDraft(item.stageNote ?? "");
    setEditing(true);
    setExpanded(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveStageNote({
        eventId,
        agendaItemId: item.id,
        note: draft,
      });
      setEditing(false);
      setExpanded(Boolean(draft.trim()));
      toast.success(draft.trim() ? "Stage note saved" : "Stage note cleared");
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to save note");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-sm space-y-3">
      <div className="space-y-1">
        {timeLabel ? (
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-800">
            <Clock className="w-3 h-3" />
            {timeLabel}
          </span>
        ) : null}
        <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
          {item.title}
        </h3>
        {item.detail ? (
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            {item.detail}
          </p>
        ) : null}
      </div>

      <div className="pt-2 border-t border-slate-100 space-y-2.5">
        {!editing ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {hasNote ? (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="inline-flex items-center gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 hover:bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors"
              >
                <StickyNote className="w-3.5 h-3.5 text-amber-600" />
                {expanded ? "Hide stage note" : "Show stage note"}
                {expanded ? (
                  <ChevronUp className="w-3.5 h-3.5 text-amber-700" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-amber-700" />
                )}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                <Lock className="w-3 h-3" />
                Stage &amp; Admin note
              </span>
            )}

            {!readOnly && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-xl text-xs"
                onClick={startEditing}
              >
                {hasNote ? (
                  <>
                    <Edit3 className="w-3.5 h-3.5 mr-1.5" />
                    Edit note
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5 mr-1.5" />
                    Add note
                  </>
                )}
              </Button>
            )}
          </div>
        ) : null}

        {!editing && hasNote && expanded && (
          <div className="rounded-xl border border-amber-200/70 bg-amber-50/40 p-3.5 sm:p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800/80">
              <Lock className="w-3 h-3" />
              Private note (Stage &amp; Admin only)
            </div>
            <p className="whitespace-pre-wrap break-words text-sm sm:text-base leading-relaxed text-slate-800">
              {item.stageNote}
            </p>
          </div>
        )}

        {editing && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                <Lock className="w-3.5 h-3.5 text-amber-600" />
                Stage note (only Stage &amp; Admin can see this)
              </span>
            </div>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={5}
              placeholder="Write your note here… Press Return / Enter for a new line."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white px-3.5 py-2.5 text-sm sm:text-base leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-green-600/30 focus:border-green-600 resize-y min-h-[120px]"
            />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl"
                disabled={saving}
                onClick={() => {
                  setEditing(false);
                  setDraft(item.stageNote ?? "");
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                className="rounded-xl bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 text-white"
                disabled={saving}
                onClick={handleSave}
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5 mr-1.5" />
                )}
                {saving ? "Saving…" : "Save note"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function StageScreen({
  eventId,
}: {
  eventId: Id<"attendanceEvents">;
}) {
  const event = useQuery(api.attendanceEvents.get, { eventId });
  const fields = useQuery(api.eventFields.listByEvent, { eventId });
  const [vipOnly, setVipOnly] = useState(true);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"waiting" | "announced" | "agenda">("waiting");
  const [busyId, setBusyId] = useState<string | null>(null);

  const filterVip =
    event?.vipEnabled && vipOnly ? true : undefined;
  const waitingRows = useQuery(api.eventAttendance.listByEvent, {
    eventId,
    vipOnly: filterVip,
    stageStatus: "waiting",
  });
  const announcedRows = useQuery(api.eventAttendance.listByEvent, {
    eventId,
    vipOnly: filterVip,
    stageStatus: "called",
  });
  const announceGuest = useMutation(api.eventAttendance.announceGuest);

  const stageFields = useMemo(
    () =>
      (fields ?? [])
        .filter((f) => f.enabled && f.visibility.stage)
        .sort((a, b) => a.displayOrder - b.displayOrder),
    [fields]
  );

  const handleAnnounce = async (
    attendanceId: Id<"eventAttendance">,
    name: string
  ) => {
    setBusyId(attendanceId);
    try {
      await announceGuest({ attendanceId });
      toast.success(`${name} announced`);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to announce");
    } finally {
      setBusyId(null);
    }
  };

  const guestFieldValue = (
    guest: {
      name: string;
      organization?: string;
      email?: string;
      vip: boolean;
      customValues?: any;
    },
    key: string
  ) => {
    if (key === "name") return guest.name;
    if (key === "organization") return guest.organization || "—";
    if (key === "email") return guest.email || "—";
    if (key === "vip") return guest.vip ? "Yes" : "No";
    const custom = (guest.customValues ?? {}) as Record<string, unknown>;
    const field = stageFields.find((f) => f.key === key);
    const raw = custom[key];
    if (raw == null || raw === "") return "—";
    if (field?.type === "dropdown") {
      const opt = field.options?.find((o) => o.id === raw);
      return opt?.label ?? String(raw);
    }
    if (field?.type === "checkbox") {
      return raw === true || raw === "true" || raw === "yes" ? "Yes" : "No";
    }
    return String(raw);
  };

  const filterRows = (rows: typeof waitingRows) => {
    if (!rows) return rows;
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      `${row.guest.name} ${row.guest.organization ?? ""} ${row.guest.email ?? ""}`
        .toLowerCase()
        .includes(q)
    );
  };

  if (event === undefined) {
    return (
      <div className="max-w-5xl mx-auto p-6">
        <AttendanceLoadingState label="Opening stage console…" cards={3} />
      </div>
    );
  }

  const filteredWaiting = filterRows(waitingRows);
  const filteredAnnounced = filterRows(announcedRows);
  const agendaItems = event.agendaItems ?? [];
  const filteredAgenda = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return agendaItems;
    return agendaItems.filter((item) =>
      `${item.title} ${item.detail} ${item.stageNote ?? ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [agendaItems, search]);

  const renderList = (
    rows: typeof waitingRows,
    mode: "waiting" | "announced"
  ) => {
    if (rows === undefined) {
      return <AttendanceLoadingState label="Loading stage queue…" cards={2} />;
    }
    if (rows.length === 0) {
      return (
        <EmptyStateCard
          tone={vipOnly ? "amber" : "green"}
          icon={
            mode === "waiting" ? (
              <Megaphone className="w-6 h-6" />
            ) : (
              <Sparkles className="w-6 h-6" />
            )
          }
          title={
            search
              ? "No matching guests in this list"
              : mode === "waiting"
                ? "No guests waiting"
                : "No guests announced yet"
          }
          description={
            search
              ? "Clear search to see everyone in this list."
              : mode === "waiting"
                ? "Checked-in guests show up here until you announce them."
                : "Guests you announce move here."
          }
        />
      );
    }

    const displayFields = stageFields.filter(
      (f) => f.key !== "name" && f.key !== "vip"
    );

    return (
      <div className="space-y-3">
        {rows.map((row) => (
          <div
            key={row._id}
            className={cn(
              "rounded-2xl border p-5 transition-all duration-200",
              row.guest.vip
                ? "border-amber-300/90 bg-gradient-to-br from-amber-50/90 via-white to-yellow-50/40 shadow-sm hover:shadow-md"
                : "border-slate-200/80 bg-white shadow-sm hover:border-green-200 hover:shadow-md"
            )}
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <GuestAvatar
                  name={row.guest.name}
                  vip={row.guest.vip}
                  size="lg"
                />
                <div className="space-y-2.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-lg font-bold text-slate-900 leading-tight">
                      {row.guest.name}
                    </p>
                    {row.guest.vip && <VipBadge />}
                  </div>

                  {displayFields.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {displayFields.map((field) => {
                        const val = guestFieldValue(row.guest, field.key);
                        return (
                          <div
                            key={field._id}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/90 px-2.5 py-1 text-xs"
                          >
                            <span className="text-slate-400 font-medium">
                              {field.label}:
                            </span>
                            <span className="font-semibold text-slate-800">
                              {val}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    {row.checkedInByName === "Public form" ||
                    row.checkedInByName === "Unknown"
                      ? `Checked in at ${format(new Date(row.checkedInAt), "h:mm a")}`
                      : `Checked in at ${format(new Date(row.checkedInAt), "h:mm a")} by ${row.checkedInByName}`}
                  </p>
                </div>
              </div>

              {mode === "waiting" && (
                <Button
                  className="h-11 px-5 rounded-xl bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 text-white font-semibold shadow-sm hover:shadow transition-all shrink-0"
                  disabled={
                    busyId === row._id || event.status === "completed"
                  }
                  onClick={() => handleAnnounce(row._id, row.guest.name)}
                >
                  <Megaphone className="w-4 h-4 mr-2" />
                  {busyId === row._id ? "…" : "Done"}
                </Button>
              )}

              {mode === "announced" && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50 px-3.5 py-1.5 text-xs font-semibold text-green-800 shrink-0 self-start md:self-center">
                  <CheckCircle2 className="w-4 h-4 text-green-600" />
                  Done
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pb-10 pt-3 space-y-6">
      {/* Stage Hero Header */}
      <div className="rounded-2xl border border-green-100 bg-gradient-to-br from-white via-green-50/40 to-amber-50/40 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-green-700 to-green-800 text-white shadow-sm">
              <MonitorPlay className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                  Stage
                </h1>
                <StatusBadge status={event.status} />
              </div>
              <p className="text-sm font-medium text-green-800 mt-0.5">
                {event.name}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 mt-1.5">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-green-600" />
                  {format(new Date(event.date), "EEE, MMM d · h:mm a")}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-green-600" />
                  {event.venue}
                </span>
              </div>
            </div>
          </div>

          {event.vipEnabled && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setVipOnly((v) => !v)}
              className={cn(
                "rounded-xl h-10 px-4 font-semibold transition-all shrink-0",
                vipOnly
                  ? "border-amber-300 bg-gradient-to-r from-amber-100 via-yellow-50 to-amber-50 text-amber-950 shadow-sm hover:from-amber-200/80"
                  : "bg-white text-slate-700 hover:border-amber-200"
              )}
            >
              <Crown
                className={cn(
                  "w-4 h-4 mr-2",
                  vipOnly
                    ? "text-amber-600 fill-amber-400/50"
                    : "text-slate-400"
                )}
              />
              {vipOnly ? "VIP only" : "All guests"}
            </Button>
          )}
        </div>
      </div>

      {/* Tabs & Search Toolbar */}
      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as "waiting" | "announced" | "agenda")}
        className="space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <TabsList className="h-auto p-1.5 rounded-2xl bg-white border border-slate-200/80 shadow-sm self-start flex-wrap">
            <TabsTrigger
              value="waiting"
              className="rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold data-[state=active]:bg-green-700 data-[state=active]:text-white"
            >
              Waiting
              {waitingRows ? ` (${waitingRows.length})` : ""}
            </TabsTrigger>
            <TabsTrigger
              value="announced"
              className="rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold data-[state=active]:bg-green-700 data-[state=active]:text-white"
            >
              Announced
              {announcedRows ? ` (${announcedRows.length})` : ""}
            </TabsTrigger>
            <TabsTrigger
              value="agenda"
              className="rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold data-[state=active]:bg-green-700 data-[state=active]:text-white"
            >
              Agenda
              {agendaItems.length > 0 ? ` (${agendaItems.length})` : ""}
            </TabsTrigger>
          </TabsList>

          <div className="relative sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              className="pl-10 rounded-xl bg-white border-slate-200 focus-visible:ring-green-600"
              placeholder={
                tab === "agenda"
                  ? "Search agenda or notes…"
                  : "Search guest or organization…"
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <TabsContent value="waiting" className="pt-1">
          {renderList(filteredWaiting, "waiting")}
        </TabsContent>
        <TabsContent value="announced" className="pt-1">
          {renderList(filteredAnnounced, "announced")}
        </TabsContent>
        <TabsContent value="agenda" className="pt-1">
          {filteredAgenda.length === 0 ? (
            <EmptyStateCard
              tone="green"
              icon={<ClipboardList className="w-6 h-6" />}
              title={
                search
                  ? "No matching agenda items"
                  : "No agenda added yet"
              }
              description={
                search
                  ? "Clear search to see the full event agenda."
                  : "Once an admin adds agenda items for this event, they will appear here with private stage notes."
              }
            />
          ) : (
            <div className="space-y-3">
              {filteredAgenda.map((item) => (
                <StageAgendaItemCard
                  key={item.id}
                  item={item}
                  eventId={eventId}
                  readOnly={event.status === "completed"}
                />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <EventChatWidget eventId={eventId} screen="stage" />
    </div>
  );
}
