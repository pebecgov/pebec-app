# PEBEC Portal — Repository Audit (Field Monitor prep)

**Date:** 2026-12-05  
**Scope:** Read-only investigation. No code, packages, or migrations were changed.  
**Stack:** Next.js `^15.5.7` (App Router), React 19, Convex `^1.18.2`, Clerk `@clerk/nextjs` `^6.11.0`, Tailwind, SendGrid, WhatsApp/Meta.

---

## 1. Executive summary

Pebek/PEBEC is a large Next.js App Router + Convex multi-role portal with Clerk auth. Roles live in **both** Clerk `publicMetadata` (middleware/routing) and Convex `users.role` (API permissions); admin role changes dual-write. Report Gov complaints are the `tickets` table (`open` → `in_progress` → `resolved`/`closed`), with MDA assignment, citizen comments, WhatsApp channel, and BFA scoring hooks. Guest submission **still exists** in code (`/reportgov-guest`, `UserTicketForm guestMode`) even though product intent favors signed-in users for follow-up. There is **no** Field Monitor role, airport/location assignment model, proxy-submission metadata, positive/negative feedback entry type, tracking-token links, sidebar-only Field Monitor shell, or offline/PWA stack. Adding the role will touch many duplicated role unions (schema, Convex validators, middleware, Header×2, admin UI, formatters). Closest reuse: `createTicket`/`UserTicketForm`, SendGrid confirmation emails, status checker, and the deputies/mda layout pattern.

---

## 2. Architecture overview

### Folder layout

| Path | Purpose |
|------|---------|
| `app/(site)/` | App Router pages; single route group `(site)` |
| `app/api/` | Route handlers (`contact`, `whatsapp/webhook`) |
| `components/` | UI modules (~178); role sidebars, Report Gov, tickets, admin |
| `convex/` | Schema + queries/mutations/actions/crons/WhatsApp |
| `lib/` | Shared helpers (PDF, scoring, formatters, states, access) |
| `hooks/` | Thin (`use-toast`, `useStateRankings`) |
| `middleware.ts` | Clerk route guards |
| `global.d.ts` | `Roles`, `StaffStream`, JWT claims typing |
| `public/` | Static assets; `workers/excelParser.js` (not a service worker) |
| `prisma/` | Legacy stub; **not** the live data layer |
| `markdown/docs/` | Leftover template MDX (not product docs) |

**No `pages/` directory** — App Router only. Path alias `@/*` → repo root (`tsconfig.json`).

### Routing and layouts

- Root chrome: `app/(site)/layout.tsx` — `ClerkProvider` + `ConvexProviderWithClerk`; shows marketing `Header`/`Footer` unless path is in `isHiddenPath` (admin, mda, staff, reform_champion, deputies, magistrates, state_governor, president, vice_president, saber_agent, world_bank, dmo, attend, event).
- Role dashboards: each role has its own `app/(site)/<role>/layout.tsx` that hard-imports a sidebar (copy-pasted shell: sidebar open/close + sticky header). Best clean patterns: `app/(site)/deputies/layout.tsx`, `app/(site)/mda/layout.tsx`.
- Public Report Gov surfaces: `/reportgov`, `/reportgov-guest`, `/reportgov-check-status`, `/reportgov-ng`, `/reportgov-options`.

### Conventions

- Components: PascalCase folders (`Admin/`, `MDATickets/`, `UserTicketForm/`).
- Convex files: camelCase / snake_case mix (`tickets.ts`, `mda_scoring.ts`).
- Roles: snake_case string literals (`reform_champion`, `state_governor`).
- Auth in Convex: `getCurrentUser` / `getCurrentUserOrThrow` / `getCurrentUserOrNull` in `convex/users.ts` (no `getAuthUserId` helper name).
- Client role helpers: `lib/useUserRole.ts` → Convex; Header often reads Clerk `publicMetadata` instead.

---

## 3. Auth and roles

### Clerk integration

| Piece | Location |
|-------|----------|
| Middleware | `middleware.ts` — `clerkMiddleware`; reads `sessionClaims.metadata.role` and `.staffStream` |
| Providers | `app/(site)/layout.tsx` — `ClerkProvider` + `ConvexProviderWithClerk` |
| JWT typing | `global.d.ts` — `CustomJwtSessionClaims.metadata.{ role, staffStream, primaryEmail }` |
| Convex auth | `convex/auth.config.ts` — Clerk JWT issuer (`CLERK_JWT_ISSUER_DOMAIN`) |
| Webhook | `convex/http.ts` — `POST /clerk-users-webhook` (Svix + `CLERK_WEBHOOK_SECRET`); `user.created`/`updated` → `internal.users.upsertFromClerk`; `user.deleted` → `deleteFromClerk` |

