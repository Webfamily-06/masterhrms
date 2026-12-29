# MASTERHRMS — Batch S-0 Security & Verification Test Report

**Date:** 2026-12-29  
**Test Environment:** Isolated Vitest workers (`127.0.0.1:1` unroutable placeholder DB URL, test-only `JWT_SECRET`, synthetic URLs only — zero live production DB connections).

---

## 1. Executed Verification Commands & Actual Results

| Check | Exact Command | Actual Output / Result | Classification |
|---|---|---|---|
| **S-0 Safety Guardrail Suite** | `npm --prefix server run test -- src/tests/db-safety-guard.test.ts` | **1/1 file passed, 37/37 tests passed** (88ms), exit `0`. | `VERIFIED` |
| **Server TypeScript Compile** | `npm run typecheck:server` (`tsc -p server/tsconfig.json --noEmit`) | **0 errors**, exit `0`. | `VERIFIED` |
| **Prisma Schema Validation (Offline)** | `prisma validate --schema server/prisma/schema.prisma` (with synthetic localhost `DATABASE_URL`/`DIRECT_URL`) | `The schema at server\prisma\schema.prisma is valid 🚀`, exit `0`. | `VERIFIED` |
| **JS/CJS/MJS Syntax Validation** | `node --check` on all 12 guarded `.js`/`.cjs`/`.mjs` scripts | **12/12 `SYNTAX_OK`**, `TOTAL_SYNTAX_FAILURES=0`. | `VERIFIED` |
| **CLI Guardrail Dry-Run / Block Checks (Synthetic Prod URL)** | 11 CLI invocations (`prisma_db_push`, `prisma_migrate_dev`, `prisma_migrate_reset`, `prisma_migrate_deploy`, `prisma_studio`, 3 rollback scripts, 3 seed scripts) with fake password synthetic prod URL | **11/11 behaved as specified**: destructive Prisma commands exited `1` (`BLOCKED_DESTRUCTIVE_PRISMA_PROD`); `migrate deploy` exited `1` (`BLOCKED_UNAPPROVED_PROD_MIGRATE_DEPLOY`); `studio` exited `1` (`BLOCKED_UNAPPROVED_PROD_STUDIO`); all 3 rollbacks exited `0` in `DRY-RUN` listing affected tables/columns with 0 SQL executed; all 3 seed scripts exited `1` (`BLOCKED_UNAPPROVED_PROD_SEED`). Zero secrets leaked. | `VERIFIED` |
| **Local Dev Preservation Check** | `tsx -e` with `NODE_ENV=development` and synthetic prod pooler URL | `shouldLoadEnv: true`, `pooledHasPgBouncer: true`, `normalAppAllowed: true` (`ALLOWED_APP_CONNECTION_SHARED_PROD`), `workersEnabledByDefault: false`, `pausedWorkerCount: 6`. | `VERIFIED` |
| **ESLint (Server)** | `npx eslint server/src/lib/db-safety-guard.ts ...` | Exited `2` — repository has no root or `server/` ESLint v9 flat config (`eslint.config.*` exists only in `CMS/` and `mobile-app/`, neither modified in S-0). | `NOT VERIFIED` (no server ESLint config in repo) |
| **CMS TypeScript Compile** | Not required (zero CMS files modified in S-0) | Zero files modified under `CMS/`. | `NOT VERIFIED` (unaffected) |
| **Targeted Security & Core Suites** | `npm --prefix server run test -- src/tests/db-safety-guard.test.ts ... (12 suites)` | **9/12 suites passed (157/163 tests passed)**; **3 suites (`cb1-cb4-sprint`, `cb2-batch`, `cb3-batch`) failed on 6 tests** — see Section 3 below! | `FAILED` (pre-existing unmocked prod-DB dependency exposed by S-0) |
| **Full Server Vitest Run** | `npm run test:server` (all 109 server test files) | **91/109 suites passed, 705/727 tests passed**; 18 pre-existing failures detailed in Section 3. | `FAILED` (pre-existing CWD + unmocked prod-DB tests exposed) |

---

## 2. Batch S-0 Safety Test Breakdown (`server/src/tests/db-safety-guard.test.ts` — 37/37 `VERIFIED`)

