# MASTERHRMS Calendar Stage D — File Change Matrix

**Date:** 2026-12-16  
**Source:** Verified directly against `git status --short` on `/Users/apple/Documents/hrms`

---

## 1. Added Files

| Path | Category | Purpose |
|---|---|---|
| `CMS/src/app/book/[tenantId]/[slug]/page.tsx` | Web Public Route | Next.js App Router public appointment booking page outside `(workspace)` auth boundary |
| `CMS/src/components/calendar/public-booking-client.tsx` | Web Component | Public slot picker, visitor timezone converter, `.ics` download, 409/422 handling, cancel-token flow |
| `CMS/src/components/calendar/calendar-types.ts` | Web Types/State | Shared Calendar DTOs, views, recurrence scopes, color swatches, conflict payload types |
| `CMS/src/components/calendar/calendar-grid-views.tsx` | Web Component | Month (`+N more`), Week (24h grid), Day (24h grid), Year (12-month density), List views |
| `CMS/src/components/calendar/calendar-reminder-editor.tsx` | Web Component | Extracted multi-reminder editor preserving custom absolute schedules & delivery badges |
| `CMS/src/components/calendar/calendar-event-modal.tsx` | Web Component | Create/Edit form with multi-day/overnight dates, IANA timezone select, `/check-conflicts`, `/recurrence/preview`, Edit-mode attendees, conferencing room provisioning |
| `CMS/src/components/calendar/calendar-detail-modal.tsx` | Web Component | Hydrated details, interactive RSVP, sharing, 3-scope Recurrence modal, Audit Trail, `ConfirmationDialog` |
| `CMS/src/tests/calendar-stage-d-unit.test.ts` | Web Unit Tests | 6 Node tests validating forms, RRULE intervals, reminders, timezone slot math, RBAC, conflicts |
| `CMS/src/tests/calendar-stage-d-integration.test.ts` | Web Integration Tests | 4 Node contract tests covering Stage D modules, `/book`, `/v1/me/meetings*`, realtime & date-shift fixes |
| `CMS/src/tests/calendar-stage-d-playwright.mjs` | Browser E2E Tests | 4 Chromium Playwright scenarios + 10 screenshot artifacts under `docs/calendar/stage-d/screenshots/` |
| `server/src/tests/calendar-stage-d-backend-fixes.test.ts` | Backend Tests | 3 Vitest specs verifying Wave 1 public tenant query fix, booking past-slot/disabled provider guards, Meeting IDOR/DENY fixes |
| `docs/calendar/stage-d/*` (19 MD reports + `screenshots/`) | Documentation | Stage D audit, architecture, feature, verification, regression, and readiness documentation |

---

## 2. Modified Files

| Path | Scope | Summary of Change |
|---|---|---|
| `server/src/routes/calendar.routes.ts` | Backend Public Booking | Fixed `assertActivePublicTenant` `Tenant.subscription.status` selection crash + added non-PII `workspaceName`/`workspaceLogoUrl` |
| `server/src/services/booking-conferencing.service.ts` | Backend Booking & Video | Enforced `SLOT_IN_PAST` (`publicOnly`) on public slots/booking, `configured && enabled` in room provisioning, non-fatal realtime `calendar:synced` |
| `server/src/services/meeting.service.ts` | Backend Meeting Security | Fixed `getOverview` open action-item count and added `tenantId` / ownership / invitee / RSVP enum guards across `updateMeetingStatus`, `respondRsvp`, `updateActionItemStatus` |
| `server/src/routes/me-meetings.routes.ts` | Backend ESS Meetings | Passed `{ employeeId, isAdmin: false }`, forwarded RSVP `notes`, mapped 404/403/400 errors |
| `server/src/routes/hr-meetings.routes.ts` | Backend HR Meetings RBAC | Enforced explicit `DENY` on `hrm.meetings.*` and participant scoping on `GET /:id` |
| `CMS/src/lib/calendar-helpers.ts` | Web Helpers | Added IANA timezone options, hourly slot metrics, Year grid math, `parseRRuleInterval`, form validators, `formatReminderDeliveryDisplay`, `canOverrideSchedulingConflicts`, `normalizeConflictPayload` |
| `CMS/src/components/calendar/unified-calendar-app.tsx` | Web Calendar Orchestrator | Decomposed from 4,082 LOC monolith; wired tenant timezone fallback, dynamic filters, URL deep links, explicit `DENY` UI, composite safeguards |
| `CMS/src/app/(workspace)/me/meetings/page.tsx` | Web ESS Meetings | Replaced HR re-export with dedicated ESS meetings view calling `/api/v1/me/meetings*` |
| `CMS/src/app/(workspace)/me/meetings/action-items/page.tsx` | Web ESS Action Items | Replaced HR re-export with dedicated employee action-items workflow calling `/api/v1/me/meetings/action-items*` |
| `CMS/src/app/(workspace)/hr/meetings/page.tsx` | Web Availability & Video | Propagated tenant timezone, fixed tabs via `sidebarMenu={false}`, invalidated Calendar keys, added live `Open` link, added `Live Room Join` vs `Sandbox / Planned` badge, replaced 2 `<img>` tags |
| `CMS/src/lib/session.ts` | Web Session Mapping | Surfaced `deniedPermissions`, `permissionScopes`, and `permissionVersion` from `/auth/me` onto `useCurrentProfile()` |
| `CMS/src/lib/socket.ts` | Web Realtime | Aligned `calendar:*` payloads with backend fields, deterministic notification IDs + `linkTo`, bound Pusher tenant & revoke/delete events, expanded query invalidations + `leave:updated` sync |
| `CMS/src/lib/leave-helpers.ts` | Web Cross-Module Cache | Added `"calendar-events"` & `"hr-calendar-composite-events"` to `invalidateLeaveApplications` |
| `CMS/src/components/email/mail-utility-panel.tsx` | Web Cross-Module Mail | Fixed `<option>` values (`"team"` / `"organization"`) and invalidated `["hr-calendar-composite-events"]` |
| `CMS/src/components/projects-addon/views/tasks-calendar-view.tsx` | Web UTC Date-Shift Fix | Replaced `.toISOString().slice(0, 10)` with local/timezone-safe date formatting |
| `CMS/src/app/(workspace)/me/leave/team-calendar/page.tsx` | Web UTC Date-Shift Fix | Replaced `.toISOString().slice(0, 10)` with `getDateKeyInTimeZone` |
| `CMS/src/app/(workspace)/hr/payroll/calendar/page.tsx` | Web UTC Date-Shift Fix | Replaced `.toISOString().slice(0, 10)` with `getDateKeyInTimeZone` |

*Pre-existing Unrelated Working-Tree Modification:* `package-lock.json` (`M package-lock.json`) was already dirty in the workspace prior to Stage D and was not touched during Stage D.

---

## 3. Deleted Files

None. Every deprecated sub-concern within `unified-calendar-app.tsx` was cleanly refactored into dedicated modules with compatibility re-exports preserved.
