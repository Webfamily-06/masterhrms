# MasterHRMS Unified Calendar — QA Pre-Audit

**Audit Date:** 2026-12-16  
**Execution Mode:** READ-ONLY QA (Zero source edits, zero schema/migration changes, zero production/remote DB mutations, zero commits/deployments)  
**Baseline Evaluated:** P0 + P1 Stage A + P1 Stage B + P1 Stage C  
**Target Stage Gate:** Stage D Readiness Assessment

---

## 1. Repository Architecture Overview

The MasterHRMS monorepo contains three primary application workspaces and one shared audit/planning documentation tree:

| Workspace | Stack | Role in Calendar Module | Verified TypeScript / Test Baseline |
|---|---|---|---|
| `server/` | Node.js, Express, TypeScript, Prisma (PostgreSQL), Vitest | Calendar REST APIs, composite HR/ME collaboration feeds, recurrence engine, timezone engine, reminder scheduler, conflict checks, ICS/CSV export, booking & conferencing, RBAC | `npx tsc --noEmit` exit `0`; Vitest `19/19` files, `97/97` tests passed (`51/51` Calendar, `46/46` Mail regression) |
| `CMS/` | Next.js (App Router), React, TypeScript, React Query, Socket.IO, Pusher | Web workspace Calendar UI (`unified-calendar-app.tsx`), `/hr/meetings`, `/me/meetings`, booking/conferencing admin tabs, chat & mail quick-create triggers | `npx tsc --noEmit` exit `0`; ESLint on Calendar/Meetings files exit `1` (`65` issues: `46` errors, `19` warnings); `0` frontend test files |
| `mobile-app/` | Expo / React Native, Expo Router, React Query | Unified Mobile Calendar (`app/apps/calendar.tsx`), detail/form sheets (`calendar-event-detail.tsx`, `calendar-event-form.tsx`), HR/ESS parity panels, push deep links | `npx tsc --noEmit` exit `2` (`TS1382` in `components/hr/enterprise-addon-panels.tsx:380,64`); `0` mobile test files |
| `docs/calendar/` | Markdown architecture & verification reports | 15 P0/audit baseline docs + 35 `p1/` reports (`Stage A`, `Stage B`, `Stage C`) | Read-only baseline reference |

---

## 2. Calendar Entry Points & Route Map

### Backend Entry Points
- **Primary Calendar Router (`/api/calendar`):** `server/src/routes/calendar.routes.ts` (`4,212` LOC)
  - Public Booking endpoints (`lines 157-236`): `GET /public/bookings/:tenantId/types`, `GET /public/bookings/:tenantId/:slug`, `POST /public/bookings/:tenantId/:slug/book`, `POST /public/bookings/:tenantId/cancel/:cancelToken`
  - Pre-auth Internal Cron / Admin Manual Dispatch (`line 246`): `ALL /reminders/process-due`
  - Categories (`lines 407-519`): `GET /categories`, `POST /categories`, `PUT /categories/:id`, `DELETE /categories/:id`
  - Eligible Recipients (`line 555`): `GET /eligible-recipients`
  - Events & Collaboration (`lines 665-3793`): `GET /events`, `GET /events/:id`, `POST /events`, `PUT /events/:id`, `POST /events/:id/cancel`, `POST /events/:id/rsvp`, `DELETE /events/:id`, `POST /events/:id/share`, `DELETE /events/:id/share/:recipientId`, `GET /rooms`, `POST /check-conflicts`, `POST /recurrence/preview`, `GET /events/:id/audit-logs`
  - Export & Sync (`lines 3946-4055`): `GET /export/ics`, `GET /export/google-csv`, `GET /events/:id/export/ics`, `POST /google-sync` (stub), `GET /google-sync/status` (stub)
  - Bookings & Conferencing Admin (`lines 4076-4196`): `GET/POST/PUT/DELETE /bookings/types(/:id)`, `GET /bookings/appointments`, `POST /bookings/appointments/:id/cancel`, `GET/PUT /conferencing/providers(/:providerId)`, `POST /conferencing/rooms`
- **HR Collaboration Router (`/api/v1/hr`):** `server/src/routes/hr-collaboration.routes.ts` (`lines 1-401`) — `/calendar/events` (`GET/POST/DELETE`), `/todo/items` (`GET/POST/PATCH status/DELETE`), `/notifications` (`GET`)
- **Employee Collaboration Router (`/api/v1/me`):** `server/src/routes/me-collaboration.routes.ts` (`lines 1-315`) — `/calendar/events` (`GET/POST/DELETE`), `/todo/items` (`GET/POST/PATCH status/DELETE`), `/notifications` (`GET`)

