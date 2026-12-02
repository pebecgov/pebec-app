"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import {
  AttendanceLoadingState,
  EmptyStateCard,
  MetricCard,
  StatusBadge,
  VipBadge,
} from "@/components/EventAttendance/AttendancePrimitives";
import {
  CalendarCheck2,
  Clock,
  Layers,
  MapPin,
  MonitorPlay,
  Radio,
  ScanLine,
  Sparkles,
  UserCheck,
} from "lucide-react";

export default function StaffAttendancePage() {
  const events = useQuery(api.attendanceEvents.listAssignedToMe);

  const summary = useMemo(() => {
    const list = events ?? [];
    return {
      total: list.length,
      live: list.filter((e) => e.status === "published").length,
      checkInRoles: list.filter((e) => e.myRoles.checkIn).length,
      stageRoles: list.filter((e) => e.myRoles.stage).length,
    };
  }, [events]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Staff Hero Header */}
      <div className="rounded-3xl border border-green-100 bg-gradient-to-br from-white via-green-50/40 to-emerald-50/70 p-6 sm:p-7 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-green-600 to-green-700 text-white shadow-md">
            <CalendarCheck2 className="w-6 h-6" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-green-100/80 border border-green-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-green-800 mb-1.5">
              <Sparkles className="w-3 h-3" />
              Staff Event Operations
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Event Attendance
            </h1>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Your assigned events for front-desk guest check-in and live stage
              announcements.
            </p>
          </div>
        </div>
      </div>

      {events !== undefined && events.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Assigned events"
            value={summary.total}
            sublabel="Active & archived assignments"
            icon={<Layers className="w-5 h-5" />}
            tone="slate"
          />
          <MetricCard
            label="Live right now"
            value={summary.live}
            sublabel="Published & ready for guests"
            icon={<Radio className="w-5 h-5" />}
            tone="green"
          />
          <MetricCard
            label="Check-in desk"
            value={summary.checkInRoles}
            sublabel="Events with check-in access"
            icon={<UserCheck className="w-5 h-5" />}
            tone="sky"
          />
          <MetricCard
            label="Stage & MC"
            value={summary.stageRoles}
            sublabel="Events with stage access"
            icon={<MonitorPlay className="w-5 h-5" />}
            tone="amber"
          />
        </div>
      )}

      {events === undefined ? (
        <AttendanceLoadingState label="Loading your assigned events…" cards={3} />
      ) : events.length === 0 ? (
        <EmptyStateCard
          icon={<CalendarCheck2 className="w-6 h-6" />}
          title="No assigned events yet"
          description="When an administrator assigns you to a Check-in Desk or Stage Console in event settings, the event will appear right here."
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {events.map((event) => {
            const d = new Date(event.date);
            const pct =
              event.guestCount > 0
                ? Math.round((event.checkedInCount / event.guestCount) * 100)
                : 0;
            const isDraft = event.status === "draft";

            return (
              <div
                key={event._id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-green-200"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="flex h-13 w-13 shrink-0 flex-col items-center justify-center rounded-2xl border border-green-200/80 bg-gradient-to-b from-green-50 to-white px-3 py-1.5 text-center shadow-sm">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-green-700 leading-none">
                          {format(d, "MMM")}
                        </span>
                        <span className="text-xl font-extrabold text-slate-900 leading-tight mt-0.5">
                          {format(d, "d")}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <h2 className="font-bold text-lg text-slate-900 leading-snug">
                          {event.name}
                        </h2>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-1">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-green-600" />
                            {event.venue}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            {format(d, "EEE · h:mm a")}
                          </span>
                        </div>
                      </div>
                    </div>

                    <StatusBadge status={event.status} className="shrink-0" />
                  </div>

                  {/* Role Pills */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-slate-500">
                      Your role:
                    </span>
                    {event.myRoles.checkIn && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-green-800">
                        <ScanLine className="w-3 h-3" />
                        Check-in Desk
                      </span>
                    )}
                    {event.myRoles.stage && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                        <MonitorPlay className="w-3 h-3" />
                        Stage & MC
                      </span>
                    )}
                    {event.vipEnabled && <VipBadge size="xs" />}
                  </div>

                  {/* Live Attendance Progress */}
                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-600">
                        Live arrival progress
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {event.checkedInCount}
                        {event.guestCount > 0 ? ` / ${event.guestCount}` : ""}{" "}
                        checked in
                        {event.guestCount > 0 && (
                          <span className="text-green-700 ml-1">({pct}%)</span>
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

                {/* Action Buttons */}
                <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
                  {isDraft ? (
                    <span className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 w-full text-center">
                      Event is in draft — consoles open once an admin publishes
                      it.
                    </span>
                  ) : (
                    <>
                      {event.myRoles.checkIn && (
                        <Button
                          asChild
                          className="flex-1 rounded-xl bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 text-white shadow-sm h-10"
                        >
                          <Link href={`/staff/attendance/${event._id}/check-in`}>
                            <ScanLine className="w-4 h-4 mr-2" />
                            Open Check-in
                          </Link>
                        </Button>
                      )}
                      {event.myRoles.stage && (
                        <Button
                          asChild
                          variant={event.myRoles.checkIn ? "outline" : "default"}
                          className={
                            event.myRoles.checkIn
                              ? "flex-1 rounded-xl border-amber-300 bg-amber-50/60 text-amber-950 hover:bg-amber-100 h-10"
                              : "flex-1 rounded-xl bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 text-white shadow-sm h-10"
                          }
                        >
                          <Link href={`/staff/attendance/${event._id}/stage`}>
                            <MonitorPlay className="w-4 h-4 mr-2" />
                            Open Stage
                          </Link>
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
