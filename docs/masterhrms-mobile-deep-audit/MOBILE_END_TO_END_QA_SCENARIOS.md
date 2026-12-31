# MasterHRMS — Mobile End-to-End QA & Device Validation Scenarios

- **Audit Baseline Commit:** `c91248da` (HEAD of `main`)
- **Automated Test Baseline Verified:** `npm --prefix mobile-app test` -> **`118/118` passing** across `27` files (`tests/*.test.mjs`) in `507ms`; `npm --prefix mobile-app run typecheck` -> **`0` errors**.
- **Test Harness Gap:** All `27` existing suites test pure helpers or static source regexes — **zero mounted component render tests, zero live API contract tests, and zero physical iOS/Android E2E tests** exist today.
- **Safety Mandate:** Execute all scenarios below strictly against local/staging test tenants and safe test accounts (`hr@masterhrms.com`, regular employee, line manager, second tenant) — **NEVER against production Supabase**.

---

## Detailed End-to-End QA Scenarios (Covering All P0 & P1 Defects)

### QA-01 — Live Alerts Close/Dismiss Trap on iOS, Android & Web (`GAP-M001`, `GAP-M002`, `GAP-M003`, `GAP-M004`, `GAP-M022`, `GAP-M023`)
- **Scope:** Multi-role, iOS + Android + Web, Web <-> Mobile sync, Cold-start push.
- **Reproduction Steps:**
  1. As Super Admin on Web, publish a `GlobalNotification` with `showBanner: true`, `showPopup: true`, `requireAcknowledgement: true`, `allowDismiss: false`.
  2. Open Mobile (iOS) as Employee A -> navigate to `/ess/notifications` -> tap the broadcast alert card.
  3. On Android/Web, wait for `BroadcastPopupSheet` to appear -> tap the `X` close icon or dimmed backdrop.
  4. Click `"Acknowledge & Continue"` as Employee A, reload Web & Mobile, and have Employee B dismiss the same campaign.
  5. Cold-start Mobile from a tapped broadcast push notification.
- **Expected Result:** User can cleanly close the detail modal on iOS; non-dismissible popup blocks accidental backdrop dismiss without hiding content invisibly; after acknowledging, banner disappears permanently on both Web and Mobile and NEVER re-pops when Employee B interacts; cold-start Close navigates safely to `/(tabs)/home`.
- **Actual Result (Verified in Code):**
  - iOS Detail `<Modal>` has **zero close button** and non-pressable backdrop (`reanimated-notifications-center.tsx:1544-1620`, `bottom-sheet-frame.tsx:155-204`).
  - Android/Web `BroadcastPopupSheet` slides card off-screen while keeping `transparentModal` mounted invisibly (`broadcast-popup.tsx:176-184`).
  - Backend `global-notification.service.ts:959,975` keeps returning acknowledged banner until `expiresAt`.
  - Employee B's action mutates global `GlobalNotification.updatedAt` (`schema.prisma:9818`, `global-notification-queue.service.ts:869`), busting Mobile's `id:updatedAt` key and re-popping Employee A's dismissed alert.
  - Cold-start `router.canGoBack()` returns `false`, trapping user on empty popup screen.
- **Proposed Regression Test:** Backend integration test asserting `getActivePopupsForUser` omits acknowledged banners & preserves content version across multi-user reads; Playwright + Maestro test verifying dismiss/acknowledge/close on iOS, Android, and Web without modal trap.

### QA-02 — Offline Attendance Punch Queue & Reconnect Data Integrity (`GAP-M005`, `GAP-M041`)
- **Scope:** Network disconnection, Offline -> Online transition, Duplicate actions, Logout safety.
- **Reproduction Steps:**
  1. Enable Airplane Mode on Mobile as Employee A -> open `/offline` -> record a Check-In punch (note UUID & timestamp).
  2. Restore network connectivity so `app/_layout.tsx` auto-syncs `syncOfflinePunchesV2` (`POST /api/v1/mobile/sync-offline-punches`).
  3. Open `/ess/timesheet` on Mobile AND `/hr/attendance/records` on Web to verify the attendance record.
  4. Repeat Step 1, stay offline, go to Profile tab -> tap `"Log Out"` -> check whether an unsynced punch warning is shown.
