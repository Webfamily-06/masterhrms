# MASTERHRMS — Batch S-0 Implementation Report
## Production Database Safety Guardrails (Code-Only)

**Date:** 2026-12-29  
**Scope:** Batch S-0 exclusively (Code-Only Safety Guardrails — zero database migrations, zero `.env` changes, zero Docker/staging infrastructure changes, zero production SQL execution)  
**Shared Supabase Production Target:** `ofzbhbcnizyegroggkxl` (`aws-0-ap-south-1.pooler.supabase.com`)

---

## 1. Executive Status Summary

| Workstream | Implementation Status | Classification | Notes |
|---|---|---|---|
| **3A. Production DB Safety Guard** | `server/src/lib/db-safety-guard.ts` + `scripts/db-safety-guard.cjs` implemented | `VERIFIED` | Operation-level protection preserving `normal_app_connection` in dev while blocking destructive CLI/rollback/seed/test ops against `ofzbhbcnizyegroggkxl`. |
| **3B. Environment Loading Protection** | `server/src/lib/db-url.ts`, `server/src/index.ts`, `server/vitest.config.ts`, `server/src/tests/vitest-safety.setup.ts` | `VERIFIED` | Blocks automatic `.env`/`server/.env` loading during tests AND prevents `@prisma/client`'s internal `dotenv` loader from silently pulling prod credentials into Vitest. |
| **3C. Prisma CLI Command Protection** | `scripts/guard-db-command.cjs` wired in `package.json` and `server/package.json` + 4 custom DDL scripts guarded | `VERIFIED` | `db push`, `migrate dev`, `migrate reset` unconditionally fail closed on prod; `migrate deploy` & `studio` require explicit maintenance approval; `prisma:generate` & builds preserved. |
| **3D. Destructive Rollback Script Protection** | `wave2_1_rollback.js`, `wave2_2_rollback.js`, `revert_a3_6_governance_migration.cjs` | `VERIFIED` | Dry-run is now default on all 3 scripts; prints exact affected tables/indexes/columns; requires `--execute --confirm-destructive-ddl` + prod maintenance approval vars. |
| **3E. Seed Script Protection** | `seed.js`, `seed-tutorial-tenant.mjs`, `seed-employee-episode.mjs`, plus 5 TS seed scripts | `VERIFIED` | `seed.js` NEVER overwrites existing user `passwordHash`; blocks unapproved prod execution; duplicate checks added; `--recreate` demo deletion requires `--confirm-demo-delete`. |
| **3F. Background Workers & Scheduled Jobs** | `ENABLE_BACKGROUND_WORKERS`, `LOCAL_ENABLED_WORKERS`, `ALLOW_LOCAL_EXTERNAL_DISPATCH` in `server/src/index.ts` & `server/src/config/env.ts` | `VERIFIED` | Paused by default in `development`, enabled by default in non-serverless `production`, always disabled in `test`/serverless; protects against accidental customer emails/webhooks locally. |
| **3G. Backup Disposable Schema Protection** | `validateDisposableSchemaName()` in `server/src/services/backup.service.ts` | `VERIFIED` | Enforces strict `disposable_audit_` prefix, rejects `public`, `auth`, `storage`, `extensions`, `pg_catalog`, `information_schema`, and SQLi payloads BEFORE issuing any SQL; guards `DROP SCHEMA` in `finally`. |
| **3H. Automated Test Coverage** | `server/src/tests/db-safety-guard.test.ts` (37 tests) | `VERIFIED` | 37/37 passed in 88ms using 100% mocked clients and synthetic URLs (zero real DB connections). |
| **Live Production DB State Verification** | Zero prod SQL executed during S-0 (`VERIFIED` in code/execution log); live Supabase row/table inspection not queried during S-0 | `NOT VERIFIED` | Deliberately did not connect to or query live production DB per strict S-0 code-only rule. |

---

## 2. Detailed Implementation Summary

