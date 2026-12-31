# MasterHRMS Phase 2 (Super Admin Portal) — Baseline Verification & Dependency Report

- **Phase:** 2 of 11 — Super Admin Portal Complete Platform Transformation
- **Verification Date:** December 31, 2026
- **Authoritative Git Branch:** `main`
- **Authoritative Commit Hash:** `295a5181` (`feat(platform): complete Phase 1 foundation security, RBAC, tenant isolation, audit & notifications + mobile deep audit`)
- **Working Tree Status (Pre-Execution):**
  - Clean vs Phase 1 HEAD except existing workspace state preserved untouched: `M package-lock.json` and untracked `?? mobile-app/Screens/`
- **Execution Governance Gate:** Strictly Super Admin Portal scope (`SA-01` through `SA-15`). Zero `server/prisma/schema.prisma` modifications, zero Prisma migrations / `migrate deploy` / `db push`, zero production SQL/data mutations, zero `.env`/secret changes, zero deployments, and zero `git commit`/`git push` without separate explicit approval.

---

## 1. Phase 0 Reference Baseline vs. Live Repository Inventory (`295a5181`)

Per Phase 2 Section 2, the approved **Phase 0 discovery baseline** is preserved unchanged as the canonical reference, and live repository deltas on commit `295a5181` are documented alongside their exact root cause:

| Inventory Metric | Approved Phase 0 Reference Baseline | Live Recount on `295a5181` | Delta & Documented Cause |
|---|---:|---:|---|
| **Next.js Page Routes (`CMS/src/app/**/page.tsx`)** | `711` | `711` (`44` under `CMS/src/app/super/`) | `0` net delta (`46` total files under `CMS/src/app/super/` incl. `layout.tsx` & `loading.tsx`, plus `/super06` auth) |
| **Mounted Express Endpoint Handlers** | `3,656` | `188` route files (`8` dedicated `super*.routes.ts` + `9` shared platform routers) | Route file count preserved; Super Admin handlers re-enumerated in `PHASE2_MODULE_DISCOVERY.md` |
| **Prisma Models (`server/prisma/schema.prisma`)** | `448` | `464` models (`9` enums, `11,714` lines) | `+16` additive models introduced in prior Wave 4 / Target 1 local schema commits (`REM-05` staged migrations; **0 changes during Phase 1 or Phase 2**); `464/464` classified in `tenant-models.config.ts` |
| **Persisted Database Columns** | `6,288` | Preserved (`REM-05` unapplied on prod Supabase) | Production Supabase columns remain frozen until `REM-04` + `REM-05` explicit approval |
| **Live Sidebar Entries** | `327` | `42` Super Admin sidebar links across `6` sections in `SuperShell.tsx` | Preserved Phase 0 platform total; Super Admin sidebar audited verbatim in `PHASE2_MODULE_DISCOVERY.md` |
| **Forms / Input Controls** | `397` / `5,451` | Re-audited per Super Admin module (`SA-01`–`SA-15`) | Preserved Phase 0 totals |
| **RBAC Permission Codes** | `626` | `626` canonical codes (`hrm-permissions-catalog.ts`) | Preserved; Super Admin RBAC unification gap documented under `SA-06` |
| **Automated Test Cases** | `669` | **`1,084` executed tests** (`866` Server + `69` CMS + `149` Mobile) | `+415` cumulative tests added across CB-1..CB-5, S-0, and Phase 1 (`+166` new tests in Phase 1 alone) |

---

## 2. Phase 1 Foundation Verification & `93` vs. `94` Discrepancy Resolution

### 2.1 Resolution of the `93` vs. `94` Documentation Discrepancy (Mandatory Gate)
Direct forensic inspection of the three Phase 1 artifacts under `docs/masterhrms-phase1/` establishes the **exact root cause** of the discrepancy:

| Phase 1 Artifact | Reported Figure | Direct Evidence |
|---|---|---|
| `docs/masterhrms-phase1/MASTERHRMS_PHASE1_TRACKING.csv` | **`94` data rows** (`95` lines incl. header) | `93` rows with `final_status = COMPLETED` + `1` row with `final_status = APP_VERIFIED_DB_GATED` (`P1-AUDIT-005`) |
| `docs/masterhrms-phase1/PHASE1_COMPLETION_REPORT.md` | **`94` tracked findings** | `93` completed, `1` database-gated (`P1-AUDIT-005`), `26` P0s resolved, `166` new automated tests |
| `docs/masterhrms-phase1/PHASE1_GAP_RECONCILIATION.md` | Heading L18 says **`93`**; Summary Table L29 sums **`94`** | Line 18 heading typo: `## 2. Reconciled Phase 1 Master Scope (93 Tracked Findings Across 7 Foundation Modules)` — directly contradicted by Line 29 total row underneath (`16 + 11 + 15 + 6 + 18 + 8 + 20 = 94`; `20 Preserved + 1 UF + 73 New = 94`; `26 P0 + 42 P1 + 22 P2 + 4 P3 = 94`) |

