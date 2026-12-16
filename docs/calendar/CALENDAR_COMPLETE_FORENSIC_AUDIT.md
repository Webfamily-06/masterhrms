# MasterHRMS — Complete Calendar Forensic Audit & Add-on Architecture Report

**Audit Date:** 2026-12-16  
**Execution Governance:** Strictly read-only repository investigation across `CMS/`, `server/`, `server/prisma/`, `mobile-app/`, and `docs/`. Zero code, schema, migration, billing, permission, Git, or deployment changes were made. Anything outside directly inspected source files is labeled `UNVERIFIED`.

---

## Supporting Deliverable Index
1. [CALENDAR_REPOSITORY_DISCOVERY.md](./CALENDAR_REPOSITORY_DISCOVERY.md)
2. [CALENDAR_UI_UX_AUDIT.md](./CALENDAR_UI_UX_AUDIT.md)
3. [CALENDAR_FRONTEND_API_MAPPING.md](./CALENDAR_FRONTEND_API_MAPPING.md)
4. [CALENDAR_BACKEND_API_AUDIT.md](./CALENDAR_BACKEND_API_AUDIT.md)
5. [CALENDAR_DATABASE_ARCHITECTURE.md](./CALENDAR_DATABASE_ARCHITECTURE.md)
6. [CALENDAR_ROLE_PERMISSION_MATRIX.md](./CALENDAR_ROLE_PERMISSION_MATRIX.md)
7. [CALENDAR_CROSS_MODULE_INTEGRATION.md](./CALENDAR_CROSS_MODULE_INTEGRATION.md)
8. [CALENDAR_ADDON_ARCHITECTURE_READINESS.md](./CALENDAR_ADDON_ARCHITECTURE_READINESS.md)
9. [CALENDAR_TEST_CASES_AND_GAP_REPORT.md](./CALENDAR_TEST_CASES_AND_GAP_REPORT.md)

---

## 1. Executive Summary

MasterHRMS already operates a **feature-rich Workspace Calendar** shared across Tenant Admin (`/tenant/calendar`), HR (`/hr/calendar`), Employee (`/me/calendar`), canonical `/calendar`, and Mobile (`mobile-app/app/apps/calendar.tsx`), alongside separate **Meetings / Booking Pages / Video Conferencing** (`/hr/meetings`), **Zoom Meetings**, **Payroll Calendar** (`PayCalendar`), **Team Leave Calendar**, and **Statutory/POSH Calendar** (`StatutoryCalendarTask`).

However, the forensic audit uncovered **critical structural splits, security gaps, silent sync bugs, and incomplete add-on plumbing** that MUST be understood and resolved before converting Calendar into an enterprise purchasable Add-on:

1. **Workspace Calendar vs Domain Split:** Only `CalendarEvent` drives the core Calendar CRUD, recurrence, room conflicts, reminders, and `.ics`/CSV export. `Meeting`, `ZoomMeeting`, `PayCalendar`, and `StatutoryCalendarTask` live in separate tables and routes.
2. **External Calendar Sync Is OAuth-Only (No Event Sync Exists):** Google Calendar and Outlook Calendar OAuth + Service Account credentials can be configured and stored encrypted, **but zero live Google Calendar API v3 or MS Graph Calendar event sync exists** (`/api/calendar/google-sync` returns literal mock JSON).
3. **Critical Backend Security Gaps:** Any authenticated `employee` can invoke tenant-wide Calendar configuration endpoints (`/api/calendar/categories`, `/bookings/types`, `/bookings/appointments*`, `/conferencing/providers*`, `/reminders/process-due`). Meanwhile, `tenant_admin` is blocked from sharing (`L2629`) and `hr_admin` is blocked from `DELETE /events/:id` (`L2552`), yet `hr_admin` sees every employee's private `WorkspaceTodo` items (`L696-764`).
4. **Silent Database & Sync Failures:** `CalendarSyncService.upsertLinkedCalendarEvent` fails silently on both `CalendarEventReminder` (supplies nonexistent `tenantId`, `userId`, `remindAt`) and `CalendarEventShare` (omits required non-nullable `sharedBy`). `PUT /api/calendar/events/:id` fails with `P2025` when updating all occurrences from a virtual `rec-...` ID (`L2019-2054`).
5. **Add-on Catalog Self-Disable Bug:** `google-calendar`, `outlook-calendar`, `google-meet`, and `meeting-hub` are seeded as `status: "available"`, whereas `UnifiedCatalogService.getCatalog` & `entitlements.ts` treat `status !== "active"` as `platform_disabled`.

