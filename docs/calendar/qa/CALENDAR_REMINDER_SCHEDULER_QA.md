# MasterHRMS Unified Calendar — Reminder Scheduler QA Report

**Audit Scope:** `server/src/services/calendar-reminder.scheduler.ts`, `server/src/routes/calendar.routes.ts` (`ALL /reminders/process-due`), Stage C locking/idempotency/retry/Todo cleanup

---

## 1. Stage C Automated Test Results

Running `.\node_modules\.bin\vitest.cmd run --passWithNoTests --no-file-parallelism` in `server/` executed **all 6 Stage C test suites (`13/13` tests passed)**:
- `scheduler` suite: **2/2 passed**
- `concurrency` suite: **2/2 passed**
- `delivery` suite: **3/3 passed**
- `todo` suite: **3/3 passed**
- `cron` suite: **1/1 passed**
- `timezone` suite: **2/2 passed**

---

## 2. Scheduler Capabilities & Remaining QA Gaps

| Control Area | Implementation / Test Evidence | QA Status | Defects / Caveats |
|---|---|---|---|
| **Pre-Auth Serverless Cron Endpoint (`ALL /reminders/process-due`)** | `calendar.routes.ts:246` enforces `evaluateInternalCronAuth`, method/Content-Type/tenantId validation, and falls back to `requireAuth -> resolveTenantContext -> REMINDER_PROCESS_ADMIN_GUARD` | **PASS (Mock/Unit)** | Stage C cron test passed (`1/1`) |
| **Multi-Instance Advisory Lock (`pg_try_advisory_xact_lock`) & Channel Idempotency (`channelStatus`)** | Verified at logic/mock level by Stage C `concurrency` (`2/2`) and `delivery` (`3/3`) | **IMPLEMENTED_BUT_UNVERIFIED (Live DB)** | **Live multi-connection PostgreSQL concurrency test BLOCKED** (`TEST_DATABASE_URL` unset; remote Supabase must not be written to — `CAL-DEF-020`) |
| **Recurring Exception Cancellation Reminder Invalidation (`CAL-DEF-008`)** | `POST /events/:id/cancel` `this_occurrence` (`calendar.routes.ts:3048-3121`) | **FAIL** | Does not invalidate/cancel reminders tied to an exception when canceling a single occurrence; `PUT this_occurrence` omits creating `CalendarEventReminder` DB rows (`2461-2572`) |
| **Notification Deep Link Targets (`CAL-DEF-018`)** | `calendar.routes.ts:2052, 2927, 3191, 3327, 3583` | **FAIL** | Reminder/event notification `actionUrl` hardcodes `/hr/calendar` even for ESS Employees, causing `403` on Web and broken routes (`[module].tsx`) on Mobile |
| **Mobile Multi-Reminder Destruction (`CAL-DEF-017`)** | `mobile-app/app/sheets/calendar-event-form.tsx` | **FAIL** | Editing any event with multiple reminders truncates to `reminders[0]`, discarding secondary reminders |
| **Stage C Schema & Live Migration Verification (`CAL-DEF-020`)** | Schema columns & indexes | **PENDING** | Awaiting local Postgres verification (`TEST_DATABASE_URL`) |