**Important:** `upsertFromClerk` does **not** sync Clerk role into Convex. New users default `role: "user"`; existing Convex role is preserved. Correctness depends on admin dual-write.

### Where roles are stored

| Store | Fields | Used by |
|-------|--------|---------|
| Clerk `publicMetadata` | `role`, `staffStream` (via `setRole` in `app/(site)/admin/users/action.ts`) | Middleware; much of Header/UI |
| Convex `users` | `role`, `staffStream`, `permissions`, `mdaId`, `mdaName`, `state`, `roleRequest`, `roleApprovalHistory` | All Convex authorization |

`privateMetadata` is not used for roles.

### Enforcement layers

1. **Middleware** (`middleware.ts`): Clerk JWT role → route allow/deny.
2. **Client**: Clerk `publicMetadata` and/or Convex `getCurrentUsers` / `useUserRole`; sidebars filter by role/`permissions`/`staffStream`.
3. **Convex**: `getCurrentUserOrThrow` + inline `user.role` allowlists.

### Role | access | where enforced

| Role | Access | Enforced |
|------|--------|----------|
| `user` | `/user`, `/feedback`, `/reportgov`; create tickets; role-request form | Middleware; ticket create optional auth |
| `admin` | Full `/admin/*`; role changes; scoring; audit log | Middleware; Convex admin checks; `setRole` requires admin |
| `staff` | `/staff/*` **and** `/admin/*` (middleware); UI gated by `staffStream` + `permissions` | Middleware; StaffSidebar; some Convex allowlists include `staff` |
| `mda` | `/mda/*` (tickets, letters, meetings, reports, profile) | Middleware; tickets by `mdaId`; labeled “ReportGov Agent” in admin UI |
| `reform_champion` | `/reform_champion/*` | Middleware; BFA reports; MDA via `mdaId` |
| `saber_agent` | `/saber_agent/*` | Middleware; state-scoped DLI |
| `deputies` | `/deputies/*` (UI “Sheriff”) | Middleware; state assignment |
| `magistrates` | `/magistrates/*` | Middleware; state assignment |
| `state_governor` | `/state_governor/*` | Middleware; state-scoped |
| `president` | `/president/*` | Middleware; privileged ticket views with admin/staff/VP |
| `vice_president` | `/vice_president/*` | Same pattern as president |
| `world_bank` | `/world_bank/*` (+ letters) | Middleware; restricted to WB/DMO routes |
| `ngf` | Forced to `/world_bank` (+ `/dmo`); **no** letter routes | Middleware |
| `dmo` | `/world_bank` + `/dmo` | Middleware |
| `federal` | Matcher `/federal` in middleware | **No** `app/(site)/federal` pages found — legacy/unused |

**Staff streams** (not top-level roles): `regulatory`, `innovation`, `judiciary`, `communications`, `investments`, `receptionist`, `account`, `auditor`, `sub_national`, `logistics` (`global.d.ts` `StaffStream`). Permission maps live in `convex/users.ts` `updateUserRoleInConvex` and are duplicated in `app/(site)/admin/users/users.tsx`.

**Orphan path roles:** `app/(site)/account`, `/auditor`, `/receptionist`, `/sub_national` exist but are **not** first-class middleware role matchers; layouts incorrectly reuse Magistrates/Subnational sidebars; dedicated StaffDashboard sidebars are orphaned (0 imports).

### Admin role management (where to add location selector)

**UI:** `app/(site)/admin/users/users.tsx` — “Edit Role” dialog → `handleSave`:

1. `setRole(formData)` — server action (`action.ts`) updates Clerk `publicMetadata.role` / `staffStream`.
2. `updateUserRoleInConvex` — Convex mutation sets `role`, `staffStream`, `permissions`, and `state` for state roles.
3. MDA assign/remove: `assignUserToMDA` / `removeUserFromMDA` when role is `mda` or `reform_champion`.

**Existing conditional selectors in the same dialog:**

