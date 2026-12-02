"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import CheckInScreen from "@/components/EventAttendance/CheckInScreen";
import { ArrowLeft, MonitorPlay } from "lucide-react";

export default function StaffCheckInPage() {
  const params = useParams();
  const eventId = params.eventId as Id<"attendanceEvents">;
  const event = useQuery(api.attendanceEvents.get, { eventId });

  return (
    <div>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 flex items-center justify-between gap-3">
        <Link
          href="/staff/attendance"
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-600 shadow-sm hover:border-green-200 hover:text-green-800 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          My assigned events
        </Link>

        {event?.myRoles?.stage && (
          <Link
            href={`/staff/attendance/${eventId}/stage`}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:border-amber-300 hover:bg-amber-50/60 hover:text-amber-900 transition-colors"
          >
            <MonitorPlay className="w-3.5 h-3.5 text-amber-600" />
            Switch to Stage Console
          </Link>
        )}
      </div>
      <CheckInScreen eventId={eventId} />
    </div>
  );
}
