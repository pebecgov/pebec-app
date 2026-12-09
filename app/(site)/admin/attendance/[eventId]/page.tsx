"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import FieldBuilder from "@/components/EventAttendance/FieldBuilder";
import GuestList from "@/components/EventAttendance/GuestList";
import GuestCsvImporter from "@/components/EventAttendance/GuestCsvImporter";
import EventSettings from "@/components/EventAttendance/EventSettings";
import EventPublicPageSettings from "@/components/EventAttendance/EventPublicPageSettings";
import EventChatWidget from "@/components/EventAttendance/EventChatWidget";
import {
  AttendanceLoadingState,
  MetricCard,
  StatusBadge,
  VipBadge,
} from "@/components/EventAttendance/AttendancePrimitives";
import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  FileSpreadsheet,
  MapPin,
  MonitorPlay,
  ScanLine,
  Settings,
  SlidersHorizontal,
  UserCheck,
  UserCog,
  Users,
} from "lucide-react";

type WorkspaceTab =
  | "fields"
  | "guests"
  | "import"
  | "settings"
  | "public-page";

export default function AttendanceEventHubPage() {
  const params = useParams();
  const eventId = params.eventId as Id<"attendanceEvents">;
  const event = useQuery(api.attendanceEvents.get, { eventId });
  const [tab, setTab] = useState<WorkspaceTab>("fields");

  if (event === undefined) {
    return (
      <div className="max-w-6xl mx-auto p-6">
        <AttendanceLoadingState label="Loading event workspace…" cards={3} />
      </div>
    );
  }

  const checkInPct =
    event.guestCount > 0
      ? Math.round((event.checkedInCount / event.guestCount) * 100)
      : 0;
  const staffCount =
    new Set([
      ...(event.checkInStaffIds ?? []),
      ...(event.stageStaffIds ?? []),
    ]).size;

  return (
    <div className="max-w-6xl mx-auto space-y-6 min-w-0">
      <div>
        <Link
          href="/admin/attendance"
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-600 shadow-sm hover:border-green-200 hover:text-green-800 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          All attendance events
        </Link>
      </div>

      {/* Hero Event Banner */}
      <div className="rounded-3xl border border-green-100 bg-gradient-to-br from-white via-green-50/40 to-emerald-50/60 p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                {event.name}
              </h1>
              <StatusBadge status={event.status} />
              {event.vipEnabled && <VipBadge size="xs" label="VIP Mode" />}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-green-700" />
                {format(new Date(event.date), "EEEE, MMM d, yyyy · h:mm a")}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-green-700" />
                {event.venue}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Button
              asChild
              variant="outline"
              className="rounded-xl bg-white border-slate-200 hover:border-green-300 hover:bg-green-50/60 hover:text-green-800 shadow-sm"
            >
              <Link href={`/admin/attendance/${eventId}/check-in`}>
                <ScanLine className="w-4 h-4 mr-2 text-green-700" />
                Check-in desk
              </Link>
            </Button>
            <Button
              asChild
              className="rounded-xl bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 text-white shadow-sm"
            >
              <Link href={`/admin/attendance/${eventId}/stage`}>
                <MonitorPlay className="w-4 h-4 mr-2" />
                Stage console
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Live Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Expected guests"
          value={event.guestCount}
          sublabel="Pre-registered & walk-ups"
          icon={<Users className="w-5 h-5" />}
          tone="sky"
        />
        <MetricCard
          label="Checked in"
          value={event.checkedInCount}
          sublabel={
            event.guestCount > 0
              ? `${checkInPct}% of expected guests`
              : "Live arrival count"
          }
          icon={<UserCheck className="w-5 h-5" />}
          tone="green"
          progress={event.guestCount > 0 ? checkInPct : undefined}
        />
        <MetricCard
          label="Active fields"
          value={event.fieldCount}
          sublabel={`${event.standardFieldCount} standard · ${event.customFieldCount} custom`}
          icon={<SlidersHorizontal className="w-5 h-5" />}
          tone="amber"
        />
        <MetricCard
          label="Assigned staff"
          value={staffCount}
          sublabel={`${event.checkInStaffIds?.length ?? 0} check-in · ${event.stageStaffIds?.length ?? 0} stage`}
          icon={<UserCog className="w-5 h-5" />}
          tone="slate"
        />
      </div>

      {/* Event Workspace Tabs */}
      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value as WorkspaceTab)}
        className="space-y-5"
      >
        <TabsList className="h-auto w-full sm:w-auto flex-wrap justify-start gap-1 p-1.5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
          <TabsTrigger
            value="fields"
            className="rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold gap-2 data-[state=active]:bg-green-700 data-[state=active]:text-white"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Fields
          </TabsTrigger>
          <TabsTrigger
            value="guests"
            className="rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold gap-2 data-[state=active]:bg-green-700 data-[state=active]:text-white"
          >
            <Users className="w-4 h-4" />
            Guests
            <span className="ml-0.5 rounded-full bg-black/10 px-1.5 py-0.5 text-[11px]">
              {event.guestCount}
            </span>
          </TabsTrigger>
          <TabsTrigger
            value="import"
            className="rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold gap-2 data-[state=active]:bg-green-700 data-[state=active]:text-white"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Import CSV
          </TabsTrigger>
          <TabsTrigger
            value="settings"
            className="rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold gap-2 data-[state=active]:bg-green-700 data-[state=active]:text-white"
          >
            <Settings className="w-4 h-4" />
            Settings
          </TabsTrigger>
          <TabsTrigger
            value="public-page"
            className="rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold gap-2 data-[state=active]:bg-green-700 data-[state=active]:text-white"
          >
            <ExternalLink className="w-4 h-4" />
            Event page
          </TabsTrigger>
        </TabsList>

        {/* Render only the active tab so tall panels cannot leave ghost height. */}
        <div className="pt-1 min-w-0">
          {tab === "fields" && (
            <FieldBuilder eventId={eventId} status={event.status} />
          )}
          {tab === "guests" && (
            <GuestList eventId={eventId} status={event.status} />
          )}
          {tab === "import" && (
            <GuestCsvImporter eventId={eventId} status={event.status} />
          )}
          {tab === "settings" && <EventSettings event={event} />}
          {tab === "public-page" && (
            <EventPublicPageSettings event={event} />
          )}
        </div>
      </Tabs>
      <EventChatWidget eventId={eventId} screen="admin" />
    </div>
  );
}