- Staff stream when `selectedRole === "staff"`.
- Nigerian **state** select when role is `state_governor` | `saber_agent` | `magistrates` | `deputies` (lines ~528+).
- MDA select when role is `mda` | `reform_champion`.

**Field Monitor location selector** should mirror the state pattern: show when role is `field_monitor`, persist via an extended `updateUserRoleInConvex` (and Clerk metadata if middleware needs it).

### Places that must change when adding a role (non-exhaustive but high-signal)

1. `global.d.ts` — `Roles`
2. `convex/schema.ts` — `users.role` and other role unions (`report_templates`, `submitted_reports`, `letters`, `saber_materials`, …)
3. `convex/users.ts` — `setUserRole`, `updateUserRoleInConvex`, role-request allowlists
4. `middleware.ts` — matcher + redirect
5. `app/(site)/layout.tsx` — `isHiddenPath`
6. New `app/(site)/field_monitor/**` + sidebar component
7. `components/Header/index.tsx`, `components/Header/mobileMenu.tsx` — `dashboardLink` / labels (**bug:** reads `publicMetadata.stream` instead of `staffStream`)
8. `lib/formatters.ts` — `formatRole`
9. `app/(site)/admin/users/users.tsx` — filter + Edit Role `SelectItem`s + conditional location UI
10. Materials/reports filters: `EditMaterialsRolesModal.tsx`, report template/upload components, MessageBadge chips
11. Ticket allowlists in `convex/tickets.ts` if FM needs privileged views (likely not for triage — complaints enter as normal tickets)

---

## 4. Convex schema

Source of truth: `convex/schema.ts` (~1911 lines). Below focuses on fields/indexes relevant to Field Monitor; other domains are summarized.

### Identity & MDA

**`users`** — email, clerkUserId, names, phone, state, address, business, industry, role (15 literals), jobTitle, roleRequest, mdaId, mdaName, permissions[], staffStream, ecConfirmed, roleApprovalHistory, searchText.  
Indexes: `byClerkUserId`, `byRole`, `byMdaId`, `byState`, `byEmail`; search `search_users`.

**`mdas`** — name, description, email, phone, assignedUsers[], createdAt. Index: `byName`.

### Tickets / Report Gov

**`tickets`** — title, description, ticketNumber (`REP-DDMMYY-NNN`), status (`open`|`in_progress`|`resolved`|`closed`), createdBy→users, assignedMDA→mdas, assignedAgent→users, fullName, email, phoneNumber, incidentDate, location?, state, address, supportingDocuments[]→`_storage`, resolutionNote, firstResponseAt, reassignedAt, lastCreatorReminderSentAt, AI routing fields, source (`web`|`whatsapp`), whatsappPhone, businessName, resolvedByAdmin.  
Indexes: `byUser`, `byMDA`, `byStatus`, `byTicketNumber`, `byWhatsappPhone`, `byCreatedAt`.

**`ticket_comments`** — content, ticketId, authorId?, clerkUserId?, authorName/image, fileIds[], notifyWhatsApp?. Index: `byTicket`.

**`ticket_internal_notes`** — MDA/admin private notes. Indexes: `byTicket`, `byAuthor`.

**WhatsApp:** `whatsapp_sessions`, `whatsapp_inbound_messages`, `whatsapp_outbound` (kinds: status, needs_info, rate_limited, skipped_policy).

**`images`**, **`uploaded_files`** — storage metadata.

**No tracking-token field** on tickets.

### Feedback (separate from tickets)

**`feedback`** — fullName, email, message, status (pending/viewed/replied/acknowledged/in_progress/resolved + legacy unread/read), userId?, source?. Indexes: `byCreatedAt`, `byStatus`, `byEmail`.  
This is general portal feedback (`convex/feedback.ts`), **not** structured positive/negative citizen feedback with escalation to complaints.

### Notifications & audit

**`notifications`** — userId, optional FKs (ticket/meeting/task/post/…), message, isRead, type, actionUrl, DLI metadata. Indexes: `byUser`, `byUserAndIsRead`, `byType`, `byTicket`, `byUserAndTicket`, …

**`audit_logs`** — admin-viewable; helper `convex/utils/auditLog.ts`; covers role changes, some leave/task/score events — **not** ticket CRUD generally.

### Scoring / Report Gov performance (abbreviated)

