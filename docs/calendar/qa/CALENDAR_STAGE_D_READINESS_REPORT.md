# MasterHRMS Unified Calendar — Stage D Readiness Report

**Audit Date:** 2026-12-16  
**Baseline Assessed:** P0 + P1 Stage A + P1 Stage B + P1 Stage C  
**Target Gate:** Authorization to Begin Stage D (Web/Mobile UX Hardening, Parity & Realtime Integration)

---

## 1. Stage D Readiness Verdict

### Verdict: **`NOT READY`**

MasterHRMS Unified Calendar is **NOT READY** for clean Stage D UI/UX implementation without first resolving **3 newly discovered P0 Critical security vulnerabilities**, **multiple P1 backend contract/data-integrity defects**, and a **Mobile TypeScript build break (`TS1382`)**.

Stage D focuses on Web & Mobile UX corrections, realtime invalidation, and cross-platform parity. Building Stage D UI features on top of broken backend contracts (such as `DELETE` ignoring `recurrenceScope`, `/hr/calendar` dropping `recipientIds`, `Employee.id` share mismatches, Todo IDOR, ICS/CSV leaks, or a broken `mobile-app` TypeScript build) would embed unsafe behavior and cause rework.

---

## 2. Release & Gate-Blocking Defect Summary

### Immediate Blockers (Must Fix Before or Immediately at Start of Stage D)
1. **`CAL-DEF-001` (P0 Security):** Cross-user horizontal IDOR in `TodoService.updateTaskStatus` (`todo.service.ts:340-360`) and over-broad `DELETE /v1/hr/todo/items/:id` (`hr-collaboration.routes.ts:365-373`).
2. **`CAL-DEF-002` (P0 Security):** Privacy leak of all employees' personal Todos in Admin ICS/CSV exports + missing explicit `DENY` check (`collectAuthorizedExportEvents` `calendar.routes.ts:3838-3943`).
3. **`CAL-DEF-003` (P0 Security):** CRLF injection in ICS export (`URL:`, `RRULE:`, `ORGANIZER:MAILTO:`) and missing formula neutralization in CSV export (`calendar-export.service.ts:200,212,217,300-308`).
4. **`CAL-DEF-015` (Mobile Build Blocker):** `mobile-app` `npx tsc --noEmit` exits `2` (`components/hr/enterprise-addon-panels.tsx:380,64` `TS1382`).
5. **`CAL-DEF-008` / `CAL-DEF-007` / `CAL-DEF-009` / `CAL-DEF-010` (P1 Backend Integrity & Auth):**
   - `DELETE` ignores `recurrenceScope` & `recurringSeriesId` lacks `onDelete: Cascade`.
   - `hr-collaboration` drops `recipientIds` on create; `me-collaboration` ignores `isHR: false`.
   - `calendar-auth.ts` explicit `DENY` checks only index `0`.
   - Share `recipientId` accepts `Employee.id` / `"all"` instead of canonical `User.id`.
   - Conflict checks skip recurrence expansion & `MeetingAttendee`; `this_occurrence`/`this_and_following` omit advisory locks.
   - `POST /conferencing/rooms` lacks admin guard (`CAL-DEF-004`).

---

## 3. Defects Specifically Owned by Stage D Execution (Once Backend Blockers & Build Clear)

- **Web (`CMS/`):** Fix `/calendar` 403 call, implement Stage B `GET /events/:id` detail hydration, remove raw `{s.recipientId}` UUID display, fix `{ data }` share response parsing, replace UTC `startsWith(dayStr)` bucketing with timezone-aware grouping, add Edit Recurrence/`allDay` UI & preserve `recurrenceScope` on override, fix Chat/Pusher/Socket.IO realtime keys, add `/book/[tenantId]/[slug]` Web page & fix `hr/meetings` copy link, fix `WorkspaceShell.tsx` & `mail-utility-panel.tsx`, resolve 65 ESLint issues (`CAL-DEF-011`..`CAL-DEF-014`, `CAL-DEF-019`).
- **Mobile (`mobile-app/`):** Fix `TS1382` & `HrMeetingsPanel` organizer 400 payload, align Conflict response `{ attendeeConflicts, roomConflict }` & hide `"Schedule Anyway"` from non-admins, fix push deep links (`/hr/calendar`, `/me/meetings`), call Stage B `GET /events/:id` in detail/edit sheets, fix `mergeCalendarEvents` duplicates & reachable `ErrorState`, preserve multi-reminders & recurrence on edit, fix `Asia/Kolkata` / UTC-negative `@db.Date` shift, replace hardcoded chips & slice truncation (`CAL-DEF-015`..`CAL-DEF-017`, `CAL-DEF-019`).

---

## 4. Verification Gaps Remaining Outside Code

- **Isolated Test Database (`TEST_DATABASE_URL` UNSET):** Live multi-connection PostgreSQL concurrency validation for Stage C (`pg_try_advisory_xact_lock`) and live authenticated E2E UI verification across Web Playwright & Mobile simulator remain **PENDING / BLOCKED** until a local test DB is provisioned.