---

## 2. Repository Structure & Verified Counts

- **CMS Frontend (`CMS/`):** `32` files (`30` `.ts`/`.tsx` files covering 4 unified calendar pages, 2 OAuth callbacks, 3 domain calendars, Meetings/Zoom hubs, `UnifiedCalendarApp`, `OrganizationMemberSelector`, cross-module bridges, navigation/integration specs + `2` unused public legacy FullCalendar JS bundles). Note `ClassicCalendarApp` (`apps/calendar/classic-calendar-app.tsx`) and `components/ui/calendar.tsx` have `0` imports.
- **Mobile App (`mobile-app/`):** `7` files (`app/apps/calendar.tsx`, `app/sheets/calendar-event-form.tsx`, `app/sheets/calendar-event-detail.tsx`, `utils/calendar.ts`, `services/hrms-api.ts`, navigation registry/tab entry, `app/hr/payroll/calendar.tsx`, plus Meeting parity panels).
- **Backend (`server/`):** `25` files (`calendar.routes.ts`, `CalendarService`, `CalendarAuditService`, `CalendarConflictService`, `CalendarExportService`, `CalendarRecurrenceService`, `CalendarReminderScheduler`, `BookingConferencingService`, `CalendarSyncService`, `hr/me-collaboration.routes.ts`, `hr/me/zoom-meetings.routes.ts`, `MeetingService`, `tenant-productivity-oauth.routes.ts`, `external-gateways`, mail `.ics` parsing, catalog/seed/entitlements/RBAC, and `mail-module-features.test.ts`).
- **Prisma (`server/prisma/schema.prisma`):** `13` Calendar/Meeting/Domain-Calendar models (`CalendarEvent`, `CalendarEventShare`, `CalendarEventReminder`, `MeetingRoom`, `MeetingTypeMaster`, `Meeting`, `MeetingAttendee`, `MeetingMinute`, `MeetingActionItem`, `ZoomMeeting`, `StatutoryCalendarTask`, `PayCalendar`, plus `Setting` JSON stores & linked models).

---

## 3. Complete UI Architecture

- **Web (`UnifiedCalendarApp`, `CMS/src/components/calendar/unified-calendar-app.tsx`):**
  - Left sidebar / mobile `<Sheet>` (CTA, mini calendar, 6 upcoming events, category checkboxes, bottom utility bar).
  - Views: `Month | Week | Day | List` (no `Year` view; `Week` and `Day` lack hourly timelines; no drag/drop reschedule).
  - Modals (6): Create Category, Create Event, Event Detail/Edit (with Todo/Birthday cards), Conflict Warning, Recurrence Scope, Audit Trail.
  - Known UI defects: `mode` & `title` props unused; `isLoadingPrimary` unused (no loading skeleton); `queryFn` catches errors silently (no retry banner); custom DB categories missing from sidebar checkboxes; Details modal renders raw attendee `recipientId` UUID (`L3260`); Edit form omits `allDay` & `recurrenceRule`; native `window.confirm()` used for cancel/delete; `"Source"` dropdown lacks `"todo"`.
- **Mobile (`CalendarAppScreen`, `CalendarEventFormSheet`, `CalendarEventDetailSheet`):**
  - Views: `Day | Month | Year | All`, search, category chips, `CalendarSkeleton`, `ErrorState`, inline confirmations, Google Calendar URL helper.
  - Missing on Mobile: `.ics` download/native device calendar (`expo-calendar`), multi-reminder & custom date/time reminder editing, attendee RSVP statuses on Detail sheet, Event Audit logs, recurrence scope selector on Edit/Cancel, and Create Category UI.

---

## 4. Frontend-to-Backend API Mapping Summary

- **Identified APIs (`42+` endpoints across domains):**
  - `21` authenticated + `4` public endpoints in `calendarRouter` (`/api/calendar/*`)
  - `6` endpoints in `hrCollaborationRouter` / `meCollaborationRouter` (`/api[/v1]/hr|me/calendar/events`)
  - Productivity OAuth endpoints (`/api/integrations/productivity/*` + `/google-calendar/oauth/callback` + `/outlook-calendar/callback`)
  - Separate HR/ME Meetings (`hrMeetingsRouter`, `meMeetingsRouter`), Zoom (`hrZoomMeetingsRouter`), Paydesk Calendars, Team Leave Calendar, and POSH Statutory Calendar.