`mda_scoring_history` (includes `reportGovernanceResolutionScore`), `mda_scorecard_entries`, `mda_reportgov_data`, plus SLA/mystery/transparency/etc. period tables, `scoring_configurations`, `efficiency_periods`, `state_scores`, public score caches.

### Other domains (present, low relevance to FM)

Posts/comments, messaging, RSVP events, workshops, tasks/fuel/leave, letters, DLI/SABER/DMO, company assets, newsletters, calendar, attendance (`attendanceEvents`, `eventFields`, `eventGuests`, `eventAttendance` with **venue** string + public tokens), contact_messages, access_codes, excelData, tracker_presence.

### Auth helper pattern

`convex/users.ts`: `getCurrentUser`, `getCurrentUserOrThrow`, `getCurrentUserOrNull`, `isAdmin`. Validators: Convex `v.union(v.literal(...))` duplicated per mutation args.

### Ticket API (domain grouping) — `convex/tickets.ts` + related

| Domain | Functions |
|--------|-----------|
| Create | `createTicket`, shared `createTicketRecord` |
| Status / assign | `updateTicketStatus` (admin\|mda), `assignTicketMDA` (admin), `assignTicketAgent` (admin), `cancelTicket`, `reopenTicket` |
| Queries | `getUserTickets`, `getAllTickets`, `getTicketById` (**no auth**), `getTicketsByMda`, `getFilteredTickets`, `getPublicTicketByReference`, various stats |
| Storage | `generateUploadUrl`, `getStorageUrl`, `saveUploadedFile` |
| Comments | `ticket_comments.addTicketComment`, `getTicketComments`, `editTicketComment`, `deleteTicketComment` (**no auth**), WhatsApp wrappers in `whatsapp/cloud.ts` |
| Internal notes | `internal_notes.*` (mda\|admin\|staff; MDA scoped) |
| Feedback | `feedback.submitFeedback`, list/update/reply (admin/staff via `requireAdminOrStaff`) |
| Email | `sendgridMail.ts`, `sendEmail.ts`, `email.ts` |
| Reminders | overdue cron in `crons.ts` → ticket reminder mutations |

---

## 5. Key flows (with file paths)

### A. Report Gov submission (citizen)

1. Entry: marketing `/reportgov-ng` → options modal `app/(site)/reportgov-options/page.tsx` (Guest vs Sign-in vs Status checker).
2. Signed-in portal: `app/(site)/reportgov/[[...rest]]/page.tsx` — tabs: report (`UserTicketForm`), feedback (`FeedbackForm`), status (`UserOpenTickets`), profile. Incomplete profile forces dialog via `users.updateUserProfile`.
3. Guest path (**still live**): `app/(site)/reportgov-guest/page.tsx` → `ReportGovGuestForm` → `UserTicketForm` with `guestMode`.
4. Form (`components/UserTicketForm/index.tsx`): multi-step — personal (name, email[+guest verification], phone 11 digits, state), MDA name, title + rich description + incidentDate, optional files. Validation via `isStepValid`. **No complaint category taxonomy** — MDA selection is the axis.
5. Mutation: `api.tickets.createTicket` → `createTicketRecord` (`convex/tickets.ts`) — resolves MDA name via `convex/lib/resolveMda.ts`, generates `ticketNumber`, creates guest user if unauthenticated, status `open`, in-app notifications to admins + MDA users.
6. Confirmation: modal with ticket number; client-side SendGrid emails to citizen/admins/MDA from the form.

**Note vs product context:** Guest submission was described as deliberately removed for MDA follow-up. In this codebase it remains reachable and functional, with UI warnings that guests cannot see agent responses or add info.

### B. Complaint lifecycle

```
create → open → (MDA/admin) in_progress → resolved | closed
              ↑________ reopen / admin transfer can reopen closed _______|
```

| Transition | Who | Code |
|------------|-----|------|
| Create → open | Citizen (auth/guest) / WhatsApp | `createTicket` / `createTicketRecord` |
| Status change | admin or mda | `updateTicketStatus` — resolutionNote required for resolved/closed; sets `firstResponseAt` |
| Transfer MDA | admin | `assignTicketMDA` (may reopen closed) |
| Assign agent | admin | `assignTicketAgent` |
| Cancel / reopen | authenticated (weak checks) | `cancelTicket` / `reopenTicket` |

Triage UIs: `components/AdminTickets/index.tsx`, `components/MDATickets/index.tsx`, staff/admin/mda ticket detail pages under `app/(site)/{admin,mda,staff}/tickets/`.