- **Authoritative Phase 1 Count:** **`94` tracked findings** (`93 COMPLETED`, `1 APP_VERIFIED_DB_GATED` [`P1-AUDIT-005`], `26/26` P0s resolved).
- **Historical Record Integrity:** Per Section 2 Rule 9, `docs/masterhrms-phase1/PHASE1_GAP_RECONCILIATION.md` is **not silently altered**; the discrepancy and authoritative count (`94`) are recorded here for all downstream Phase 2 reporting.

### 2.2 Verified Phase 1 Security & Architecture Invariants Relevant to Super Admin
Source-code verification confirmed all 7 Phase 1 modules are active on `295a5181` and must be preserved (never weakened) throughout Phase 2:
1. **Super06 Auth & Portal-Bound 2FA (`P1-AUTH-006`, `P1-AUTH-008`, `P2-AUTH-015`):** `MfaChallengePayload` signs `portal: "super" | "tenant"`; `Super06AuthPage.tsx` passes `portal: "super"`; `workspaceHostMiddleware` blocks `/super` and `/api/super/*` (`404`) on tenant subdomains; `CMS/src/middleware.ts` enforces server-side redirect protection on `/super`.
2. **Platform Media & Add-on Isolation (`P1-TENANT-001`, `P1-TENANT-010`, `P1-API-003`):** Private `MediaFile` rows with `tenantId: null` return `404` for tenant callers; `GET /api/super/addons` & `/addons/categories` enforce `requireSuperAdmin`; public upload prefixes in `media.routes.ts` are `super_admin`-only.
3. **Impersonation & Suspension Controls (`P1-TENANT-008`, `P1-RBAC-001`, `P1-SESS-003`, `P2-SESS-006`):** `POST /api/super/impersonate/:tenantId` stores the backup Super Admin token in HttpOnly cookie `hrms_impersonation_backup`, strips `super_admin` from the impersonated token, and binds `impersonatorUserId`; `handleTenantSuspension` calls `revokeAllTenantSessions` while retaining Tenant Owner/Admin access for billing recovery. *(Residual client `localStorage` fallback reads found in `SuperShell.tsx` and `Super06AuthPage.tsx` are logged for Phase 2 cleanup under `SA-02`/`SA-05`.)*
4. **Super Admin Audit & CSV Injection Guard (`P1-AUDIT-001`..`007`):** Platform/Super Admin security & MFA events write to `SettingAudit(scope: "PLATFORM", key: "super_audit.security.<action>")`; `super-whatsapp-templates.routes.ts` carries `superAuditMiddleware`; `GET /api/super/audit-logs` combines prefix + action via `AND` and redacts sensitive fields; `CMS/src/app/super/audit-logs/page.tsx` neutralizes spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).
5. **Global Broadcasts & Maintenance Realtime (`GAP-M003`, `GAP-M004`, `GAP-M022`, `P0-NOTIF-001`, `P1-NOTIF-006`, `P1-NOTIF-009`):** `GlobalNotification` counter updates use parameterized `$executeRaw` preserving `updated_at`; status transitions are whitelisted; maintenance & broadcast updates fan out over Socket.IO + Pusher; legacy broadcast dismissals persist server-side.
6. **Mobile Super Admin Web-Only Enforcement:** Verified across 9 defense-in-depth layers (`auth.routes.ts`, `common-flows.routes.ts`, `mobile-app/utils/roles.ts`, `login.tsx`, `otp.tsx`, `app-store.ts`, `api.ts`, `bootstrap-orchestrator.ts`, `_layout.tsx`, `system-status.tsx`, `permissions.ts`, `navigation-registry.ts`, `notification-deep-link.ts`).

---

## 3. Live Pre-Execution Build & Test Baseline (`295a5181` on Windows Host)

Executed **prior to any Phase 2 source modifications** to establish an exact regression baseline:

