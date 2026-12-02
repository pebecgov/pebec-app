"use client";

import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import Link from "next/link";
import { format } from "date-fns";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import CreateEventDialog from "@/components/EventAttendance/CreateEventDialog";
import { EventStatus } from "@/components/EventAttendance/types";
import {
  AttendanceLoadingState,
  EmptyStateCard,
  MetricCard,
  StatusBadge,
  VipBadge,
} from "@/components/EventAttendance/AttendancePrimitives";
import {
  ArrowRight,
  CalendarCheck2,
  Clock,
  Layers,
  MapPin,
  MonitorPlay,
  Radio,
  ScanLine,
  Search,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

export default function AttendanceEventsPage() {
  const events = useQuery(api.attendanceEvents.list);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<EventStatus | "all">("all");

  const stats = useMemo(() => {
    const list = events ?? [];
    return {
      total: list.length,
      published: list.filter((e) => e.status === "published").length,
      draft: list.filter((e) => e.status === "draft").length,
      completed: list.filter((e) => e.status === "completed").length,
      totalGuests: list.reduce((acc, e) => acc + e.guestCount, 0),
      totalCheckedIn: list.reduce((acc, e) => acc + e.checkedInCount, 0),
    };
  }, [events]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (
      events?.filter((event) => {
        const matchesSearch =
          !q ||
          event.name.toLowerCase().includes(q) ||
          event.venue.toLowerCase().includes(q);
        const matchesStatus =
          statusFilter === "all" || event.status === statusFilter;
        return matchesSearch && matchesStatus;
      }) ?? []
    );
  }, [events, search, statusFilter]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-green-100 bg-gradient-to-br from-white via-green-50/40 to-emerald-50/70 p-6 sm:p-7 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-green-600 to-green-700 text-white shadow-md">
              <CalendarCheck2 className="w-6 h-6" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-green-100/80 border border-green-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-green-800 mb-1.5">
                <Sparkles className="w-3 h-3" />
                Attendance & Stage Suite
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Event Attendance
              </h1>
              <p className="text-sm text-slate-600 mt-1 max-w-2xl">
                Design custom guest check-in forms, import guest lists, assign
                desk & stage staff, and track live arrivals in real time.
              </p>
            </div>
          </div>
          <div className="shrink-0">
            <CreateEventDialog />
          </div>
        </div>
      </div>

      {/* Summary KPIs */}
      {events !== undefined && events.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Total events"
            value={stats.total}
            sublabel={`${stats.draft} draft · ${stats.completed} completed`}
            icon={<Layers className="w-5 h-5" />}
            tone="slate"
          />
          <MetricCard
            label="Live events"
            value={stats.published}
            sublabel="Open for check-in & stage"
            icon={<Radio className="w-5 h-5" />}
            tone="green"
          />
          <MetricCard
            label="Expected guests"
            value={stats.totalGuests}
            sublabel="Across all attendance events"
            icon={<Users className="w-5 h-5" />}
            tone="sky"
          />
          <MetricCard
            label="Total checked in"
            value={stats.totalCheckedIn}
            sublabel={
              stats.totalGuests > 0
                ? `${Math.round((stats.totalCheckedIn / stats.totalGuests) * 100)}% overall attendance`
                : "Walk-ins & pre-registered"
            }
            icon={<UserCheck className="w-5 h-5" />}
            tone="amber"
            progress={
              stats.totalGuests > 0
                ? Math.round((stats.totalCheckedIn / stats.totalGuests) * 100)
                : undefined
            }
          />
        </div>
      )}

      {/* Search & Status Filter Pills */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="Search events or venues…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 rounded-xl bg-white border-slate-200 focus-visible:ring-green-600"
          />
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-sm">
          {(
            [
              ["all", "All", stats.total],
              ["published", "Published", stats.published],
              ["draft", "Draft", stats.draft],
              ["completed", "Completed", stats.completed],
            ] as const
          ).map(([val, label, count]) => (
            <button
              key={val}
              type="button"
              onClick={() => setStatusFilter(val)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all",
                statusFilter === val
                  ? "bg-green-700 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              )}
            >
              <span>{label}</span>
              {events !== undefined && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px]",
                    statusFilter === val
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-slate-500"
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Events List / Cards */}
      {events === undefined ? (
        <AttendanceLoadingState label="Loading attendance events…" cards={6} />
      ) : filtered.length === 0 ? (
        <EmptyStateCard
          icon={<CalendarCheck2 className="w-6 h-6" />}
          title={
            search || statusFilter !== "all"
              ? "No events match your filter"
              : "No attendance events yet"
          }
          description={
            search || statusFilter !== "all"
              ? "Try clearing your search or choosing a different status tab."
              : "Create your first draft event, customize guest fields, optionally import a CSV, and assign staff for check-in and stage."
          }
          action={
            !search && statusFilter === "all" ? (
              <CreateEventDialog triggerLabel="Create first event" />
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((event) => {
            const d = new Date(event.date);
            const pct =
              event.guestCount > 0
                ? Math.round((event.checkedInCount / event.guestCount) * 100)
                : 0;
            return (
              <div
                key={event._id}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-green-200"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {/* Cute Calendar Leaf Badge */}
                      <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl border border-green-200/80 bg-gradient-to-b from-green-50 to-white text-center shadow-sm">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-green-700 leading-none">
                          {format(d, "MMM")}
                        </span>
                        <span className="text-lg font-extrabold text-slate-900 leading-tight mt-0.5">
                          {format(d, "d")}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <Link
                          href={`/admin/attendance/${event._id}`}
                          className="font-bold text-base text-slate-900 group-hover:text-green-700 transition-colors line-clamp-1"
                        >
                          {event.name}
                        </Link>
                        <p className="inline-flex items-center gap-1 text-xs text-slate-500 mt-1 max-w-full">
                          <MapPin className="w-3.5 h-3.5 text-green-600 shrink-0" />
                          <span className="truncate">{event.venue}</span>
                        </p>
                      </div>
                    </div>

                    <StatusBadge status={event.status} className="shrink-0" />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100/80 px-2.5 py-1 font-medium text-slate-600">
                      <Clock className="w-3 h-3 text-slate-400" />
                      {format(d, "EEE · h:mm a")}
                    </span>
                    <span className="inline-flex items-center rounded-full bg-slate-100/80 px-2.5 py-1 font-medium text-slate-600">
                      {event.standardFieldCount} std
                      {event.customFieldCount > 0
                        ? ` + ${event.customFieldCount} custom`
                        : ""}{" "}
                      fields
                    </span>
                    {event.vipEnabled && <VipBadge size="xs" />}
                  </div>

                  {/* Attendance Progress */}
                  <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-600">
                        Checked in
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {event.checkedInCount}
                        {event.guestCount > 0 ? ` / ${event.guestCount}` : ""}{" "}
                        {event.guestCount > 0 && (
                          <span className="font-semibold text-green-700">
                            ({pct}%)
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-green-600 to-emerald-500 transition-all duration-500"
                        style={{
                          width: `${
                            event.guestCount > 0
                              ? Math.min(100, pct)
                              : event.checkedInCount > 0
                                ? 100
                                : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {event.status !== "draft" && (
                      <>
                        <Button
                          asChild
                          size="sm"
                          variant="outline"
                          className="h-8 rounded-xl px-2.5 text-xs border-slate-200 hover:border-green-300 hover:bg-green-50/50 hover:text-green-800"
                        >
                          <Link
                            href={`/admin/attendance/${event._id}/check-in`}
                          >
                            <ScanLine className="w-3.5 h-3.5 mr-1" />
                            Check-in
                          </Link>
                        </Button>
                        <Button
                          asChild
                          size="sm"
                          variant="outline"
                          className="h-8 rounded-xl px-2.5 text-xs border-slate-200 hover:border-amber-300 hover:bg-amber-50/50 hover:text-amber-900"
                        >
                          <Link href={`/admin/attendance/${event._id}/stage`}>
                            <MonitorPlay className="w-3.5 h-3.5 mr-1" />
                            Stage
                          </Link>
                        </Button>
                      </>
                    )}
                  </div>

                  <Button
                    asChild
                    size="sm"
                    className="h-8 rounded-xl bg-green-700 hover:bg-green-800 text-white px-3 text-xs font-semibold shadow-sm ml-auto"
                  >
                    <Link href={`/admin/attendance/${event._id}`}>
                      Manage
                      <ArrowRight className="w-3.5 h-3.5 ml-1" />
                    </Link>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
