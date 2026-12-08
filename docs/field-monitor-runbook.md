# Field Monitor runbook (Kano pilot)

Operational guide for the one-location Field Monitor pilot at **Kano International Airport**.

## Create a location

1. Sign in as an **admin**.
2. Open **Admin → Locations** (or the Field Monitor locations admin page).
3. Create:
   - **Name:** `Kano International Airport`
   - **State:** `Kano`
   - **Type:** `airport`
   - **Active:** yes
4. Confirm an audit log entry `location.created` appears under category **Location**.

Do not assign monitors to inactive locations.

## Assign a Field Monitor

1. Open **Admin → Users**.
2. Select the user → set role to **Field Monitor**.
3. Choose the location (**Kano International Airport**). Location is required for this role.
4. Confirm both Clerk public metadata (`role: field_monitor`) and Convex `users.role` / `users.locationId` are updated (middleware reads Clerk).
5. Expect audit events:
   - `user.role_changed`
   - `user.location_changed` (when location is set or changed)

## What monitors see

After login, Field Monitors land on `/field_monitor` (capture).

They can:

- Capture **complaint**, **positive**, or **negative** feedback for a citizen (consent required).
- View **their own** submission history only (`getMyEntries`).
- Work offline: drafts queue locally and sync when online.

They cannot:

- Open `/admin` or other role dashboards (middleware redirect to `/`).
- See another monitor’s entries.
- Escalate or dismiss feedback (admin/staff only).

Complaints create ReportGov tickets (`source: field_monitor`) with a tracking token; citizens get an email with `/track/[token]`. Positive/negative entries go to `citizen_feedback` for admin review.

## Escalate or dismiss feedback

1. Sign in as **admin** (or staff with the feedback admin UI).
2. Open the Field Monitor feedback review screen.
3. For **negative** feedback with an MDA assigned:
   - **Escalate** → creates a ticket, emails the citizen a tracking link, marks feedback `escalated`. Audits as `field_monitor.feedback_escalated`. Escalating twice is rejected.
   - **Dismiss** → marks `dismissed`. Audits as `field_monitor.feedback_dismissed`. Escalated items cannot be dismissed.

## Reassign a monitor to another state / location

1. Ensure the destination location exists and is **active**.
2. Admin → Users → select the Field Monitor → change **location** (keep role `field_monitor`).
3. Confirm `user.location_changed` in audit logs.
4. New captures use the new location; historical entries keep their original `locationId`.

To remove Field Monitor access, change the role away from `field_monitor` (clears `locationId`). Expect `user.role_changed` (and `user.location_changed` if location cleared).

## Kano pilot checklist

- [ ] Location **Kano International Airport** created and active.
- [ ] Assign **1–3** Field Monitors; verify each can open `/field_monitor` only.
- [ ] Each monitor submits at least one complaint, one positive, and one negative (with consent).
- [ ] Citizen confirmation emails arrive (complaint tracking link; feedback acknowledgements).
- [ ] Open `/track/[token]` for a complaint: status visible; **no** email/phone/internal notes.
- [ ] Admin sees FM complaints in ticket triage (`source: field_monitor`).
- [ ] Admin escalates one negative feedback; second escalate fails; dismiss works on a non-escalated item.
- [ ] Offline: capture with network off, go online, confirm queue sync and no duplicate `clientId` rows.
- [ ] Audit log filters: category **Field Monitor** / **Location** / **User** show entry created, escalate/dismiss, anomaly (if triggered), role/location changes.
- [ ] End of day: spot-check unusual volume / repeated citizen contact flags (`field_monitor.anomaly_flagged`).

## Rate limits (ops note)

- Public tracking views / comments are rate-limited per token.
- Each monitor is capped at **60** `submitEntry` creates per hour (after dedupe). Soft anomaly audit at **30**/hour or **3** recent repeats of the same citizen contact.

## Offline navigation

- Soft Next.js navigations need the network (RSC). While offline, sidebar links do a **full page load** so the service worker can serve precached Capture / Entries / Pending HTML.
- Service worker is **disabled in `yarn dev`**. Test offline multi-page nav with a production build (`yarn build && yarn start`) after visiting each FM page once online.
- Capture caches profile + MDA names in `localStorage` after the first online load so the form still works offline.

## Offline queue & sign-out

- Every queued capture stores the monitor’s Convex `users._id` (`monitorUserId`).
- Sync only submits entries owned by the currently signed-in monitor.
- If another Field Monitor signs in on the same browser/device, foreign entries appear as **Locked — other monitor** on Pending and are never submitted under the new session.
- Legacy queue rows without `monitorUserId` are treated as locked for everyone until cleared from the device.
- Sign-out does **not** delete the IndexedDB queue. The original monitor must sign back in on that device to flush their pending captures. Do not share Field Monitor devices across monitors without clearing site data between shifts if isolation is required.