### A. Centralized Production Database Safety Guard (`VERIFIED`)
- Created `server/src/lib/db-safety-guard.ts` (TypeScript runtime & TS scripts) and `scripts/db-safety-guard.cjs` (zero-dependency CommonJS mirror for CLI wrappers, `.js`/`.cjs` rollbacks, and `.mjs` video-studio scripts).
- **Target Identification:** Recognizes known production Supabase project ref `ofzbhbcnizyegroggkxl` across pooler (`aws-0-ap-south-1.pooler.supabase.com:6543`), direct (`:5432`), and DB host (`db.ofzbhbcnizyegroggkxl.supabase.co`), plus optional `PRODUCTION_DB_PROJECT_REF`, `PRODUCTION_DB_HOST_PATTERNS`, and `MASTERHRMS_DB_TIER=production`.
- **Operation-Level Policy:**
  - `normal_app_connection`: **Allowed** in `development` and `production` (preserves current localhost workflow against shared Supabase); **Blocked** in `test`.
  - `prisma_db_push`, `prisma_migrate_dev`, `prisma_migrate_reset`: **Unconditionally blocked** against production.
  - `prisma_migrate_deploy`: **Blocked by default** against production; requires `MASTERHRMS_PROD_MAINTENANCE_APPROVED=true`, `MASTERHRMS_PROD_CONFIRM_REF=ofzbhbcnizyegroggkxl`, and `MASTERHRMS_PROD_MIGRATION_TICKET=<TICKET>`.
  - `prisma_studio`: **Blocked by default** against production; requires `MASTERHRMS_ALLOW_PROD_STUDIO=true` and `MASTERHRMS_PROD_CONFIRM_REF=ofzbhbcnizyegroggkxl`.
  - `destructive_rollback`: **Dry-run by default** everywhere; requires `--execute --confirm-destructive-ddl` (plus full production maintenance env vars when targeting production).
  - `custom_ddl_migration`: **Dry-run by default**; requires `--apply` (plus full production maintenance env vars on production).
  - `seed_default_accounts`, `seed_reference_data`, `seed_demo_tenant`: **Blocked by default** on production; require `MASTERHRMS_ALLOW_PROD_SEED=true` (or `MASTERHRMS_ALLOW_PROD_DEMO_SEED=true` for demo tenants), `MASTERHRMS_PROD_CONFIRM_REF=ofzbhbcnizyegroggkxl`, and `MASTERHRMS_PROD_MIGRATION_TICKET=<TICKET>`.
- **Zero-Secret Audit Logging:** `redactDatabaseUrl()` strips credentials (`postgresql://<redacted>@host:port/db`), and `sanitizeSafetyText()` redacts connection URIs, Bearer tokens, JWTs, GitHub PATs, and `password=/secret=/token=` substrings.

### B. Environment Loading Protection (`VERIFIED`)
- **Callers Audited:** `server/src/lib/db-url.ts`, `server/src/index.ts`, `server/src/prisma.ts`, and `server/src/services/tenant-connection-manager.service.ts`.
- **Bypass Discovered & Closed #1:** `server/src/index.ts` had a duplicate raw `dotenv.config()` block at lines 27–35 that bypassed `ensureLocalEnvLoaded()`. Removed so all local env loading routes exclusively through `ensureLocalEnvLoaded()`.
- **Bypass Discovered & Closed #2:** `@prisma/client` internally calls `dotenv.config()` whenever `process.env.DATABASE_URL` is undefined at import time! Added `server/vitest.config.ts` (isolated `envDir` + unroutable `127.0.0.1:1` test placeholder for `DATABASE_URL`/`DIRECT_URL` + isolated non-production `JWT_SECRET`) and `server/src/tests/vitest-safety.setup.ts` so Vitest workers can **never** inherit production `.env` credentials even when importing `@prisma/client`.
- **Local Dev Preserved:** Empirically verified `shouldLoadLocalEnvFiles({ NODE_ENV: "development" }) === true` and `buildPooledDatabaseUrl()` initializes normally in local development.

### C. Prisma CLI & Custom DDL Protection (`VERIFIED`)
- Added `scripts/guard-db-command.cjs` and wrapped `prisma:push`, `prisma:migrate`, `prisma:migrate:deploy`, `prisma:migrate:reset`, and `prisma:studio` in `server/package.json` plus `server:push`, `server:migrate`, `server:migrate:deploy`, `server:migrate:reset`, and `server:studio` in root `package.json`.
- Preserved `postinstall`, `prisma:generate`, `build`, `build:server`, and `validate:schema-encoding` unchanged.
- Hardened all 4 custom raw DDL migration scripts (`apply_a3_6_governance_migration.cjs`, `apply_commerce_order_migration.cjs`, `wave2_1_migration.js`, `wave2_2_migration.js`) to default to dry-run and fail closed on production without explicit maintenance approvals.

### D. Destructive Rollback Protection (`VERIFIED`)
- Hardened `wave2_1_rollback.js`, `wave2_2_rollback.js`, and `revert_a3_6_governance_migration.cjs`:
  - All three default to **DRY-RUN**, instantiate zero `PrismaClient` connections during dry-run, and display the exact tables, indexes, and columns that would be dropped/altered.
  - All three require `--execute --confirm-destructive-ddl` plus full production maintenance approvals against production.
  - Preserved all existing rollback SQL statements and `revert_a3_6_governance_migration.cjs`'s `--force` data-integrity precondition checks.

### E. Seed Script Protection (`VERIFIED`)
- Fixed **P0 credential-overwrite bug** in `server/scripts/seed.js`: replaced `prisma.user.upsert({ update: { passwordHash } })` with `ensureSeedUserPreservingPassword()` (`findUnique` → preserve existing account & `passwordHash` untouched → `create` only if absent). Added safe duplicate checks for tenant, profiles, roles, and employee records, plus production seed approval guard.
- Guarded `video-studio/scripts/seed-tutorial-tenant.mjs` (blocks production demo seeding by default; `--recreate` additionally requires `--confirm-demo-delete`), `video-studio/scripts/seed-employee-episode.mjs`, `server/prisma/seed-dynamic-data.ts`, `server/scripts/seed-authoritative-legal-docs.ts`, `server/scripts/seed-canonical-cms-pages.ts`, `server/src/scripts/seed-batch1-records.ts` (added duplicate checks), and `server/src/seeds/run-phase1-seeds.ts`.

