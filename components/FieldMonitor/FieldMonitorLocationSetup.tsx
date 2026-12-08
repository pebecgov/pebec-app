"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

/**
 * Shown when the signed-in user cannot act as Field Monitor yet
 * (missing location and/or staff Field Monitor permission).
 */
export default function FieldMonitorLocationSetup() {
  const me = useQuery(api.users.getCurrentUsers);
  const isStaff = me?.role === "staff";
  const isAdmin = me?.role === "admin";

  return (
    <div className="mx-auto w-full max-w-lg space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-6 text-amber-950">
      <h2 className="text-lg font-semibold">Field Monitor access required</h2>
      <p className="text-sm text-amber-900/90">
        Capture is available to <strong>Staff</strong> (with Field Monitor
        access + location) or dedicated <strong>Field Monitor</strong> accounts.
        Admins assign access; they do not capture from the admin dashboard.
      </p>

      {isAdmin ? (
        <ol className="list-decimal space-y-1 pl-5 text-sm text-amber-900">
          <li>
            Create a site under{" "}
            <Link href="/admin/locations" className="font-medium text-emerald-700 underline">
              Admin → Field Monitor → Locations
            </Link>{" "}
            if needed.
          </li>
          <li>
            Open{" "}
            <Link href="/admin/users" className="font-medium text-emerald-700 underline">
              Admin → Users
            </Link>
            .
          </li>
          <li>
            Edit a <strong>Staff</strong> user → check <strong>Field Monitor capture</strong> →
            select location → Save.
          </li>
          <li>
            Or set role to <strong>Field Monitor</strong> → select location → Save
            (dedicated field app).
          </li>
        </ol>
      ) : isStaff ? (
        <p className="text-sm">
          Ask an admin to grant you <strong>Field Monitor capture</strong> and assign a
          location under Admin → Users. Then open Field Monitor from your staff sidebar.
        </p>
      ) : (
        <p className="text-sm">
          Ask an admin to set your role to Field Monitor and assign a location under
          Admin → Users.
        </p>
      )}
    </div>
  );
}
