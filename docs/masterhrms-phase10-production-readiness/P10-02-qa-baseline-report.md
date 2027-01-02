# Phase 10 — QA Baseline Report (Pre-Remediation vs Post-Remediation)

**Timestamp:** `2027-01-02T10:50:00+05:30`

| Suite | Pre-Phase 10 Baseline | Post-Phase 10 Result | Delta |
|---|---|---|---|
| Server TypeScript (`tsc --noEmit`) | 0 errors (exit 0) | 0 errors (exit 0) | Clean |
| Prisma Validate (`prisma validate`) | PASS (exit 0) | PASS (exit 0) | Clean |
| CMS TypeScript (`tsc --noEmit`) | 3 errors in `phase2-sa01-dashboard-shell.test.ts` (exit 1) | 0 errors (exit 0) | **Fixed (`P10-QA-002`)** |
| Mobile TypeScript (`tsc --noEmit`) | 0 errors (exit 0) | 0 errors (exit 0) | Clean |
| Server Full Vitest (`--testTimeout=30000`) | 136/151 files, 1,169/1,191 tests (P8); 131/151 default 5s timeout (P10 initial) | **138/152 files, 1,178/1,199 tests** (14 failing files / 21 tests) | **+2 files (+9 tests), `wave0-security-hotfixes` fixed, 0 regressions** |
| Server Targeted (P10/W0/P7/P8) | N/A | **4/4 files, 36/36 passed** (exit 0, 8.42s) | Added P10 suite (8 tests) |
| CMS Vitest (`npm --prefix CMS test`) | 41/42 files, 219/219 tests (empty legacy suite error, exit 1) | **42/42 files, 222/222 passed** (exit 0, 12.28s) | **Fixed (`P10-QA-001`) + P10 suite (3 tests)** |
| CMS Legacy `phase2-web-remediation.test.ts` | Not isolated | 6/8 passed (2 stale structural assertions on `ROUTES.public` / `WorkspaceShell`) | Documented |
| Mobile Test Suite (`npm --prefix mobile-app test`) | 194/196 passed (2 CRLF errors, exit 1) | **196/196 passed** (exit 0, 1,154ms) | **Fixed (`P10-QA-003`)** |
| Safe Playwright E2E (Chromium) | 16/17 (OfflineBanner race) | **21/21 passed (Chromium, exit 0)** (24.5s) | **Fixed (`P10-REL-001` + load-wait race)** |
