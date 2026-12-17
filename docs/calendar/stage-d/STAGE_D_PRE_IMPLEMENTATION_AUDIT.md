# MASTERHRMS Calendar Stage D — Pre-Implementation Forensic Audit

**Date:** 2026-12-16  
**Stage:** Stage D — Calendar Web UI & Functional Implementation  
**Baseline Reviewed:** `P0`, `Stage A`, `Stage B`, `Stage C`, `Pre-Stage D` (`3774e2a1`)  
**Workspace Root:** `/Users/apple/Documents/hrms`

---

## 1. Executive Summary

Following Pre-Stage D completion (`docs/calendar/pre-stage-d/PRE_STAGE_D_FINAL_READINESS_REPORT.md`), the MasterHRMS Calendar platform provides a hardened core backend (`server/src/routes/calendar.routes.ts`, `server/src/services/calendar*.ts`, `server/src/services/booking-conferencing.service.ts`), foundational Web UI (`CMS/src/components/calendar/unified-calendar-app.tsx`), and verified Mobile parity utilities (`mobile-app/`).

However, a fresh forensic audit across `server/`, `CMS/`, `mobile-app/`, and `docs/calendar/` identified **critical runtime, security, UX, and functional gaps** that must be accounted for in Stage D:

1. **Public Booking Runtime Blocker (`server/src/routes/calendar.routes.ts:80-98`):**
   - `assertActivePublicTenant` queries `db.tenant.findUnique({ where: { id: tenantId }, select: { id: true, status: true } })`.
   - In `server/prisma/schema.prisma` (`model Tenant`, lines `73-220`), `Tenant` has **no `status` field** (`status` belongs to `TenantSubscription` via `subscription`).
   - Mocked Vitest tests passed because their in-memory tenant mock contained `status: "active"` and ignored Prisma `select`, whereas live PostgreSQL requests to all 4 `/api/calendar/public/bookings/*` routes throw `PrismaClientValidationError` (`500`).
   - **Action in Stage D (without schema changes):** Remediate `assertActivePublicTenant` in `server/src/routes/calendar.routes.ts` to query `Tenant.id` + `subscription: { select: { status: true } }` (also safely supporting unit mocks) so `/book/[tenantId]/[slug]` operates reliably against real PostgreSQL.

2. **Public Booking Web Route Absent (`CMS/src/app/book/[tenantId]/[slug]/page.tsx`):**
   - `CMS/src/app/(workspace)/hr/meetings/page.tsx` generates public links in the format `/book/${tenantId}/${slug}`, but no Next.js App Router page exists at `CMS/src/app/book/[tenantId]/[slug]/page.tsx`. Opening any copied booking link currently returns `404`.

3. **Security & Cross-Tenant Gaps in Adjacent Meeting & Booking Flows (`server/src/services/meeting.service.ts`, `me-meetings.routes.ts`, `hr-meetings.routes.ts`, `booking-conferencing.service.ts`):**
   - `MeetingService.updateActionItemStatus` (`L316-325`), `MeetingService.updateMeetingStatus` (`L231-237`), and `MeetingService.respondRsvp` (`L239-267`) perform mutations without verifying `tenantId` or employee ownership/invitation, creating a cross-tenant/cross-user IDOR on `PATCH /api/me/meetings/action-items/:id`, `POST /api/me/meetings/:id/rsvp`, and `POST /api/hr/meetings/:id/cancel`.
   - `hrMeetingsRouter` mutating middleware (`L18-38`) checks role/permission inclusion without enforcing explicit `DENY` (`UserPermissionOverride`), and `GET /overview` / `GET /rooms` / `GET /types` / `GET /:id` lack employee/RBAC read guards. Also `MeetingService.getOverview` counts `status: "open"` while `schema.prisma` and `hr-meetings.routes.ts` use `"not_started"`.
   - `BookingConferencingService.provisionMeetingRoom` (`L1425`) gates on `configured` rather than `configured && enabled`, and `computeAvailableSlots` / `bookAppointment` do not reject past dates or elapsed time slots.

4. **Calendar Web UI Architecture & Functional Gaps (`CMS/src/`):**
   - `CMS/src/components/calendar/unified-calendar-app.tsx` (`4,082` LOC monolith) lacks:
     - **Year view**, true **hourly Week & Day time-slot grids**, and Month **`+N more`** overflow popover.
     - **Tenant timezone propagation** into `resolveEffectiveTimeZone` (`profile?.tenant?.timezone` omitted) and IANA dropdown selector (currently plain `<Input>`).
     - **Multi-day / overnight creation & editing** (single `date` field only, blocks `endTime <= startTime` in Create/Edit).
     - **Edit-mode attendee/share management** (only post-save via Details) and **all 3 recurrence scopes** in `DELETE` and `RecurrenceScopeModal` (`this_occurrence`, `this_and_following`, `entire_series`).
     - **Proactive conflict check** (`POST /api/calendar/check-conflicts`), **permission-gated conflict override** on UI, **recurrence preview** (`POST /api/calendar/recurrence/preview`), and **`?eventId=` deep-link hydration**.
     - **Dynamic sidebar categories** (static 11-item list omits `"todo"` & custom DB categories; Source filter omits `"todo"`, `"crm"`, `"project"`, `"helpdesk"`; `createCategoryMutation` omits `label`).
     - **Clean UI dialogs & navigation** (`window.confirm` at `L1390, L3832` and `window.location.href` at `L3744, L3759`), plus truthful details metadata (non-shared `"team"`/`"organization"` events labeled `"Private Event"`; Audit Trail shown on composite Holiday/Leave rows; `compositeError` omitted from banner; `"Calendar Info"` button displays static Pusher toast).
   - `CMS/src/app/(workspace)/me/meetings/page.tsx` and `me/meetings/action-items/page.tsx` directly re-export HR pages instead of integrating `/api/v1/me/meetings*` RSVP, join, and employee-scoped action-item workflows.
   - `CMS/src/components/email/mail-utility-panel.tsx:1097,1099` still renders `<option value="shared">` and `<option value="public">` while casting to `"private" | "team" | "organization"`, causing invalid visibility submission from Webmail.
   - `CMS/src/lib/socket.ts` reads mismatched payload fields (`data?.eventTitle`, `data?.sharedByName`, `data?.responderName`, `data?.status`, `data?.message` instead of backend `title`, `organizer`, `attendeeName`, `rsvpStatus`, `reminderText`), uses non-deterministic `Date.now()` IDs without `linkTo`, and omits invalidating `["hr-meetings"]`, `["chat-upcoming-meetings"]`, and `["calendar-booking-appointments"]`, plus `leave:updated` omits Calendar keys (`["calendar-events"]`, `["hr-calendar-composite-events"]`, `["me-leave-team-calendar"]`).
   - Multiple calendar-adjacent widgets (`tasks-calendar-view.tsx`, `me/leave/team-calendar/page.tsx`, `hr/payroll/calendar/page.tsx`, `me/leave/applications/page.tsx`) still call `.toISOString().slice(0, 10)` on local `Date` objects, causing UTC-negative day shifts.