### Web (`CMS/`) Entry Points
- Workspace Calendar Pages: `CMS/src/app/(workspace)/hr/calendar/page.tsx`, `CMS/src/app/(workspace)/me/calendar/page.tsx`
- Shared Calendar Component: `CMS/src/components/calendar/unified-calendar-app.tsx` (`3,716` LOC)
- Meetings & Booking/Conferencing UI: `CMS/src/app/(workspace)/hr/meetings/page.tsx`, `CMS/src/app/(workspace)/me/meetings/page.tsx`
- Cross-Module Entry Points: `unified-chat-app.tsx`, `mail-utility-panel.tsx`, `WorkspaceShell.tsx`, `socket.ts`

### Mobile (`mobile-app/`) Entry Points
- Main Screen: `mobile-app/app/apps/calendar.tsx` (`1,378` LOC)
- Modal Sheets: `mobile-app/app/sheets/calendar-event-detail.tsx` (`574` LOC), `mobile-app/app/sheets/calendar-event-form.tsx` (`1,095` LOC)
- Utilities & Services: `mobile-app/utils/calendar.ts` (`284` LOC), `hrms-api.ts`, `push-notifications.ts`, `reanimated-notifications-center.tsx`, `navigation-registry.ts`, `app/_layout.tsx`
- Enterprise & ESS Panels: `components/hr/enterprise-addon-panels.tsx` (`HrMeetingsPanel`), `ess-parity-panels.tsx`

---

## 3. Service Dependency & Database Model Map

### Core Backend Services & Libraries
- `server/src/lib/calendar-auth.ts`: Calendar authorization, `DENY` precedence, share/visibility resolution, HR admin checks
- `server/src/lib/calendar-timezone.ts`: Validated IANA timezone normalization and wall-clock conversion
- `server/src/lib/calendar-feed-helpers.ts`: Canonical feed assembly and helpers
- `server/src/services/calendar.service.ts`: Composite HR/ME Calendar aggregation (`CalendarService.getEvents`, `createEvent`)
- `server/src/services/calendar-recurrence.service.ts`: DST-safe RRULE occurrence expansion and exception matching
- `server/src/services/calendar-export.service.ts`: RFC 5545 ICS and Google CSV generation
- `server/src/services/calendar-reminder.scheduler.ts`: Reminder polling, locking, retry, and delivery dispatch
- `server/src/services/calendar-conflict.service.ts`: Attendee and meeting room conflict checking (`checkConflicts`)
- `server/src/services/booking-conferencing.service.ts`: Booking types, appointments, conferencing provider config, and simulated room provisioning
- `server/src/services/todo.service.ts`: `WorkspaceTodo` & `MeetingActionItem` persistence (`updateTaskStatus`)
- `server/src/services/ecosystem/calendar-sync.service.ts`: Cross-module calendar synchronization
- `server/src/services/unified-catalog.service.ts`: Provider add-on catalog and readiness metadata

### Core Database Storage
- Dedicated Calendar tables: `CalendarEvent`, `CalendarEventShare`, `CalendarEventReminder`, `MeetingRoom`, `Meeting`, `MeetingAttendee`, `MeetingActionItem`, `WorkspaceTodo`
- JSON-blob backed via `Setting`: Calendar categories, `BookingType`, `AppointmentBooking`, Conferencing provider configurations

---

## 4. Existing Test Inventory & Execution Constraints

### Executed Static & Unit/Integration Suite
- `server` TypeScript: `npx tsc --noEmit` -> Pass (`0` errors)
- `server` Vitest (`.\node_modules\.bin\vitest.cmd run --passWithNoTests --no-file-parallelism`): Pass (`19/19` files, `97/97` tests in `19.80s`; Calendar P0 `17/17`, Stage A `13/13`, Stage B `8/8`, Stage C `13/13`, Mail regression `46/46`)
- `CMS` TypeScript: `npx tsc --noEmit` -> Pass (`0` errors)
- `CMS` ESLint (Calendar/Meetings scope): Fail (`65` issues: `46` errors, `19` warnings)
- `mobile-app` TypeScript: Fail (exit `2`, `TS1382` in `components/hr/enterprise-addon-panels.tsx:380,64`)
- `CMS` & `mobile-app` Automated Tests: `0` test/spec files present in either workspace.

### QA Execution Constraints
1. **No Isolated Test Database (`TEST_DATABASE_URL` UNSET):** `DATABASE_URL` points to remote Supabase (`aws-0-ap-south-1.pooler.supabase.com:6543`). Per strict governance, no live DB writes or multi-connection PostgreSQL concurrency runs were executed against it.
2. **Screenshots (`docs/calendar/qa/screenshots/web/` and `mobile/`):** Directories created empty; live authenticated Web Playwright and Mobile simulator screenshots are **PENDING / BLOCKED** awaiting an isolated local test database.
3. **Read-Only Guarantee:** Zero application source files, tests, configs, or schemas were modified during this audit.
