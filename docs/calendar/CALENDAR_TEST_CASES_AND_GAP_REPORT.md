# MasterHRMS Calendar Module — Test Cases & QA Gap Report

**Audit Date:** 2026-12-16  
**Scope:** Full inventory of existing automated Calendar tests across `server/`, `CMS/`, and `mobile-app/`, plus lifecycle test cases required for certification.

---

## 1. Existing Automated Test Inventory

| Repository Workspace | Automated Test Runner | Calendar Test Files Present | Exact Verified Tests |
|---|---|---|---|
| **`server/`** | Vitest `v2.1.9` (`7` test files total) | `server/src/tests/mail-module-features.test.ts` (**1** file only) | `L56-76` (Google Meet invite detection in Mail), `L223-254` (RFC 5545 folded `BEGIN:VEVENT` `.ics` parsing via `parseIcsEvent` & `detectCalendarInviteInEmail`). |
| **`CMS/`** | None (`0` test files) | **0** | No Vitest/Jest/Playwright/Cypress tests exist in `CMS/`. |
| **`mobile-app/`** | None (`0` test files) | **0** | No unit/component/E2E tests exist in `mobile-app/`. |

**Summary Count:** Only **2** unit assertions touching `.ics`/invite parsing exist across the entire monorepo (`EXISTING_TEST`), and **0** tests cover `calendar.routes.ts`, `CalendarService`, `CalendarRecurrenceService`, `CalendarConflictService`, `CalendarExportService`, `CalendarReminderScheduler`, `CalendarSyncService`, `BookingConferencingService`, or external calendar OAuth.

---

## 2. Lifecycle Test Matrix (`EXISTING_TEST | MISSING_TEST | NOT_TESTABLE`)

> Per audit rules, **zero** tests below were executed during this read-only phase other than inspecting `mail-module-features.test.ts`; none are claimed as passing runtime runs.

### A. Functional Lifecycle
| ID | Scenario | Target Module / Endpoint | Status | Notes / Expected Assertion |
|---|---|---|---|---|
| **CAL-FN-01** | Event CRUD lifecycle (Create, List, Edit, Cancel, Delete) + `pg_advisory_xact_lock` conflict response (`409`) & `ignoreConflicts` override | `calendar.routes.ts` (`POST/GET/PUT/DELETE/POST cancel`) | **`MISSING_TEST`** | Verify `CalendarEvent`, `CalendarEventShare`, `CalendarEventReminder`, `AuditLog` persistence and conflict response payload. |
| **CAL-FN-02** | Calendar navigation (Month/Week/Day/List/Year), client search, Category checkboxes (incl. custom DB categories), and Source `"todo"` filter | `UnifiedCalendarApp`, `CalendarAppScreen` | **`MISSING_TEST`** | Verify custom DB categories appear in sidebar filter and `Prev`/`Next` in List mode updates window cleanly. |
| **CAL-FN-03** | Recurrence rule expansion (`DAILY/WEEKLY/MONTHLY/YEARLY`, `BYDAY`, `COUNT`, `UNTIL`) + `this_occurrence` vs `all_occurrences` edits | `CalendarRecurrenceService`, `PUT /api/calendar/events/:id` | **`MISSING_TEST`** | Must reproduce & guard the `L2019-2054` virtual `rec-...` `P2025` bug when editing all occurrences from an expanded instance. |
| **CAL-FN-04** | Attendee management (`share`/`unshare`) & RSVP (`accepted/tentative/declined`), blocking self-RSVP & cancelled-event RSVP | `POST /events/:id/share`, `POST /events/:id/rsvp` | **`MISSING_TEST`** | Verify organizer notification, Pusher `calendar:rsvp-updated`, and `400` on organizer self-RSVP / cancelled events. |
| **CAL-FN-05** | Multi-channel Reminder scheduling & sweep (`in_app`, `email`, `both`, retry backoff, series up to 14 days) | `CalendarReminderScheduler.processDueReminders` | **`MISSING_TEST`** | Must catch `dispatchedCount` double-increment (`L382`/`L429`), partial `"both"` email failure false-positive (`L358`), and legacy meta email skip (`L488`). |
| **CAL-FN-06** | RFC 5545 `.ics` feed & single-event export + Google CSV export | `CalendarExportService`, `/api/calendar/export/*` | **`MISSING_TEST`** | Verify CRLF line folding, escaping, `RRULE` formatting, and private event filtering. |
| **CAL-FN-07** | Public booking slot availability, booking creation (`cancelToken` hash), and token cancellation | `BookingConferencingService`, `/api/calendar/public/bookings/*` | **`MISSING_TEST`** | Verify conflict check against `CalendarEvent` busy intervals and timing-safe cancel verification. |