1. **Production database target detection (3 tests):** Pooler `:6543`, direct `:5432`, `db.<ref>.supabase.co`, localhost/127.0.0.1 non-prod classification, custom `PRODUCTION_DB_HOST_PATTERNS`, and `MASTERHRMS_DB_TIER=production`.
2. **Local development connection preservation (3 tests):** `normal_app_connection` allowed in `development` and `production` against shared prod DB; `prisma_generate` allowed everywhere; `shouldLoadLocalEnvFiles()` returns `true` for dev and `false` for prod/serverless.
3. **Test environment protection (3 tests):** `shouldLoadLocalEnvFiles()` returns `false` for `NODE_ENV=test`, `VITEST=true`, `VITEST_WORKER_ID`, `JEST_WORKER_ID`, `PLAYWRIGHT_TEST=1`; Vitest `process.env.DATABASE_URL`/`DIRECT_URL` verified non-production; `buildPooledDatabaseUrl()` throws `DatabaseSafetyError` on prod URL in test mode while allowing localhost URLs.
4. **Destructive Prisma CLI command rejection (4 tests):** Unconditional rejection of `prisma_db_push`, `prisma_migrate_dev`, `prisma_migrate_reset` against prod target even with maintenance flags; subprocess check of `scripts/guard-db-command.cjs` exits `1` without leaking fake passwords.
5. **Migration deployment & Studio approval requirements (2 tests):** `prisma_migrate_deploy` requires all 3 maintenance variables (`MASTERHRMS_PROD_MAINTENANCE_APPROVED`, `MASTERHRMS_PROD_CONFIRM_REF`, `MASTERHRMS_PROD_MIGRATION_TICKET`); `prisma_studio` requires `MASTERHRMS_ALLOW_PROD_STUDIO` + exact project ref.
6. **Rollback dry-run enforcement (1 multi-script test):** Directly invokes `wave2_1_rollback.js`, `wave2_2_rollback.js`, and `revert_a3_6_governance_migration.cjs` verifying dry-run default (`executed: false`), exact affected tables/columns, and prod rejection even when `--execute --confirm-destructive-ddl` are passed without maintenance approval.
7. **Seed credential overwrite protection (2 tests):** Mocked `PrismaClient` proves `createSeedUserIfAbsent` and `server/scripts/seed.js`'s `ensureSeedUserPreservingPassword` NEVER call `update`/`upsert` or overwrite `admin@masterhrms.com`'s existing `passwordHash`; blocks unapproved prod seeds and demo tenant seeding.
8. **Background worker configuration (4 tests):** Verifies dev pause default, non-serverless production active default, explicit prod opt-out (`ENABLE_BACKGROUND_WORKERS=false`), safe local internal worker enablement (`outbox` only) pausing external customer dispatchers (`email_outbox`, `mail_worker`, `webhook_retry`, `chat_scheduled`, `scheduler`) until `ALLOW_LOCAL_EXTERNAL_DISPATCH=true`, and unconditional disable in serverless/test.
9. **Backup disposable schema reserved-name rejection (14 tests):** Rejects `public`, `PUBLIC`, `auth`, `storage`, `extensions`, `pg_catalog`, `information_schema`, `pg_temp_1`, `custom_schema`, empty string, missing suffix, uppercase, and SQLi payloads with **0** `rawPrisma.$executeRawUnsafe` / `$queryRawUnsafe` calls; accepts valid `disposable_audit_*` identifiers.
10. **Secret redaction in safety logs (1 test):** Verifies passwords, usernames, Bearer tokens, JWTs, and `ghp_*` tokens never appear in `redactDatabaseUrl()`, `sanitizeSafetyText()`, or `emitDatabaseSafetyAuditLog()`.

---

## 3. Existing Test Findings Exposed by Batch S-0 Isolation

Crucially, cutting Vitest off from silently inheriting `server/.env` exposed **real pre-existing tests that were silently querying live production Supabase** before S-0:

| Category | Affected Test Files | Root Cause | S-0 Impact |
|---|---|---|---|
| **Pre-existing unmocked prod-DB calls (CAUGHT & BLOCKED by S-0!)** | `src/tests/wave2-batch-f.test.ts` (`reportDefinition.findMany`), `src/tests/mail-oauth.test.ts` (unmocked DB call timeout), `src/tests/cb1-cb4-sprint.test.ts` (1 test: `402`), `src/tests/cb2-batch.test.ts` (3 tests: `402`/timeout), `src/tests/cb3-batch.test.ts` (2 tests: `402`) | Route/middleware (`tenant-context.middleware.ts:72` `bannedIp.findMany`, subscription check) fell through to unmocked `rawPrisma` — previously hitting live production Supabase silently! With S-0 isolation (`127.0.0.1:1`), live DB access is blocked and fails closed (`402` or connection refused). | **Proves S-0 test isolation works.** Do NOT weaken S-0 to allow prod DB access; mock those delegates in a follow-up test-hygiene PR (`REQUIRES APPROVAL`). |
| **Pre-existing CWD assumption (unrelated to S-0)** | `cb5-pagination-scanner.test.ts`, `target1-batch5..8.test.ts` | Use relative `path.resolve("CMS/src/...")` / `path.resolve("server/src/...")` expecting repo root CWD rather than `server/` CWD used by `npm --prefix server run test`. | Pre-existing; untouched in S-0. |
| **Pre-existing legacy `__tests__` mock drift (unrelated to S-0)** | `phase0-hr-flows`, `phase0-payroll`, `phase1-ess-polish`, `phase1-nav-perf`, `phase1-payroll`, `phase2-ess-ia`, `phase3-autopilot-fbp`, `phase3b-payroll-wiring` | Missing `requireRole` / delegate mocks from earlier refactor waves (unrelated to S-0). | Pre-existing; untouched in S-0. |