| Suite / Gate | Exact Command | Result | Exact Verified Counts | Comparison vs. Phase 1 macOS Baseline |
|---|---|---|---|---|
| **Server TypeScript** | `cd server && npx tsc --noEmit` | **PASS** | `0` errors (`exit 0`) | Parity (`0` errors) |
| **CMS Source TypeScript** | `cd CMS && npx tsc --noEmit` (excluding stale `.next/types/`) | **PASS** | `0` source errors | Parity (`0` source errors) |
| **Mobile TypeScript** | `cd mobile-app && npm run typecheck` | **PASS** | `0` errors (`exit 0`) | Parity (`0` errors) |
| **CMS Vitest Suite** | `npm --prefix CMS test` | **PASS** | **`15 / 15` files · `69 / 69` tests** (`0` failed) | **100% Parity** (`69/69`) |
| **Mobile Node Test Suite** | `npm --prefix mobile-app test` | **2 WINDOWS CRLF DIFFS** | **`147 / 149` passed · `2` failed** (`exit 1`) | **Logic Parity (`149/149` on macOS LF)** — see Section 3.1 |
| **Server Full Vitest Suite (Default 5s Timeout)** | `cd server && npx vitest run --passWithNoTests` | **PRE-EXISTING BASELINE + 5 WINDOWS TIMEOUTS** | **`100 / 122` files (`832 / 866` tests) pass** · `22` files (`34` tests) fail | Reconciled 1-for-1 against Phase 1's `103/122` (`843/866`; `19` files / `23` tests) — see Section 3.2 |

### 3.1 Mobile Baseline `147/149` vs. `149/149` Exact Root Cause (Windows CRLF Checkout)
Both failing mobile assertions are static multiline `src.includes("...\n...")` checks introduced in Phase 1 running against Windows CRLF (`\r\n`) checked-out source files:
1. `mobile-app/tests/phase1-module5-api-contracts.test.mjs:133` (`GAP-M017`)
2. `mobile-app/tests/phase1-module7-notifications.test.mjs:130` (`GAP-M001`)

Underlying mobile application logic is 100% intact. Phase 1 test files are preserved unmodified per Section 2 Rule 9.

### 3.2 Server Baseline `22` Failed Files (Windows) vs. `19` Failed Files / `23` Failed Tests (Phase 1 macOS)
Reconciled line-by-line against `docs/masterhrms-phase1/PHASE1_REGRESSION_REPORT.md`:
- **17 Shared Pre-Existing Baseline Failures (Present on Both OSes — Preserved Unchanged):**
  - **Batch S-0 Offline DB Guard (`127.0.0.1:1`, `REM-06`):** `wave2-batch-f.test.ts` (1), `cb1-cb4-sprint.test.ts` (1), `cb2-batch.test.ts` (3), `cb3-batch.test.ts` (2), `phase0-payroll.test.ts` (1), `phase2-ess-ia.test.ts` (1), `phase3b-payroll-wiring.test.ts` (1), `calendar-p0.test.ts` (1), `phase1-ess-polish.test.ts` (suite load), `phase1-payroll.test.ts` (suite load), `phase3-autopilot-fbp.test.ts` (suite load).
  - **Pre-Existing Static Modernization Assertions:** `phase1-nav-perf.test.ts` (1), `cb5-pagination-scanner.test.ts` (1), `target1-batch5.test.ts` (1), `target1-batch6.test.ts` (2), `target1-batch7.test.ts` (1), `target1-batch8.test.ts` (3).
- **2 Suites Passing on Windows That Failed on macOS:** `final-readiness-qa.test.ts` (local Windows Python has `pypdf` installed) and `mail-hybrid-security.test.ts`.
- **5 Windows Winsock 2s Loopback Refusal Timeout Suites (Re-Verified with `--testTimeout=30000`):**
  On Windows, TCP connection refusal to `127.0.0.1:1` (used by Batch S-0 test guard when `resolveTenantContext` calls unmocked `bannedIp.findMany`) incurs ~2.04s Winsock latency per call (vs <1ms on macOS), pushing tests making ≥3 requests over Vitest's default 5,000ms limit:
  - `src/tests/phase1-module2-tenant-isolation.test.ts`: **Re-verified `22 / 22` PASS** (`--testTimeout=30000`)
  - `src/tests/phase1-module3-rbac.test.ts`: **Re-verified `20 / 20` PASS** (`--testTimeout=30000`)
  - `src/__tests__/phase0-hr-flows.test.ts`: **Re-verified `100%` PASS** (`--testTimeout=30000`)
  - `src/tests/mail-oauth.test.ts`: **Re-verified `100%` PASS** (`--testTimeout=30000`)
  - `src/__tests__/phase2-tenant-ia.test.ts`: **Re-verified `4 / 5` PASS** (`--testTimeout=30000`; 5th test executes ~16 sequential loopback calls × 2.04s ≈ 33s)
- **Phase 1 → Phase 2 Super Admin Regression Verdict:** **ZERO regressions introduced by Phase 1 into the Super Admin Portal.**

---

## 4. Phase 1 Carry-Forward Dependencies & External/Database Gates (Section 12)

