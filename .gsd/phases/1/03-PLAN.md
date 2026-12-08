---
phase: 1
plan: 3
wave: 1
depends_on: []
files_modified:
  - server/prisma/schema.prisma
  - server/src/services/scheduler/managed-scheduler.service.ts
  - server/src/routes/managed-scheduler.routes.ts
  - server/src/index.ts
  - server/src/services/scheduler/__tests__/managed-scheduler.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "Every recurring platform job is registered in ManagedSchedulerService with durable execution history in PostgreSQL (ScheduledJobRun)"
    - "Failed jobs automatically retry with exponential backoff up to maxAttempts and transition to dead_letter status upon exhaustion"
    - "Super Admins and authorized Tenant Admins can inspect jobs, view execution logs, pause/resume schedules, and trigger Run Now via /api/scheduler"
    - "All 8 existing server/src/cron/* jobs continue executing cleanly via the managed scheduler instead of untracked raw setTimeout loops"
  artifacts:
    - "server/prisma/schema.prisma contains additive ScheduledJobRun model passing validate:schema-encoding"
    - "server/src/services/scheduler/managed-scheduler.service.ts exists and exports ManagedSchedulerService"
    - "server/src/routes/managed-scheduler.routes.ts exists and is mounted at /api/scheduler and /api/v1/scheduler in server/src/index.ts"
    - "server/src/services/scheduler/__tests__/managed-scheduler.test.ts passes under vitest"
  key_links:
    - "server/src/index.ts mounts managedSchedulerRouter and registers all 8 existing cron handlers into ManagedSchedulerService"
    - "managed-scheduler.service.ts persists job run lifecycle (running -> succeeded | retrying | dead_letter) to Prisma ScheduledJobRun"
---

# Plan 1.3: DB-Backed Managed Async Job Scheduler & Cron API

