"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import StageScreen from "@/components/EventAttendance/StageScreen";
import { ArrowLeft, ScanLine } from "lucide-react";

export default function StaffStagePage() {
  const params = useParams();
  const eventId = params.eventId as Id<"attendanceEvents">;
  const event = useQuery(api.attendanceEvents.get, { eventId });

  return (
    <div>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 flex items-center justify-between gap-3">
        <Link
          href="/staff/attendance"
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-600 shadow-sm hover:border-green-200 hover:text-green-800 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          My assigned events
        </Link>

        {event?.myRoles?.checkIn && (
          <Link
            href={`/staff/attendance/${eventId}/check-in`}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:border-green-300 hover:bg-green-50/60 hover:text-green-800 transition-colors"
          >
            <ScanLine className="w-3.5 h-3.5 text-green-700" />
            Switch to Check-in Desk
          </Link>
        )}
      </div>
      <StageScreen eventId={eventId} />
    </div>
  );
}
