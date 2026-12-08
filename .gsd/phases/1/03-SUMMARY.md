---
phase: 1
plan: 3
completed_at: 2026-12-08T07:38:30Z
duration_minutes: 13
status: complete
---

# Summary: Plan 1.3 — DB-Backed Managed Async Job Scheduler & Cron API

## Results

- **Tasks:** 3/3 completed
- **Commits:** 0 (deferred to orchestrator wave commit)
- **Verification:** Passed (all backend checks exit 0; pre-existing unrelated CMS dead route noted under `validate:routes`)

---

## Tasks Completed

| Task | Description | Commit | Status |
|------|-------------|--------|--------|
| 1 | Add additive `ScheduledJobRun` Prisma model and regenerate Prisma client | — (wave commit) | Complete |
| 2 | Implement `ManagedSchedulerService` with overlap lock, exponential backoff retry, DLQ handling, secret redaction, and unit tests | — (wave commit) | Complete |
| 3 | Create `/api/scheduler` routes and migrate all existing `server/src/index.ts` cron handlers into `ManagedSchedulerService` | — (wave commit) | Complete |

---

## Files Changed

| File | Change Type | Description |
|------|-------------|-------------|
| `server/prisma/schema.prisma` | Modified | Added additive `ScheduledJobRun` model (`@@map("scheduled_job_runs")`) with composite indexes `[jobKey, startedAt]`, `[status, nextRetryAt]`, and `[tenantId, startedAt]`, encoded in clean UTF-8 without BOM. |
| `server/src/services/scheduler/managed-scheduler.service.ts` | Created | Implemented `ManagedScheduler` / `ManagedSchedulerService`, `PrismaScheduledJobRunStore` (backed by `rawPrisma.scheduledJobRun` with graceful in-memory fallback), `InMemoryScheduledJobRunStore`, overlap concurrency locks (per `jobKey` or `jobKey:tenantId`), exponential backoff retry (`backoffBaseMs * 2^(attempt-1)`), `dead_letter` transition, `retryDeadLetterRun`, pause/resume gating, and `sanitizeErrorMessage` / `sanitizeSummaryJson` secret redaction. |
| `server/src/routes/managed-scheduler.routes.ts` | Created | Added `managedSchedulerRouter` exposing `GET /jobs`, `GET /runs`, `POST /jobs/:jobKey/run`, `POST /jobs/:jobKey/pause`, `POST /jobs/:jobKey/resume`, and `POST /runs/:runId/retry` guarded by `requireAuth`, `requireSuperAdmin` (for global pause/resume), and fail-closed Workspace/Tenant Admin tenant scoping for `tenantScoped` jobs. |
| `server/src/index.ts` | Modified | Mounted `managedSchedulerRouter` at `["/api/scheduler", "/api/v1/scheduler"]`, registered all 9 existing cron schedules (`biometric.auto_sync`, `biometric.reconcile`, `subscription.expiry_reminders`, `leave.compoff_expiry`, `documents.expiry_monitor`, `hr.probation_contract_expiry`, `hr.reporting_manager_sweep`, `billing.saas_lifecycle`, `compliance.complaint_followup`) via `ManagedSchedulerService`, replaced ad-hoc `setInterval`/`setTimeout` blocks with `ManagedSchedulerService.startAll()` guarded by `!isServerless && process.env.NODE_ENV !== "test"`, and added `ManagedSchedulerService.stopAll()` to graceful shutdown. |
| `server/src/services/scheduler/__tests__/managed-scheduler.test.ts` | Created | Added 11 Vitest unit and HTTP router tests covering run persistence, secret redaction, overlap prevention (platform & per-tenant), exponential backoff retry-then-succeed, dead-letter exhaustion + DLQ retry, pause/resume gating, UTC schedule math, and Super Admin vs Workspace Admin vs Employee RBAC isolation. |

---

## Deviations Applied

None — executed strictly within declared `files_modified`.

---

## Verification

| Check | Status | Evidence |
|-------|--------|----------|
| `npm run validate:schema-encoding` | Pass | `PASS: server\prisma\schema.prisma (Clean UTF-8, no BOM)` (exit 0) |
| `npm --prefix server run prisma:generate` | Pass | `Generated Prisma Client (v5.22.0)` with `ScheduledJobRun` model (exit 0) |
| `npm --prefix server run test -- src/services/scheduler/__tests__/managed-scheduler.test.ts` | Pass | `1 passed (1)`, `11 passed (11)` in 666ms (exit 0) |
| `npm run typecheck:server` | Pass | `tsc -p tsconfig.json --noEmit` completed with 0 errors (exit 0) |
| `npm run validate:routes` | Pre-existing CMS fail (outside scope) | `CMS/src/components/addons/tenant-addon-storefront.tsx: 1 dead route(s): /me/vernacular` (696/697 routes pass; file untouched by Plan 1.3 and outside `files_modified`) |

---

## Notes

- `ScheduledJobRun` uses `rawPrisma.scheduledJobRun` with an automatic in-memory fallback if `DATABASE_URL` is absent or the new table has not yet been pushed via `prisma db push` / migration. Run `npm --prefix server run prisma:push` (or create a Prisma migration) when applying Wave 1 schema changes to PostgreSQL.
- `validate:routes` flagged 1 pre-existing dead route (`/me/vernacular`) in `CMS/src/components/addons/tenant-addon-storefront.tsx` — left untouched per strict `files_modified` isolation rules (should be resolved by the CMS/Marketplace plan in Phase 1).