72h SLA uses weekend-skipping logic from `reassignedAt ?? createdAt`; overdue reminders via `crons.ts`.

### C. MDA info requests → complainant response

1. MDA/staff posts citizen-facing comment: `components/TicketsComments.tsx` → `ticket_comments.addTicketComment` (optional `notifyWhatsApp`).
2. In-app `new_comment` notification + email to creator/MDA; WhatsApp `needs_info` if phone + flag (`whatsapp/cloud.ts` `addTicketCommentAndNotify`).
3. Internal notes stay in `ticket_internal_notes` (`components/TicketInternalNotes*.tsx`) — not citizen-visible.
4. Complainant replies:
   - Signed-in: `/user/tickets/[ticketId]` or `/reportgov/tickets/[ticketId]` with comment UI.
   - WhatsApp: follow-up session steps → `saveWhatsAppCitizenComment`.
   - Guest web: **no** comments UI on guest detail; status-only.

### D. Tracking

| Mechanism | Details |
|-----------|---------|
| Auth portal | List via `getUserTickets` → detail by Convex id |
| Public | `getPublicTicketByReference(ticketNumber, email\|phone)` — `app/(site)/reportgov-check-status/page.tsx` → `/reportgov-guest/tickets/[ticketId]` |
| Token link | **Does not exist** |
| Weakness | `getTicketById` returns full ticket + comments **with no auth**; knowing Convex id is enough |

Confirmation emails do not currently include a deep tracking URL with a secret token (good insertion point for Field Monitor).

---

## 6. Reusable pieces for Field Monitor

| Piece | Why reusable |
|-------|----------------|
| `api.tickets.createTicket` / `createTicketRecord` | Already supports unauthenticated + optional `source`; can be extended for proxy (`submittedBy`, `source: "field_monitor"`) |
| `components/UserTicketForm` | Field set, MDA picker, uploads, confirmation; wrap or fork for proxy capture |
| `components/file-uploader.tsx` + `tickets.generateUploadUrl` | Attachment pipeline (client 50MB limit) |
| `components/AdminTickets` / MDA triage | Complaints already enter shared triage once created as `tickets` |
| SendGrid path in form + `updateTicketStatus` emails | Pattern for tracking-link email |
| `reportgov-check-status` + `getPublicTicketByReference` | Interim tracking without new token model |
| Deputies/MDA layout shell | Template for sidebar-only role chrome |
| Admin users dialog state/MDA conditionals | Pattern for location selector when role = field_monitor |
| Attendance public tokens (`attendanceEvents.publicToken`) | Pattern reference for secure public links (different domain) |
| WhatsApp needs_info | Optional citizen notify channel if phone captured |

---

## 7. Gaps (must be built)

1. **`field_monitor` role** across types, schema unions, middleware, Header, admin UI, formatters.
2. **Location / airport model** — no airports/offices table; only free-text `tickets.location`, `users.state`, event `venue`.
3. **User↔location assignment** (+ admin reassignment UX).
4. **Proxy submission metadata** — e.g. `submittedByFieldMonitorId`, citizen contact vs `createdBy`, entry type.
5. **Positive / negative feedback entry types** — existing `feedback` table is unrelated portal feedback; no escalation-to-complaint path.
6. **Escalation** negative feedback → ticket (mutation + UI + audit).
7. **Tracking token / secure public link** (or product decision to keep ticketNumber+email/phone).
8. **Tracking-link email** content + server-side send on proxy create (client-only emails can fail offline).
9. **Field Monitor route tree + sidebar-only layout** (no footer; land on capture).
10. **Offline queue** — no service worker, manifest, IndexedDB, or sync layer.
11. **Auth hardening** for any new public tracking endpoints (existing `getTicketById` gap).
12. **Product decision on guest Report Gov** — code still allows guests; FM design should not assume guests are gone.

---

## 8. Integration plan (ordered)

Exact files/areas to touch for Field Monitor. Do not treat as implementation—planning only.

### Phase 0 — Product decisions (blockers)

- Role name slug (`field_monitor` vs staff stream).
- Location master list (airports table vs free-text vs MDA-linked).
- Whether proxy tickets use FM user as `createdBy` or a synthetic/citizen user.
- Tracking: token URL vs existing ticketNumber+contact.
- Offline: PWA vs “queue when online only” vs background sync.