- **Expected Result:** Reconnect creates a real `Attendance` record visible on Mobile and Web (deduplicated on duplicate sync); retryable failures remain queued via `reconcileOfflinePunchSyncV2`; Logout warns before wiping unsynced punches.
- **Actual Result (Verified in Code):** `POST /api/v1/mobile/sync-offline-punches` writes ONLY to `Setting(key: KEY_OFFLINE_PUNCHES)` (`mobile-superapp.service.ts:1228-1429`) and **never creates an `Attendance` row**; `_layout.tsx:272-277` wipes queue unconditionally; `profile/index.tsx:1087` opens logout sheet bypassing `handleSignOutPress` warning.
- **Proposed Regression Test:** Server integration test asserting `syncOfflinePunches` inserts an idempotent `Attendance` row; Mobile unit test verifying `_layout.tsx` calls `reconcileOfflinePunchSyncV2` and `profile/index.tsx` blocks silent logout with pending queue.

### QA-03 — Selfie AI Enrollment, DPDP Consent, Gallery Spoof & Attendance Tab Selfie Mode (`GAP-M008`, `GAP-M009`, `GAP-M010`)
- **Scope:** Camera permission, DPDP compliance, Anti-spoofing, Attendance creation, Audit logs.
- **Reproduction Steps:**
  1. As a fresh Employee (no DPDP biometric consent granted), open `/ess/smart-punch`, capture a selfie, and tap `"Enroll Face"`.
  2. Tap `"Gallery"` button on `/ess/smart-punch` and select an old saved photo.
  3. Open main `/(tabs)/attendance`, select `"Selfie AI"` mode pill, and tap `"Check In"`.
  4. On backend (`NODE_ENV=production`), replay the exact enrolled photo string to `POST /api/v1/me/smart-attendance/punch`.
- **Expected Result:** Mobile presents DPDP opt-in consent modal with non-biometric fallback before enrollment; no Gallery picker exists for live selfie attendance; Attendance tab Selfie AI launches live camera; production rejects exact photo replay and unverified hashes; `AuditService` logs enrollment & punch.
- **Actual Result (Verified in Code):** Step 1 fails with `403 BIOMETRIC_CONSENT_REQUIRED` with zero mobile consent UI; Step 2 allows arbitrary gallery image (`smart-punch-panel.tsx:338,966`); Step 3 sends `selfie_mobile` with zero photo yet marks UI Checked In (`attendance/index.tsx:354-371`); Step 4 returns `98.4% matched, livenessPassed: true` even in `NODE_ENV=production` (`smart-attendance-engine.service.ts:158-164`).
- **Proposed Regression Test:** Server security test asserting production rejects exact hash replay & non-ML `FACE_MATCH_PROVIDER` fallback, enforces DPDP consent on HR enroll + punch, and wipes biometric photo on withdrawal; Mobile E2E verifying DPDP modal & live camera gate.

### QA-04 — Field Operations Multi-Tenant & Horizontal RBAC Isolation + Maps/GPS (`GAP-M006`, `GAP-M007`, `GAP-M025`, `GAP-M026`)
- **Scope:** Multi-role, Multi-tenant, GPS permissions, Mock GPS, Geofence/IP/QR enforcement.
- **Reproduction Steps:**
  1. Log in as regular Employee A (non-manager) in Tenant 1 -> call `GET /api/v1/field-ops/{tasks,journey-plans,collections,sales-targets}` and `PATCH /api/v1/field-ops/tasks/<employee_B_task_id>/status`.
  2. Enable `ipRestrictionRequired` and `qrCodeRequired` (`BLOCK`) on Tenant 1 `AttendancePolicy`, then punch from an unauthorized IP or invalid QR token.
  3. Open `/ess/field-ops` on Mobile -> tap `"Bind Device"` twice -> inspect `EmployeeDeviceBinding` rows in DB.
  4. Check in and check out of a client visit at the same coordinates -> inspect computed distance.
- **Expected Result:** Employee A sees only own tasks/routes/collections/targets and receives `403` attempting to mutate Employee B's task; IP & QR `BLOCK` policies reject unauthorized punches with `403`; device binding uses a stable installation UUID; field tracking streams breadcrumbs & calculates route distance.
- **Actual Result (Verified in Code):** Employee A reads ALL Tenant 1 tasks, beat routes, client payment UTRs, and colleagues' sales targets and mutates Employee B's task (`field-operations.routes.ts:383,429,466,523,609`); IP/QR `BLOCK` fails open (`attendance.service.ts:775-789` queries non-existent `ipGroup` & wrong `QrCodeGroup` cols); Bind Device creates random timestamp UIDs per tap (`field-ops-panel.tsx:130`); visit distance computes `0.00 km`.
- **Proposed Regression Test:** Negative RBAC/IDOR Jest/Supertest suite across Employee A vs Employee B & Tenant 1 vs Tenant 2; IP/QR `BLOCK` integration test against real `AttendanceIpGroup` and `QrCodeGroup`.