### F. Background Workers & Scheduled Jobs (`VERIFIED`)
Affected worker loops (6 runtime groups, including 22 registered `ManagedSchedulerService` cron jobs) in `server/src/index.ts`:
1. `outbox` — `OutboxService.startProcessor(3000)` (internal transactional outbox processor)
2. `email_outbox` — `EmailOutboxService.startWorker(5000)` (**external SMTP email dispatch**)
3. `mail_worker` — `MailBackgroundWorker.startWorker(3000)` (**external scheduled mail send & IMAP/OAuth sync**)
4. `webhook_retry` — `WebhookRetryWorker.start(5000)` (**external outbound customer webhooks**)
5. `chat_scheduled` — `startChatScheduledMessagesCron()` (**scheduled chat delivery**)
6. `scheduler` — `ManagedSchedulerService.startAll()` (**22 recurring platform crons**: `biometric.auto_sync`, `biometric.reconcile`, `subscription.expiry_reminders`, `leave.compoff_expiry`, `documents.expiry_monitor`, `hr.probation_contract_expiry`, `hr.reporting_manager_sweep`, `billing.saas_lifecycle`, `global_notifications.schedule_and_expiry`, `global_notifications.retry_deliveries`, `global_notifications.automated_wishes`, `compliance.complaint_followup`, `payroll.autopilot_tick`, `projects.overdue_and_digest`, `idempotency.purge_stale`, `leave.periodic_accrual`, `leave.year_end_rollover`, `attendance.missing_punch_alert`, `lms.cert_expiry`, `helpdesk.sla_escalation`, `reports.scheduled_dispatch`, `calendar.reminders_tick`).

**How an Authorized Developer Intentionally Enables a Local Worker for Testing:**
- **Default local dev (`npm run dev` / `npm run server:dev`):** All 6 worker groups are paused (`ENABLE_BACKGROUND_WORKERS` unset/`false`). All HTTP APIs, Socket.IO, `/api/scheduler` catalog inspection, and normal startup verification continue working normally.
- **Test internal outbox worker locally (no real emails/webhooks sent):**
  ```powershell
  $env:ENABLE_BACKGROUND_WORKERS='true'; $env:LOCAL_ENABLED_WORKERS='outbox'; npm run server:dev
  ```
- **Intentionally test an external-dispatch worker locally against the shared DB (explicit opt-in required):**
  ```powershell
  $env:ENABLE_BACKGROUND_WORKERS='true'; $env:LOCAL_ENABLED_WORKERS='email_outbox'; $env:ALLOW_LOCAL_EXTERNAL_DISPATCH='true'; npm run server:dev
  ```
- **Production (`NODE_ENV=production`, non-serverless):** All 6 worker groups remain **enabled by default** unless `ENABLE_BACKGROUND_WORKERS=false` is explicitly set. Serverless (`VERCEL=1`) and `NODE_ENV=test` always keep workers disabled.

### G. Backup Disposable Schema Protection (`VERIFIED`)
- Added `DISPOSABLE_SCHEMA_PREFIX = "disposable_audit_"`, `RESERVED_POSTGRES_SCHEMAS` (including `public`, `auth`, `storage`, `extensions`, `pg_catalog`, `information_schema`, `pg_toast`, `realtime`, `supabase_functions`, `supabase_migrations`, `vault`, `graphql`, `graphql_public`), and `validateDisposableSchemaName()` in `server/src/services/backup.service.ts`.
- Validation runs **before** file reading or SQL execution, rejecting reserved schemas, `pg_*` schemas, missing prefix, uppercase/special chars, and SQL injection attempts.
- The `finally` cleanup block now additionally checks `schemaCreatedByThisRun && disposableSchema.startsWith("disposable_audit_") && !RESERVED_POSTGRES_SCHEMAS.has(...)` before executing `DROP SCHEMA`.

---

## 3. Preservation Guarantees Checked

| Preserved Asset | Status | Classification |
|---|---|---|
| `.env` and `server/.env` untouched | Confirmed (zero edits) | `VERIFIED` |
| `DATABASE_URL` and `DIRECT_URL` unchanged | Confirmed | `VERIFIED` |
| `server/prisma/schema.prisma` and `server/prisma/migrations/*` untouched in S-0 | Confirmed (`prisma validate` passed offline) | `VERIFIED` |
| Localhost normal dev DB connectivity preserved | Confirmed (`normal_app_connection` allowed, `shouldLoadLocalEnvFiles` true in dev) | `VERIFIED` |
| Production deployment / Vercel / Supabase untouched | Confirmed (zero deploys, zero SQL, zero infra changes) | `VERIFIED` |
| Live production DB records untouched (DB-side inspection) | Zero prod DB queries run by S-0; live table counts not queried in S-0 | `NOT VERIFIED` |