---

## 2. Preserved Foundations (P0, Stage A, Stage B, Stage C, Pre-Stage D)

Stage D strictly preserves:
- **Core vs Add-on Boundary:** Built-in Calendar, Rooms, Public Booking, Standard Conferencing (`jitsi` + Hub configuration), Reminders, Recurrence, and Exports require **no** paid add-on (`google-calendar`, `outlook-calendar`, `ios-calendar` remain separate external sync add-ons).
- **Explicit `DENY` Precedence & Privacy:** `resolveCalendarActor`, `UserPermissionOverride` explicit `DENY`, private-event non-bypass for HR/Tenant Admins, personal `WorkspaceTodo` strict owner/assignee isolation, and sanitized ICS/CSV exports.
- **Canonical Timezone & Recurrence Arithmetic:** IANA validation, `explicit -> tenantTimezone -> UTC` fallback, DST wall-clock preservation, `@db.Date` UTC-midnight preservation, and exact recurrence scopes (`this_occurrence`, `this_and_following`, `entire_series`).
- **Scheduler Reliability:** Pre-auth constant-time cron endpoint (`/api/calendar/reminders/process-due`), advisory locks, per-channel & per-user checkpointing, `customScheduledAt` preservation on relative reschedules.
- **No Fabricated Conferencing URLs:** `PROVIDER_NOT_CONFIGURED` (`422`) and `isSimulated` / `readiness: "planned" | "live"` honesty remain enforced; Stage D does **not** implement fake OAuth or live third-party provider SDK provisioning.

---

## 3. Repository & Tooling Observations

- **Active Web App:** `CMS/` (Next.js `16.1.6`, React `19.2.0`, Tailwind CSS v4, Radix UI + shadcn primitives, `@tanstack/react-query` `^5.104.5`).
- **Dead Root `src/`:** Contains only `.DS_Store` folders; excluded by `tsconfig.json` and workspace scripts.
- **Database Governance:** `server/.env` connects to remote Supabase (`aws-0-ap-south-1.pooler.supabase.com`). In strict compliance with Governance Section 3.2:
  - **Zero** Prisma schema changes, migrations, `db push`, or remote DB test mutations will be performed.
  - All automated backend and frontend tests will run cleanly in isolated local Vitest / Node test harnesses (plus mocked browser Playwright verification or read-only checks where local server is inspected).
- **CMS Test Runner:** `CMS/package.json` currently has no `test` script (`node --test CMS/src/tests/calendar-*.test.ts` runs 14 tests; workspace root already provides `vitest` and `playwright`). We can wire a clean `test` script in `CMS/package.json` (or run `node --test` + `vitest` cleanly) without introducing external network dependencies.

---

## 4. Schema & Deferral Constraints Identified

1. **Booking & Availability JSON Storage (`Setting` table):** `BookingTypeRecord[]` and `StoredBookingAppointment[]` remain JSON arrays inside `Setting` (`group: "booking_conferencing"`). `pg_advisory_xact_lock` serializes concurrent writes per tenant TX, but lacks a SQL partial unique constraint on `(tenantId, hostUserId, startDate)` and relational pagination (`PRE_STAGE_D_SCHEMA_CHANGE_PROPOSAL.md` Proposal 2). Documented in Web UI & Stage D reports without claiming DB-constraint atomicity.
2. **Recurring Series Cascade (`CalendarEvent.recurringSeriesId`):** Still a scalar column without DB `ON DELETE CASCADE` (`PRE_STAGE_D_SCHEMA_CHANGE_PROPOSAL.md` Proposal 1). App-layer transactional delete remains authoritative.
3. **External Calendar Sync & Conferencing APIs (Stages E/F / P2/P3):** Real 2-way Google Calendar / Outlook Graph / CalDAV sync, `.ics` bulk import persistence if unbacked, and live Zoom/Google Meet/MS Teams/Zoho REST provisioning remain out of Stage D scope and must display explicit readiness states (`PROVIDER_NOT_CONFIGURED`, `isSimulated` / `readiness: "planned"`, or stub status).