### B. Security, RBAC & Multi-Tenant Isolation
| ID | Scenario | Target Endpoint / Policy | Status | Critical Assertion |
|---|---|---|---|---|
| **CAL-SEC-01** | Cross-tenant IDOR on `GET/PUT/DELETE/POST cancel/share/rsvp/audit-logs/export` | `calendar.routes.ts`, `CalendarService` | **`MISSING_TEST`** | Tenant B user requesting Tenant A event ID or `recipientId` returns `404`/`400`/`403`. |
| **CAL-SEC-02** | Employee privilege escalation on tenant-wide endpoints (`/categories`, `/bookings/*`, `/conferencing/*`, `/reminders/process-due`) | `calendar.routes.ts:208,3115,3140-3268` | **`MISSING_TEST`** | Currently **vulnerable** (`200`/`201` for employee); regression test required once HR/Admin RBAC added. |
| **CAL-SEC-03** | Admin Role parity (`tenant_admin` sharing at `L2629`, `hr_admin` delete at `L2552`, `hr_admin` seeing all private `WorkspaceTodo` at `L696`, Custom Role `hrm.events.*` on `hrCollaborationRouter`) | `calendar.routes.ts`, `hr-collaboration.routes.ts` | **`MISSING_TEST`** | Exposes known `403` mismatches & over-exposure bugs. |
| **CAL-SEC-04** | Private event (`visibility: "private"`) protection & description substring match false-positive check | `calendar.routes.ts:443,558` | **`MISSING_TEST`** | Verify non-shared user whose UUID appears in description text cannot bypass share validation; verify privacy policy on admin access. |
| **CAL-SEC-05** | Mobile ESS `getMyMeetings()` RBAC | `mobile-app/services/hrms-api.ts:3500` | **`MISSING_TEST`** | Currently hits `/api/hr/meetings` (`403` for employee); must hit `/api/v1/me/meetings`. |

### C. Cross-Module & Add-on Integration
| ID | Scenario | Status | Notes |
|---|---|---|---|
| **CAL-INT-01** | Mail `.ics` attachment / Google Meet link detection (`parseIcsEvent`, `detectCalendarInviteInEmail`) | **`EXISTING_TEST`** | Covered in `server/src/tests/mail-module-features.test.ts:56-76,223-254`. |
| **CAL-INT-02** | Approved `LeaveRequest` -> Calendar projection & `CalendarSyncService` | **`MISSING_TEST`** | Verify status change `approved -> cancelled` removes/cancels synced event and no duplicate events created. |
| **CAL-INT-03** | `ProjectTask` / `CrmDeal` / `Helpdesk` -> `CalendarSyncService` (`upsertLinkedCalendarEvent`) | **`MISSING_TEST`** | Reproduces silent child creation failures on `CalendarEventShare` (missing `sharedBy`) & `CalendarEventReminder` (invalid columns). |
| **CAL-INT-04** | `WorkspaceTodo` due date -> Calendar projection & Chat invalidation key consistency | **`MISSING_TEST`** | Verify todo trash hides event and Chat scheduling invalidates `["calendar-events"]`. |
| **CAL-INT-05** | Mobile `CalendarAppScreen` + `CalendarEventFormSheet` + `CalendarEventDetailSheet` against API (incl. cold detail navigation) | **`MISSING_TEST`** | Zero mobile tests exist. |
| **CAL-INT-06** | Add-on Catalog `"available"` vs `"active"` & `google-calendar`/`outlook-calendar` OAuth + entitlement enforcement | **`MISSING_TEST`** | Verify add-on purchase/trial/expiry read-only enforcement across API & UI. |
| **CAL-INT-07** | **Live 2-way Google Calendar API v3 & MS Graph `/me/calendars` sync / webhooks** | **`NOT_TESTABLE`** | Backend sync client & endpoints do not exist (`calendar.routes.ts:3127-3133` are stubs). |
| **CAL-INT-08** | **Live external conferencing API room creation (Zoom/Google Meet/Teams/Webex)** | **`NOT_TESTABLE`** | `BookingConferencingService` generates deterministic URLs locally without live API calls (except optional Zoom config in `hrZoomMeetings`). |

### D. Reliability & Edge Cases
| ID | Scenario | Status | Verified Behavior / Risk |
|---|---|---|---|
| **CAL-REL-01** | Invalid dates, `endDate < startDate`, past-date creation across timezones | **`MISSING_TEST`** | Web month/week/day grid compares UTC prefix vs local date (`e.startDate.startsWith(dayStr)`), risking off-by-one-day shifts. |
| **CAL-REL-02** | Daylight Saving Time (DST) & IANA recurrence boundaries | **`MISSING_TEST`** | Web & Mobile hardcode `"Asia/Kolkata"`; recurrence uses Date timestamps without DST zone library rules. |
| **CAL-REL-03** | Duplicate linked events under concurrent `CalendarSyncService` calls | **`MISSING_TEST`** | `CalendarEvent` lacks `@@unique([tenantId, sourceModule, sourceId])`. |
| **CAL-REL-04** | Room double-booking under concurrent `POST /events` requests | **`MISSING_TEST`** | Uses `pg_advisory_xact_lock`, unverified under automated concurrency test. |
| **CAL-REL-05** | Multi-instance `CalendarReminderScheduler` duplicate fire | **`MISSING_TEST`** | Uses in-memory `isRunning` flag only; unsafe in multi-replica non-serverless deployments. |