- **Mapping Gaps:**
  - `unified-chat-app.tsx:5443` invalidates `["calendar", "events"]` instead of `["calendar-events"]`.
  - `CMS/src/lib/socket.ts:769` invalidates `["calendar-events"]` only (misses `["hr-calendar-composite-events"]`).
  - `mobile-app/services/hrms-api.ts:3500` `getMyMeetings()` calls `/api/hr/meetings` (`403` for employees) instead of `/api/v1/me/meetings`.

---

## 5. Backend Service Architecture

- Express routers mount in `server/src/index.ts` and `platform-foundation.routes.ts` (no `routes/index.ts`).
- Modular services (`CalendarConflictService`, `CalendarRecurrenceService`, `CalendarExportService`, `CalendarAuditService`, `BookingConferencingService`, `CalendarService`, `CalendarSyncService`, `CalendarReminderScheduler`).
- `BookingConferencingService` stores booking configs/appointments and conferencing credentials in `Setting` and deterministically synthesizes meeting room URLs (`zoom.us`, `meet.google.com`, `jit.si`, etc.) without external provider API calls.
- `CalendarReminderScheduler` runs a 60s `setInterval` (`index.ts:1298`) when `!isServerless`.

---

## 6. Database Relationships

- `CalendarEvent` -> `Tenant`, `User`, optional `MeetingRoom` (`MeetingRoom` is shared with `Meeting`), `CalendarEventShare[]`, `CalendarEventReminder[]`.
- Core calendar/meeting tables exist in `schema.prisma` via `db push` with **no SQL migrations** in `server/prisma/migrations/`.
- `CalendarEventShare` lacks `tenantId` and requires non-nullable `sharedBy`; `CalendarEventReminder` lacks `tenantId`, `userId`, and `remindAt`.
- `CalendarEvent` uses non-unique `@@index([tenantId, sourceModule, sourceId])` and has no soft-delete column (deletions are hard deletes).
- Zero dedicated external sync tables exist (`ExternalCalendarConnection`, `ExternalCalendarMapping`, `WebhookChannel`).

---

## 7. Role & Permission Matrix Summary

- `calendar.routes.ts` applies `requireAuth, resolveTenantContext` (`L118`) with manual role checks (`super_admin`, `tenant_admin`, `hr_admin`, `admin`) — no `requirePermission`, no `UserPermissionOverride`, and no `hrm.calendar.*` entries in `hrm-permissions-catalog.ts` (`hrm.events.*` exists instead).
- `hrCollaborationRouter` checks unseeded `["hrm.calendar", "hrm.todo", "hrm.collaboration"]`.
- **Inconsistencies:** `tenant_admin` blocked from share/unshare (`L2629, L2734`), `hr_admin` blocked from `DELETE /events/:id` (`L2552`), `employee` permitted to call `/categories`, `/bookings/*`, `/conferencing/*`, and `/reminders/process-due` unrestricted.

---

## 8. Multi-Tenant Security Findings

- **Tenant Scoping:** Services use `rawPrisma || prisma` (bypassing `tenant-isolation.extension.ts`) and manually pass `where: { tenantId }`. Recipient verification (`POST /events`, `eligible-recipients`) checks `tenantId` correctly, and `CalendarReminderScheduler` isolates per `ev.tenantId`.
- **Critical Risks:**
  1. Unprotected employee access to `/bookings/*`, `/conferencing/providers*`, and `/categories*` (IDOR & secret config overwrite risk within tenant).
  2. `hr_admin` sees all tenant users' personal `WorkspaceTodo` items in `GET /api/calendar/events` (`L696-764`).
  3. Substring `description.contains` checks for legacy metadata (`L443`, `L696`).
  4. `super_admin`/`tenant_admin` bypass on `visibility === "private"` events (`L558`).

---

## 9. Cross-Module Integrations Summary