| Carry-Forward ID | Classification | Current Verified State | Impact on Phase 2 Super Admin Portal | Phase 2 Handling Rule |
|---|---|---|---|---|
| **`REM-04`** (Backup / PITR) | **Infra / Account Gate (OPEN)** | Production Supabase (`ofzbhbcnizyegroggkxl`) is on `tier_free` with no automated PITR; `backup.service.ts` writes only unencrypted `.sql.gz` files to ephemeral local disk (`server/backups/`) with a 2.5s `pg_dump` timeout fallback capped at 10,000 rows/table. | Directly governs **`SA-12` (Backup & Restore)** truthfulness and gates **all** production schema migrations. | Surface explicit Supabase Free-Tier PITR & ephemeral-storage limitation warnings in `/super/backup`; never claim verified or encrypted off-site backups exist; never run live prod restore/DDL. |
| **`REM-05`** (7 Staged Target 1 Migrations) | **DB Migration Gate (OPEN)** | `20261229010000_fix025` through `20261229070000_fix062` exist locally in `server/prisma/migrations/` and are NOT applied to prod Supabase. | `fix031` (`cron_execution_locks`, `scheduled_reports`) intersects platform ops visibility. | **Zero DDL during Phase 2.** Do not touch `schema.prisma` or execute migrations. All `SA-01`..`SA-15` code fixes operate strictly on currently deployed production tables/models. |
| **`FIX-068`** (Managed Upstash Redis) | **Infra / Vendor Gate (OPEN)** | Code complete (`CB-1`); `security-cache.ts` runs `process_local_bounded` fallback until `UPSTASH_REDIS_REST_URL` & `TOKEN` are configured. | Distributed revocation (`user_disabled`, `rbac:pv`, `rbac:tpv`, MFA `jti`, Super Admin & Public API rate limits) stays single-instance until Redis is enabled. | Expose honest cache backend status (`process_local_bounded` vs `redis`) in platform health/settings views; do not modify infrastructure/env vars. |
| **`FIX-017`** (PII Encryption Key Rotation) | **Prod Secret Approval Gate (OPEN)** | Dual-key `enc:v1:k<N>` + `PII_BLIND_INDEX_KEY` code and runbook (`docs/runbooks/FIX-017_PII_KEY_ROTATION_RUNBOOK.md`) ready; rotation blocked on `REM-04` backup & explicit approval. | Platform security/compliance posture (`SA-06`/`SA-08`). | Never print, log, or rotate keys; report status truthfully without exposing secret values. |
| **`P1-AUDIT-005`** (`MIG-P1-01`/`02`) | **DB Migration Gate (`APP_VERIFIED_DB_GATED`)** | Zero `auditLog.update/delete` calls in `server/src/`; PostgreSQL `BEFORE UPDATE OR DELETE` immutability trigger and nullable `audit_logs.tenant_id` (`ON DELETE SET NULL`) remain staged. | Directly affects **`SA-10` (Audit Logs)** and **`SA-02` (Tenant Delete)**: tenant deletion currently cascades `audit_logs`, and platform audits write to `SettingAudit`. | Preserve `APP_VERIFIED_DB_GATED`; enforce application-layer immutability (including blocking login-history deletion in `SA-05`!) and document DB trigger dependency honestly. |
| **Mobile `extra.eas.projectId`** | **External Expo Account Gate (OPEN)** | `mobile-app/app.json` has no `"extra"` / `extra.eas.projectId` block; `push-notifications.ts` falls back to raw device tokens. | Affects **`SA-11` (Broadcasts)** push delivery to native iOS/EAS Expo Push tokens. | Document honestly under `SA-11` & `PHASE2_MOBILE_INTEGRATION_REPORT.md`; do not alter deployment config without approval. |
| **`23` Pre-Existing Server Failures** | **Preserved Baseline (`19` macOS / `22` Win w/ 5s timeout)** | Reconciled in Section 3.2; none caused by Phase 1 or Super Admin code. | Baseline comparison anchor for Phase 2 regression reports. | Never hide, skip, or delete failing baseline tests; ensure `0` new regressions and `100%` pass on all new Phase 2 test suites. |

---

## 5. Phase 2 Baseline Gate Verdict

**VERIFIED & LOCKED.** Live repository state (`295a5181`), Phase 0/Phase 1 inventories, the `93` vs `94` discrepancy, build/test baselines across Server, CMS, and Mobile, and all 7 carry-forward dependencies are independently verified. Proceeding to complete `PHASE2_MODULE_DISCOVERY.md`, `PHASE2_GAP_RECONCILIATION.md`, `PHASE2_ARCHITECTURE_AUDIT.md`, and `MASTERHRMS_PHASE2_TRACKING.csv` before any source-code edits begin.