<objective>
Replace untracked raw `setTimeout`/`setInterval` cron loops in `server/src/index.ts` (and eliminate WorkDo's manual OS-level `php artisan` crontab requirement across AI Advisor, Recurring Invoices, Reminders, and Expiries) with a unified, DB-tracked **Managed Async Job Scheduler** supporting exponential retries, dead-letter visibility, pause/resume toggles, and manual "Run Now" triggers.

Purpose: Give operators observable, reliable background execution across all Master HRMS suites and unlock UI control from `/cronjob`.
Output: Additive `ScheduledJobRun` Prisma model, `ManagedSchedulerService`, `/api/scheduler` REST routes, and unit tests.
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- server/src/index.ts (lines 255-275 and 965-1200)
- server/prisma/schema.prisma (last 100 lines for naming conventions)
- server/src/cron/biometric-sync.ts
</context>

<tasks>

<task type="auto">
  <name>Add ScheduledJobRun Prisma model and generate Prisma client cleanly</name>
  <files>server/prisma/schema.prisma</files>
  <action>
    Add an additive `ScheduledJobRun` model at the end of `server/prisma/schema.prisma` (strictly UTF-8 without BOM — follow `scripts/validate_schema_encoding.cjs` rules!) with fields:
    - `id String @id @default(cuid())`
    - `jobKey String` (e.g., `biometric.auto_sync`, `ai.business_advisor.daily`, `billing.saas_renewals`)
    - `tenantId String?` (null for platform-wide jobs, populated for tenant-scoped jobs)
    - `triggerType String` (`scheduled` | `manual` | `retry`)
    - `status String` (`queued` | `running` | `succeeded` | `retrying` | `dead_letter`)
    - `attempt Int @default(1)`
    - `maxAttempts Int @default(3)`
    - `durationMs Int?`
    - `summaryJson Json?`
    - `errorMessage String?`
    - `nextRetryAt DateTime?`
    - `startedAt DateTime @default(now())`
    - `finishedAt DateTime?`
    Add composite indexes `@@index([jobKey, startedAt])`, `@@index([status, nextRetryAt])`, `@@index([tenantId, startedAt])`.
    Run `npm run validate:schema-encoding` and `npm --prefix server run prisma:generate` to confirm zero schema errors.
    AVOID: Modifying or dropping any existing Prisma models or writing non-UTF8 characters into `schema.prisma`.
  </action>
  <verify>npm run validate:schema-encoding && npm --prefix server run prisma:generate</verify>
  <done>Schema encoding check passes and Prisma client regenerates cleanly with `ScheduledJobRun` typed.</done>
</task>

<task type="auto">
  <name>Implement ManagedSchedulerService with overlap lock, exponential retry, and DLQ handling</name>
  <files>server/src/services/scheduler/managed-scheduler.service.ts, server/src/services/scheduler/__tests__/managed-scheduler.test.ts</files>
  <action>
    Implement `ManagedSchedulerService`:
    1. Registry API: `registerJob({ jobKey, name, category, scheduleLabel, intervalMs, dailyUtcHour?, dailyUtcMinute?, maxAttempts = 3, backoffBaseMs = 5000, tenantScoped = false, handler })`.
    2. Overlap protection: In-process concurrency guard per `jobKey` preventing duplicate simultaneous runs when a prior execution is still running.
    3. Execution engine: `triggerJob(jobKey, { triggerType, tenantId })` creates a `ScheduledJobRun` row (`running`), times execution, updates to `succeeded` with sanitized `summaryJson` on success, or on failure increments `attempt`, schedules exponential backoff retry (`backoffBaseMs * 2^(attempt-1)`) with status `retrying`, and marks `dead_letter` once `attempt >= maxAttempts`.
    4. Lifecycle controls: `startAll()`, `stopAll()`, `pauseJob(jobKey)`, `resumeJob(jobKey)`, `listJobs()` (merging registry metadata with latest `ScheduledJobRun` stats), `listRuns({ jobKey, status, tenantId, limit })`, and `retryDeadLetterRun(runId)`.
    5. Write Vitest tests in `managed-scheduler.test.ts` verifying: successful run recording, overlap prevention, retry-then-succeed behavior, dead-letter transition after maxAttempts exhaustion, and pause/resume gating.
    AVOID: Swallowing errors silently or leaking full stack traces with env secrets into `errorMessage` (truncate and redact bearer/key patterns).
  </action>
  <verify>npm --prefix server run test -- src/services/scheduler/__tests__/managed-scheduler.test.ts && npm run typecheck:server</verify>
  <done>All scheduler unit tests pass and TypeScript check exits 0.</done>
</task>

<task type="auto">
  <name>Create /api/scheduler routes and migrate existing server/src/index.ts cron hooks into ManagedSchedulerService</name>
  <files>server/src/routes/managed-scheduler.routes.ts, server/src/index.ts</files>
  <action>
    1. Create `server/src/routes/managed-scheduler.routes.ts` guarded by `requireAuth` + Super Admin check (using `requireSuperAdmin` or existing super-admin guard from `server/src/middleware/auth.ts` / `super-audit.ts`) exposing:
       - `GET /jobs` (list all registered jobs with schedule, paused state, last run, 24h failure count)
       - `GET /runs` (paginated run history filterable by `jobKey`, `status`)
       - `POST /jobs/:jobKey/run` (manual Run Now trigger)
       - `POST /jobs/:jobKey/pause` and `POST /jobs/:jobKey/resume`
       - `POST /runs/:runId/retry` (re-execute a dead-letter run)
    2. Mount `managedSchedulerRouter` in `server/src/index.ts` at `["/api/scheduler", "/api/v1/scheduler"]`.
    3. Register all 8 existing cron handlers (`biometric.auto_sync`, `biometric.reconcile`, `subscription.expiry_reminders`, `leave.compoff_expiry`, `documents.expiry_monitor`, `hr.probation_contract_expiry`, `hr.reporting_manager_sweep`, `billing.saas_lifecycle`, `compliance.complaint_followup`) into `ManagedSchedulerService` inside `server/src/index.ts` and call `ManagedSchedulerService.startAll()` on server boot (replacing the duplicate ad-hoc `setTimeout` blocks while preserving exact schedules!).
    AVOID: Running scheduler timers during `NODE_ENV === "test"` (guard `startAll()` so Vitest imports never hang on open timers).
  </action>
  <verify>npm run typecheck:server && npm run validate:routes</verify>
  <done>Server compiles cleanly, routes integrity check passes, and all existing crons are registered through ManagedSchedulerService.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm run validate:schema-encoding` passes
- [ ] `npm --prefix server run test -- src/services/scheduler/__tests__/managed-scheduler.test.ts` passes
- [ ] `npm run typecheck:server` and `npm run validate:routes` pass
- [ ] All existing cron schedules are preserved with durable DB run tracking
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