- **Read Projections on `/api/calendar/events`:** `Holiday`, Approved `LeaveRequest`, active `WorkspaceTodo`.
- **Additional Projections ONLY on `CalendarService` (`/hr|me/calendar/events`):** `Meeting`, Birthdays, Work Anniversaries, `TrainingSession`, `CandidateInterview`, `CandidateOnboarding`.
- **Write Sync (`CalendarSyncService`):** Used by Projects (tasks/deadlines/sprints — **not** milestones), Leave, CRM (leads/deals), Helpdesk (SLAs), all impacted by silent child-table creation bugs (`sharedBy` & `CalendarEventReminder` fields).
- **Mail `.ics` Bridge:** `detectCalendarInviteInEmail` + `UserEmailEntityLink` (`calendar_event`) + UI event creation; no server `POST /api/calendar/import/ics`.
- **Not Integrated:** Attendance shifts, `ZoomMeeting`, `PayCalendar`, `StatutoryCalendarTask`.

---

## 10. Existing Add-on Architecture

- Core Calendar is an ungated Common App (`COMMON_APPS_REGISTRY`).
- Existing related Add-on slugs: `google-calendar` (`$39/mo`), `outlook-calendar` (`$39/mo`), `google-meet` (`$49/mo`), `meeting-hub` (`$49/mo`), `google-workspace` (`$149/mo`, Growth/Sovereign included), `internal-reminders` (Free System Add-on), and suite `calendar-bookings-conferencing-suite`.
- **Critical Blocker:** Paid Calendar slugs are seeded `status: "available"`, causing catalog/entitlement code to treat them as `platform_disabled`. `tenant-productivity-oauth.routes.ts` implements custom partial entitlement logic instead of `checkTenantEntitlement`.

---

## 11. Core vs. Premium Feature Separation Proposal

1. **Core Workspace Calendar (Remains Free / Core Platform):** Month/Week/Day/List/Year views (Web & Mobile), personal/team event CRUD, recurrence, sharing & RSVP, in-app reminders, core HRMS projections (Holidays, Approved Leaves, Birthdays/Anniversaries, Todos), standard `.ics` download, Google Calendar web quick-add link.
2. **Premium Calendar Add-on (`calendar-pro` / `calendar-bookings-conferencing-suite`):** Public booking pages & availability rules, real external video conferencing API room provisioning, room capacity/multi-resource conflict management, bi-directional Project/CRM/Helpdesk deadline automation, audit trails, email/push reminder escalation, role-scoped Team Calendar policies, `.ics` import, and iCal subscription feed tokens.
3. **External Calendar Provider Add-ons (`google-calendar`, `outlook-calendar`):** OAuth & 2-way synchronization, push webhooks, Free/Busy lookup, and multi-calendar mapping.

---

## 12. Test Coverage Summary

- **Total Existing Tests:** `2` assertions (`detectCalendarInviteInEmail`, `parseIcsEvent`) inside `server/src/tests/mail-module-features.test.ts`.
- **Missing Coverage:** `0` tests for Calendar CRUD, recurrence, conflicts, reminders, exports, bookings/conferencing, RBAC/IDOR, catalog/entitlement gating, CMS UI, or Mobile UI.

---

## 13. Critical Bugs & Technical Debt Consolidated

1. **`PUT /api/calendar/events/:id` (`L2019-2054`):** Uses raw virtual `rec-...` `:id` instead of `existing.id`, throwing `P2025` on series edits.
2. **`CalendarSyncService` (`L105-141`):** Silently fails creating reminders (`tenantId`/`userId`/`remindAt` invalid) and shares (missing `sharedBy`).
3. **`CalendarReminderScheduler` (`L358,382,429,488`):** Double-counted metrics, `"both"` channel false-positive `"sent"`, legacy meta skips email, and non-distributed lock.
4. **Timezone & Date Grouping Bugs:** Web `e.startDate.startsWith(dayStr)` mixes UTC timestamps with local dates; `"Asia/Kolkata"` hardcoded on Web & Mobile.
5. **`CalendarService` `/me/calendar/events` (`L628`):** Drops shared events, org visibility events, recurrence expansion, and `Meeting.meetingUrl`.
6. **UI Defects:** Raw attendee `recipientId` UUIDs in Web details (`L3260`), unused `isLoadingPrimary` & swallowed errors, unused `mode`/`title` props, missing `allDay`/RRULE in Web Edit, native `confirm()`, broken Chat/Pusher invalidation keys, and Mobile `getMyMeetings()` wrong endpoint (`/api/hr/meetings` -> 403).

---

## 14. Security Risks (Prioritized)

