# Field Monitor offline support

## How it works

1. **PWA shell (Serwist)**  
   - Manifest: `/manifest.webmanifest` (`start_url` / `scope` = `/field_monitor/`).  
   - Service worker: built to `/field_monitor/sw.js` and registered only from the Field Monitor layout with scope `/field_monitor/`.  
   - Precaches the FM app shell routes (`/field_monitor`, `/entries`, `/pending`, `/offline`) plus static assets Serwist discovers.  
   - **Clerk, Convex, and `/api/*` requests are network-only** — authenticated responses are never stored in a shared HTTP cache.

2. **IndexedDB queue (`idb`)** — DB `pebec-field-monitor`, store `queue`  
   Each entry keeps: `clientId`, payload, `localFiles` (blobs), `status` (`queued` | `syncing` | `synced` | `failed`), `attemptCount`, `lastError`, timestamps.  
   Queue data lives in the browser profile and survives reloads and Clerk sign-out/sign-in.

3. **Capture path**  
   `submitCapturedEntry` **always** writes to IndexedDB first, then tries an immediate sync if online. The UI always confirms: *“Saved. The citizen will get an email once this syncs.”*  
   Attachments are kept as local blobs until sync uploads them (no online-only uploader in the FM form).

4. **Sync runner**  
   Triggers on: `online`, window `focus`, `visibilitychange`, app load, and a 30s timer while the queue is non-empty.  
   Per entry (sequential): upload blobs → `fieldMonitor.submitEntry` with the same `clientId` (server dedupe) → mark `synced`.  
   Network failures back off and retry (max 5). **Server/validation errors go straight to `failed`.**  
   Auth failures pause the runner and show a sign-in banner; queued rows are left untouched until re-login.

5. **Guards**  
   - `navigator.storage.persist()` requested on load/capture.  
   - `beforeunload` warning when pending &gt; 0.  
   - Capture screen and sidebar show pending counts.

## How to test (Chrome DevTools)

1. Sign in as a Field Monitor with a location assigned. Open `/field_monitor`.  
2. DevTools → **Network** → **Offline**.  
3. Capture **3 entries** (mix of complaint / feedback) and attach at least one photo/file on each. Confirm instant “Saved…” and that **Pending sync** lists them.  
4. **Reload** the page while still offline — pending entries must still be listed (IndexedDB).  
5. Go **Online**. Watch Pending statuses move to syncing then disappear (or show synced cleared from pending).  
6. In Convex / admin tickets, confirm **one** ticket/feedback per `clientId` (no duplicates).  
7. Go offline mid-sync (or throttle + fail): failed rows show **Retry**; Retry after reconnect completes without duplicating.  
8. Optional: expire the Clerk session, queue entries, confirm the “Sign in again to sync N entries” banner; after sign-in, sync resumes.

Production SW registration is disabled in `next dev`. Use `yarn build && yarn start` (or a preview deploy) to exercise the service worker.

## Known limits

- **iOS Safari** may evict IndexedDB / Cache Storage under storage pressure; persistent storage is best-effort and often denied in Safari.  
- Private / Incognito modes restrict or wipe storage on close.  
- Very large video blobs can fill device storage; keep attachments modest in the field.  
- SW scope is `/field_monitor/` only — other portal areas are unaffected.  
- First visit still needs network to download the shell; subsequent FM navigations can use the cache.  
- Clerk session expiry while offline blocks sync until the monitor signs in again (entries remain queued).  
- Serwist is disabled in development (`NODE_ENV === "development"`); use a production build to verify PWA install / SW.

## Env

- Same Convex/Clerk env as the portal.  
- `SITE_URL` (Convex) still used for citizen tracking emails after sync.