### Phase 1 — Role + location data model

1. `global.d.ts` — add role to `Roles`.
2. `convex/schema.ts` — `users.role` union; add `locationId` / `assignedLocation` on users **or** new `locations` / `airports` table + index; optional ticket fields: `source` extend (`field_monitor`), `submittedBy`, `entryType`, `trackingToken`.
3. `convex/users.ts` — extend `setUserRole`, `updateUserRoleInConvex`, role-request allowlists if applicable; location assign/reassign mutations; auth helper `requireFieldMonitor`.
4. Seed or admin CRUD for locations (new Convex module + admin page under `app/(site)/admin/...`).

### Phase 2 — Admin assignment UI

5. `app/(site)/admin/users/users.tsx` — SelectItem for Field Monitor; show location selector when role selected (mirror state select ~line 528).
6. `app/(site)/admin/users/action.ts` — include any Clerk metadata needed for middleware (role; optionally location id if JWT used).
7. `components/Admin/ApprovalList.tsx` / internal-requests if FM is requestable.

### Phase 3 — Auth routing + chrome

8. `middleware.ts` — `isFieldMonitorRoute` + role gate; post-login landing `/field_monitor`.
9. `app/(site)/layout.tsx` — add `/field_monitor` to `isHiddenPath` (hides Header **and** Footer).
10. `components/Header/index.tsx` + `mobileMenu.tsx` — dashboard link + label; fix `stream` vs `staffStream` while touching.
11. `lib/formatters.ts` — display name.

### Phase 4 — Sidebar-only app shell + capture UI

12. `app/(site)/field_monitor/layout.tsx` — copy deputies/mda shell; no footer.
13. `components/FieldMonitor/FieldMonitorSidebar.tsx` — capture, history, profile/settings.
14. `app/(site)/field_monitor/page.tsx` — default **capture** screen.
15. Capture form: adapt `UserTicketForm` or new `FieldMonitorCaptureForm` calling extended create mutation; entry type switch: complaint | positive | negative.

### Phase 5 — Entry types, triage, escalation

16. Complaints → existing `createTicketRecord` with FM metadata; ensure they appear in Admin/MDA triage unchanged.
17. Positive/negative feedback → new table **or** carefully extended `feedback` with type + location + escalatedTicketId; **do not** overload unrelated Report Gov feedback UX without product OK.
18. Escalation mutation: negative feedback → `createTicketRecord` + link back; optional admin/FM UI.
19. `components/AdminTickets` / filters if FM source should be visible.

### Phase 6 — Tracking links + notifications

20. If tokens: schema field + `getTicketByToken` query with authz; public page e.g. `app/(site)/track/[token]/page.tsx`.
21. Else: reuse `getPublicTicketByReference` + email instructions.
22. Send tracking email server-side from create path (`convex/sendgridMail.ts` / `sendEmail.ts`) — more reliable than client-only form emails for offline sync flush.
23. Optionally fix status-update CTA in `updateTicketStatus` (currently points at dashboard path using ticket number).

### Phase 7 — Offline queue

24. Add PWA/manifest + service worker strategy compatible with Next 15 App Router (e.g. `@ducanh2912/next-pwa` or custom SW); keep Clerk/Convex network-first.
25. IndexedDB (or similar) draft queue for captures + file blobs; flush mutations when online.
26. UI: queued/synced/failed states on capture screen.
27. `next.config.js` — SW integration; keep middleware public for SW/manifest (matcher already excludes `webmanifest`).

### Phase 8 — Hardening

28. Lock down `getTicketById` / `deleteTicketComment` / weak ticket mutations.
29. Audit log events for FM create/escalate/reassign.
30. Rate limits on public tracking + create-from-sync endpoints.

---

## 9. Risks and open questions

### Risks

- **Dual role source of truth** (Clerk vs Convex) can diverge; webhook does not sync role.
- **Many duplicated role unions** — missing one causes assign failures or chrome leaks.
- **Staff can enter `/admin/*` via middleware** — permissions are unevenly enforced server-side.
- **Guest path still live** — conflicts with “signed-in required for follow-up” narrative; FM proxy may reintroduce similar gaps if citizen has no account.
- **`getTicketById` unauthenticated** — IDOR risk for complaint PII.
- **Client-only confirmation emails** — fail silently if network drops; bad fit for offline-first FM.
- **Build quality gates disabled** (`typescript.ignoreBuildErrors`, `eslint.ignoreDuringBuilds` in `next.config.js`) — regressions ship easily.
- **No automated tests** — high regression risk for role/middleware changes.
- **Header `publicMetadata.stream` vs `staffStream`** — staff dashboard links may break.
- **`federal` / orphan role routes** — pattern of incomplete role rollouts already exists.