- **[CRITICAL]** Missing HR/Admin guards on `/api/calendar/conferencing/providers*`, `/bookings/types*`, `/bookings/appointments*`, `/categories*`, `/reminders/process-due`.
- **[HIGH]** `rawPrisma` bypasses automatic `tenant-isolation.extension.ts` safety net across Calendar services.
- **[HIGH]** `hr_admin` over-exposure to all employees' personal `WorkspaceTodo` items in `GET /api/calendar/events`.
- **[MEDIUM]** `tenant_admin` blocked from event share routes; `hr_admin` blocked from `DELETE /events/:id`; custom role permissions (`hrm.events.*`) ignored by hardcoded role arrays.
- **[MEDIUM]** `description.contains` substring matching for legacy share metadata; public `/public/bookings/*` routes lack route-level rate limiting.

---

## 15. Performance Concerns

- `GET /api/calendar/events` executes multiple uncached queries per month switch (`CalendarEvent`, `WorkspaceTodo`, `LeaveRequest`, `Holiday`), paired with a parallel composite `GET /api/hr|me/calendar/events` (which runs 10 queries!). Both fetch overlapping `CalendarEvent`, `Holiday`, `LeaveRequest`, and `WorkspaceTodo` rows redundantly.
- `BookingConferencingService` stores appointments inside `Setting` JSON blobs rather than indexed SQL tables.
- Mobile `getEligibleRecipients` fetches without `?q=` server search parameter (`take: 50` cap truncates directories > 50 users).

---

## 16. Recommended Target Architecture (For Phase 2 Implementation)

1. **Unify & Harden Backend Core:** Add strict RBAC middleware (`hrm.events.*` / `hrm.calendar.*`) + admin guards on `/categories`, `/bookings/*`, `/conferencing/*`; replace `rawPrisma` with tenant-scoped `prisma`; fix `PUT /events/:id`, `CalendarSyncService`, `CalendarReminderScheduler`, and `@@unique([tenantId, sourceModule, sourceId])`.
2. **Consolidate Single Composite Fetch Engine:** Eliminate duplicate double-fetching between `/api/calendar/events` and `/hr|me/calendar/events` via configurable projection flags and proper indexes.
3. **Add External Sync & Premium Booking Tables:** Promote bookings/appointments out of `Setting` JSON if high volume expected; add `ExternalCalendarConnection`, `ExternalCalendarMapping`, and `ExternalCalendarWebhook` models.
4. **Enforce Tiered Entitlements (`Core` vs `Premium Suite` vs `External Providers`):** Fix `"available"` -> `"active"` catalog state, register pricing/aliases, apply `requireEntitlement` on Booking/Conferencing/External Sync routes, and wrap gated UI features cleanly without breaking Core Calendar access.

---

## 17. Prioritized Development Roadmap (Pending User Approval)

| Priority | Workstream | Scope |
|---|---|---|
| **P0 — Critical Security & Bug Fixes** | Lockdown unprotected `/categories`, `/bookings/*`, `/conferencing/*`, `/reminders/process-due`; fix `PUT /events/:id` (`rec-...` bug), `tenant_admin`/`hr_admin` parity, `CalendarSyncService` child writes, `hr_admin` private Todo leak, and Mobile `getMyMeetings()` `/api/v1/me/meetings`. | Server + Mobile |
| **P1 — Core Reliability & UX Parity** | Fix timezone date-prefix grid bug, use `tenant.timezone`, resolve attendee names in Web details, restore Web loading/error UI, sync Web/Mobile Edit & Recurrence controls, fix Chat/Pusher cache invalidations, and fix `CalendarReminderScheduler` channel/metric bugs. | Web + Mobile + Server |
| **P2 — Add-on Catalog & Entitlement Readiness** | Flip `google-calendar`, `outlook-calendar`, `google-meet`, `meeting-hub` from `"available"` to `"active"`; add `commerce-pricing.config.ts` & `ADDON_ALIASES`; unify `tenant-productivity-oauth` entitlement checks via `checkTenantEntitlement`; gate premium routes & add `PlanGuard`/upgrade prompts cleanly. | Server + CMS |
| **P3 — External Calendar 2-Way Sync & `.ics` Import** | Build Google Calendar v3 & MS Graph Calendar 2-way sync adapters, `ExternalCalendarMapping`, webhook renewal, `.ics` import endpoint, and Calendar UI Sync panel + Mobile native `.ics` share (`expo-calendar`). | Full Stack |
| **P4 — Automated Verification Suite** | Add Vitest integration tests covering CRUD, recurrence, conflicts, RBAC/IDOR, reminder scheduling, `.ics` export/import, and mocked Google/Outlook sync. | `server/src/tests/` |