### QA-05 — ESS Asset Request, Document Request, Suggestion Box & HR Plant Visitor (`GAP-M011`, `GAP-M012`, `GAP-M013`, `GAP-M014`)
- **Scope:** End-to-end form submission & DB persistence across 4 core self-service/HR modules.
- **Reproduction Steps:**
  1. As Employee, open `/ess/assets` -> submit a new Asset Request.
  2. Open `/ess/documents` -> submit a new Document/Letter Request.
  3. Open `/ess/feedback` -> submit a new Suggestion.
  4. As HR Admin, open `/hr/plant-ops` -> check in a new Visitor.
- **Expected Result:** All 4 forms validate required fields client-side, return HTTP `201`, persist to PostgreSQL, and appear on both Web and Mobile.
- **Actual Result (Verified in Code):** **ALL 4 fail 100% with HTTP `400`**: Asset omits `categoryName`/`itemName`/`purpose` (`hrms-api.ts:4230`); Document omits `purpose` (`hrms-api.ts:4212`); Feedback omits `categoryId` (`ess-parity-panels.tsx:1169`); Plant Visitor omits `phone`/`purpose` and swallows error silently (`enterprise-addon-panels.tsx:1141`).
- **Proposed Regression Test:** API contract integration tests running every mobile mutation helper payload against live Express routes + Prisma test DB.

### QA-06 — Chat Cross-Platform Voice, Group Seen-By, History Pagination & Incoming Calls (`GAP-M021`, `GAP-M027`, `GAP-M028`, `GAP-M029`)
- **Scope:** Web <-> iOS <-> Android real-time sync, Media playback, Pagination, Locked-screen calls.
- **Reproduction Steps:**
  1. Record a 10-second voice note on Web (`CMS/`) and play it on Mobile iOS -> check duration & audio playback -> tap `"Transcribe"`.
  2. In a 3-person group chat, send a message from Mobile, read it on Web as Members 2 & 3 -> open `"Seen By"` on Mobile.
  3. In a thread with 60+ messages, scroll up to load older messages -> wait 15 seconds (or receive a read receipt).
  4. Share a Live Location on Mobile -> view bubble on Mobile & Web.
  5. Lock an iOS device and an Android device -> place a 1:1 audio/video call from Web.
- **Expected Result:** Voice note displays `0:10` and plays cleanly on iOS; Seen By lists Members 2 & 3; older messages remain visible; Live Location displays live badge and updates; locked iOS rings via CallKit and locked Android displays CallStyle full-screen incoming call UI.
- **Actual Result (Verified in Code):** Voice note shows `0:00` (`duration` vs `durationSeconds`) and crashes iOS AVPlayer (`.webm` saved as `.m4a`); Transcribe posts dummy literal string; Seen By always shows `"No Read Receipts Yet"` (`[threadId].tsx:148-156` discards `res.seenBy`); 12s refetch wipes older messages back to newest 25; Live Location hides `livePill` & caption and sends no live updates; locked iOS lacks CallKit/PushKit (`voip` declared without implementation) and Android `MasterHrmsCallNative` does not exist.
- **Proposed Regression Test:** Cross-platform voice codec/duration contract test; `useInfiniteQuery` pagination retention test; CallKit/CallStyle physical device checklist.

### QA-07 — Auth Native OAuth, Super Admin Block, Bug Report & Attachment Uploads on Expo SDK 58 (`GAP-M017`, `GAP-M018`, `GAP-M020`, `GAP-M042`)
- **Scope:** iOS/Android native builds (Expo SDK 58 / RN 0.88.2), Session persistence, Role isolation.
- **Reproduction Steps:**
  1. On physical iOS/Android build, tap `"Sign in with Google"` on `/auth/login` (test both regular employee and Super Admin account).
  2. Open `/sheets/bug-report`, attach a screenshot image, and submit.
  3. Open `/sheets/apply-leave`, attach a PDF medical certificate via Document Picker, and submit.
  4. Kill app completely -> receive a Chat or Call push notification -> tap notification on cold start.