### Open questions

1. Is Field Monitor a top-level role or a `staff` stream?
2. Who owns the ticket as `createdBy` when FM captures for a citizen without an account?
3. Should negative feedback enter MDA triage only after escalation, or immediately as a ticket?
4. Are airports a fixed admin-managed catalog, or free-text with later normalization?
5. Must tracking work without email/phone match (pure secret link)?
6. Offline: required for v1, or “degraded online-only” acceptable?
7. Will guest Report Gov be removed before/alongside FM work?
8. Should FM see only their location’s submissions, or all?

---

## 10. Security observations

| Finding | Severity | Evidence |
|---------|----------|----------|
| `getTicketById` has no auth | High | `convex/tickets.ts` `getTicketById` |
| `deleteTicketComment` has no auth | High | `convex/ticket_comments.ts` |
| Guest/ticket create open to unauthenticated callers | Medium (by design for WhatsApp/guest) | `createTicketRecord` |
| Staff allowed on all `/admin` routes in middleware | Medium | `middleware.ts` lines 61–64 |
| Contact message admin ops reportedly lacking role checks | Medium | `convex/contact_messages.ts` (inspect before reuse) |
| Upload MIME/size only client-side (50MB in `file-uploader.tsx`) | Medium | Server `generateUploadUrl` does not re-validate |
| Role dual-write can leave Clerk/Convex inconsistent | Medium | Webhook vs `setRole` + `updateUserRoleInConvex` |
| Public ticket detail by Convex id after status check | Medium | Guest ticket pages + unauth `getTicketById` |
| No global API rate limit | Low–Medium | Only WhatsApp outbound + contact daily cap |
| Audit logging incomplete for tickets | Low–Medium | `audit_logs` usage patterns |
| `ignoreBuildErrors` / no tests | Process risk | `next.config.js`, package scripts |

**Env vars observed** (names only, from `.env.local`):  
`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_JWT_ISSUER_DOMAIN`, `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOYMENT`, `SENDGRID_API_KEY`, `SENDGRID_FROM_EMAIL`, `RESEND_API_KEY`, `GOOGLE_GENAI_API_KEY`, `META_ACCESS_TOKEN`, `PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `MESSAGE_ENCRYPTION_SECRET`, `PEBEC_SECRET_TOKEN`, `APPROVAL_ADMIN_EMAILS`, `NEXT_PUBLIC_APPROVAL_ADMIN_EMAILS`, `SABER_EXTRA_CC_EMAILS`.  
No `.env.example` in repo (README claim is stale). `CLERK_WEBHOOK_SECRET` is referenced in code; confirm it is set in deployment env even if absent from local file listing.

---

## 10 most important things before implementation

1. **Roles are dual-sourced** — always update Clerk (`setRole`) and Convex (`updateUserRoleInConvex`); middleware will not see Convex-only changes.
2. **Expect ~15 role literals already**, not ~8 — adding `field_monitor` means a wide sweep of unions and UI selects.
3. **Complaints = `tickets`** — route FM complaints into `createTicketRecord` so existing MDA/admin triage and BFA Report Gov scoring keep working.
4. **Guest Report Gov is still in the repo** — do not assume it was removed; design FM follow-up carefully if citizens remain unsigned-in.
5. **No airport/location entity exists** — you are introducing new domain data, not plugging into `users.state` alone.
6. **No positive/negative feedback product** — the `feedback` table is a different feature; escalation will be greenfield.
7. **Tracking today is ticketNumber + email/phone**, not tokens; `getTicketById` is unsafe for public use.
8. **Sidebar-only layout** = new route tree + `isHiddenPath` + middleware; copy `deputies`/`mda` layouts, not orphan StaffDashboard sidebars.
9. **Offline is greenfield** on Next 15.5.7 — no SW/manifest/IndexedDB; plan sync and file uploads explicitly.
10. **Admin location selector belongs in** `app/(site)/admin/users/users.tsx` next to the existing state/MDA conditionals, backed by schema + `updateUserRoleInConvex`.

---

*End of audit.*