- **Expected Result:** Native OAuth returns to app via `masterhrms://`, blocks Super Admin with clear message; screenshot uploads via `apiUpload` and refreshes list; PDF attaches cleanly; cold-start push waits for auth/RBAC hydration before navigating.
- **Actual Result (Verified in Code):** Native OAuth uses `https://apiBase` trapping browser & skips `isSuperAdminUser()` (`login.tsx:321-343`); `bug-report.tsx:76-82` crashes raw `fetch` FormData on SDK 58; `attachment-picker.ts:2,31` crashes `readAsStringAsync` base64 on SDK 58; `push-notifications.ts:865-955` races auth hydration.
- **Proposed Regression Test:** Physical iOS/Android Expo dev-client smoke test suite + unit tests for `attachment-picker.ts`, `bug-report.tsx`, and cold-start `pendingDeepLink` queueing.

### QA-08 — HR Operations, Recruitment Pipeline, Payroll Suite & Manager Timesheets (`GAP-M015`, `GAP-M016`, `GAP-M019`, `GAP-M031`, `GAP-M032`, `GAP-M033`, `GAP-M034`)
- **Scope:** Multi-role (HR Admin, Line Manager, Regular Employee), Web <-> Mobile sync, Financial accuracy.
- **Reproduction Steps:**
  1. As HR Admin, open `/hr/recruitment` -> swipe a candidate to next stage -> refresh Mobile and check Web `/hr/recruitment/pipeline`.
  2. Open `/apps/projects/[id]` -> tap `"Email Project Update"` -> submit.
  3. As non-HR Line Manager, open `/ess/manager-hub` -> tap `"Team Timesheets"`.
  4. As HR Payroll Admin, edit `/hr/payroll/calendar` and save twice; switch `/hr/payroll/runs` to prior fiscal year; inspect `/hr/payroll/final-pay` network log.
  5. As Employee, open `/(tabs)/pay` -> Bank Splits -> edit split percentage only (without retyping account number) -> Save.
  6. As regular Employee (no HR role), deep-link directly to `/hr/payroll/runs` and `/hr/organization/org-chart`.
- **Expected Result:** Candidate stage persists to DB and reflects on Web; Project email sends cleanly; Line Manager accesses team timesheets; Pay Calendar updates in-place (PUT); prior-year runs show real labor cost; Final Pay issues 1 request; Bank Split preserves real account number; Employee sees friendly client Access Restricted screen immediately.
- **Actual Result (Verified in Code):** Candidate stage resets on refresh (`talent-org-panels.tsx:76-123` local `setTimeout` only); Project email returns `404`; Line Manager locked out (`app/hr/timesheets.tsx:43`); Pay Calendar creates duplicate rows (`calendar.tsx:105`); prior-year runs show fabricated `0.58`/`0.12` estimates; Final Pay fires duplicate GET; Bank Split submits masked `XXXX1234`; all 22 HR payroll screens & org-chart lack client RBAC guards.
- **Proposed Regression Test:** Role-matrix E2E (Admin / HR / Manager / Employee) + API contract test verifying `paydesk-api.ts` query keys and `HrRecruitmentPanel` PATCH persistence.

### QA-09 — Slow Network, API Failures (401/403/429/500/503), Duplicate Taps & Responsive Layout
- **Scope:** Resilience, Retry handling, Accessibility, Dark Mode, iOS/Android compatibility.
- **Scenarios:**
  1. **Expired Token During File Download:** Wait for access token expiry -> tap Download Payslip (`utils/file-download.ts`) -> currently fails 401 without calling `api.ts` single-flight refresh.
  2. **Silent Error Masking:** Return HTTP `403` / `500` on `/me/leave/encashment-compoff`, `/hr/attendance/policies`, `/hr/documents/types`, `/helpdesk/taxonomy` -> verify `ErrorState` renders with Retry button (currently 14 silent `.catch()` blocks show deceptive empty states).
  3. **Rate Limiting (`429`):** Return HTTP `429` from backend -> verify `api.ts` triggers `system-status` rate-limit screen (currently omitted from `api.ts` intercept handler).
  4. **Confirm Sheet Retry Failure:** Trigger failing mutation inside `sheets/confirm-action.tsx` -> tap Retry -> verify callback re-executes (currently cleared at `L50-52` before `await cb()`).
  5. **Dark Mode & Small Screen (`360×640` / `390×844`) + iPad:** Verify `system-status.tsx`, `permissions.tsx`, `attendance/index.tsx`, `+not-found.tsx` in Dark Mode; test 2-column grids in `apps/leads.tsx` & `apps/tickets.tsx`; test Expo Web bundle load on `/(tabs)/pay` with Skia import.
