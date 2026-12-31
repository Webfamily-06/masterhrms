# PHASE 4 — MOBILE HR CORE INTEGRATION QA REPORT (Wave 5)

**Date:** 31 December 2026  
**Scope:** `mobile-app/**` + 5 dedicated mobile backend endpoints (`mobile-superapp`, `me-attendance`, `employee-self-service`, `me-lifecycle`).

## 1. Mobile Verification Summary

| Verification Gate | Command | Result |
|---|---|---|
| **Mobile TypeScript Strict Check** | `Push-Location mobile-app; npx tsc --noEmit` | **PASS — 0 errors** |
| **Phase 4 Mobile HR Core Suite** | `node mobile-app/tests/phase4-hr-core-mobile.test.mjs` | **17 / 17 PASS** |
| **Phase 4 Mobile Backend Contracts** | `Push-Location server; npx vitest run src/tests/phase4-hr09-mobile-contracts.test.ts` | **5 / 5 PASS** |
| **Phase 3 CA-22 & Offline Queue** | `node --import ./tests/helpers/ts-resolve-hook.mjs --test tests/phase3-ca22-company-admin.test.mjs tests/offline-punch-queue.test.mjs` | **16 / 16 PASS** (`11/11` CA-22 + `5/5` Offline Queue) |
| **Full Mobile Test Suite** | `npm --prefix mobile-app test` | **175 / 177 PASS** (`+17` new Phase 4 tests; exact same `2` pre-existing Phase 1 Windows CRLF static checks; `0` new regressions) |
| **Responsive Mobile Web Viewport E2E** | `npx playwright test tests/e2e/phase4-hr-core.spec.ts --project=mobile-iphone-se` | **7 / 7 PASS** (iPhone SE `375x667`, zero catastrophic horizontal overflow) |

## 2. All 17 Mobile HR Core Findings Verified

| Finding ID | Module | Severity | Description | Verification Status | Test Evidence |
|---|---|---|---|---|---|
| `P4-HR09-003` | HR-09 | **P0** | Mobile Offline Punch Sync V2 never persists to core Attendance table (silent attendance data loss) | `VERIFIED` | PASS (Mobile: phase4-hr-core-mobile 17/17 + mobile-app 175/177; Server: phase4-hr09-mobile-contracts 5/5 + cross-module 12/12) |
| `P4-HR09-004` | HR-09 | **P0** | Mobile reconnect auto-sync unconditionally wipes offline queue (drops retryable & concurrent punches), lacks sync mutex & skips query invalidation | `VERIFIED` | PASS (Mobile: phase4-hr-core-mobile 17/17 + mobile-app 175/177; Server: phase4-hr09-mobile-contracts 5/5 + cross-module 12/12) |
| `P4-HR09-005` | HR-09 | **P0** | Mobile attendance break field-name mismatch (breakStartedAt/totalBreakSeconds vs activeBreak/totalMinutesToday) traps employees permanently on break | `VERIFIED` | PASS (Mobile: phase4-hr-core-mobile 17/17 + mobile-app 175/177; Server: phase4-hr09-mobile-contracts 5/5 + cross-module 12/12) |
| `P4-HR09-006` | HR-09 | **P0** | Mobile raw base64 dataUrl sent to @db.VarChar(500) columns crashes leave attachments, document renewals & add-employee onboarding docs (HTTP 500) | `VERIFIED` | PASS (Mobile: phase4-hr-core-mobile 17/17 + mobile-app 175/177; Server: phase4-hr09-mobile-contracts 5/5 + cross-module 12/12) |
| `P4-HR09-007` | HR-09 | **P0** | Mobile ESS Shift Swap always fails HTTP 400 ('Unknown request type' on /me/attendance/requests + swapDate vs shiftDate in createMyShiftSwap) | `VERIFIED` | PASS (Mobile: phase4-hr-core-mobile 17/17 + mobile-app 175/177; Server: phase4-hr09-mobile-contracts 5/5 + cross-module 12/12) |
| `P4-HR09-008` | HR-09 | **P1** | Mobile HR Timesheet Approvals tabs (PENDING/APPROVED/REJECTED) always empty due to uppercase vs lowercase status mismatch | `VERIFIED` | PASS (Mobile: phase4-hr-core-mobile 17/17 + mobile-app 175/177; Server: phase4-hr09-mobile-contracts 5/5 + cross-module 12/12) |
| `P4-HR09-009` | HR-09 | **P1** | Mobile HR Live Attendance feed & Present KPI always empty/zero (reads data.records/present instead of todayPunches & checkedIn+checkedOut) | `VERIFIED` | PASS (Mobile: phase4-hr-core-mobile 17/17 + mobile-app 175/177; Server: phase4-hr09-mobile-contracts 5/5 + cross-module 12/12) |
| `P4-HR09-010` | HR-09 | **P1** | Mobile PUT /api/v1/me/profile fails HTTP 409 on normal phone/emergency/avatar saves whenever addressLine1 is populated | `VERIFIED` | PASS (Mobile: phase4-hr-core-mobile 17/17 + mobile-app 175/177; Server: phase4-hr09-mobile-contracts 5/5 + cross-module 12/12) |
| `P4-HR09-011` | HR-09 | **P1** | Mobile Attendance tab punch modes broken (Selfie AI unsynced, WFH dropped, stale shiftState, no duplicate guard, offline fallback or Idempotency-Key) | `VERIFIED` | PASS (Mobile: phase4-hr-core-mobile 17/17 + mobile-app 175/177; Server: phase4-hr09-mobile-contracts 5/5 + cross-module 12/12) |
| `P4-HR09-012` | HR-09 | **P1** | Mobile HR leave & regularization approval/rejection remarks silently dropped (wrong payload keys & legacy leave route) | `VERIFIED` | PASS (Mobile: phase4-hr-core-mobile 17/17 + mobile-app 175/177; Server: phase4-hr09-mobile-contracts 5/5 + cross-module 12/12) |
| `P4-HR09-013` | HR-09 | **P1** | Mobile employee document & attachment preview/download broken & unauthenticated across 4 screens (openSafeUrl vs downloadAuthenticatedFile) | `VERIFIED` | PASS (Mobile: phase4-hr-core-mobile 17/17 + mobile-app 175/177; Server: phase4-hr09-mobile-contracts 5/5 + cross-module 12/12) |
| `P4-HR09-014` | HR-09 | **P1** | Mobile HR Leave Balances ('0 d'), HR Overtime/Shift-Swaps wrong fields (0h/blank dates), ESS Shifts/Policies fallbacks & legacy Daily Reports endpoint | `VERIFIED` | PASS (Mobile: phase4-hr-core-mobile 17/17 + mobile-app 175/177; Server: phase4-hr09-mobile-contracts 5/5 + cross-module 12/12) |
| `P4-HR09-015` | HR-09 | **P1** | Mobile resignation drops lastWorkingDate/comments, trip dates blank (startDate vs fromDate) & createMyWfhRequest sends startDate/endDate (400) | `VERIFIED` | PASS (Mobile: phase4-hr-core-mobile 17/17 + mobile-app 175/177; Server: phase4-hr09-mobile-contracts 5/5 + cross-module 12/12) |
| `P4-HR09-016` | HR-09 | **P1** | Missing HR Core mobile flows: HR document verification, letter-request approvals, HR leave cancel/reversal & dedicated WFH approval queue tab | `VERIFIED` | PASS (Mobile: phase4-hr-core-mobile 17/17 + mobile-app 175/177; Server: phase4-hr09-mobile-contracts 5/5 + cross-module 12/12) |
| `P4-HR09-017` | HR-09 | **P2** | Mobile SmartPunchPanel auto-requests foreground GPS on mount & SlideToPunch displays premature optimistic green confirmation on failed punch | `VERIFIED` | PASS (Mobile: phase4-hr-core-mobile 17/17 + mobile-app 175/177; Server: phase4-hr09-mobile-contracts 5/5 + cross-module 12/12) |
| `P4-HR09-018` | HR-09 | **P2** | Mobile leave cancel/dry-run error gaps, submit-regularization ignores ?mode=overtime, non-admin ticket swipe 403, HrApprovals cache key mismatches & hardcoded '94%' rate | `VERIFIED` | PASS (Mobile: phase4-hr-core-mobile 17/17 + mobile-app 175/177; Server: phase4-hr09-mobile-contracts 5/5 + cross-module 12/12) |
| `P4-HR09-019` | HR-09 | **P3** | Silent error states across ESS & HR Core mobile panels (omitted isError / ErrorState retry UI) | `VERIFIED` | PASS (Mobile: phase4-hr-core-mobile 17/17 + mobile-app 175/177; Server: phase4-hr09-mobile-contracts 5/5 + cross-module 12/12) |

## 3. Compliance & UX Checks Verified
- **Zero silent background location tracking**; `SmartPunchPanel` checks permission silently on mount and only prompts on explicit tap (`P4-HR09-017`).
- **Zero auth tokens or secrets logged** across `mobile-app/`.
- **Upload-first attachments** eliminate all raw base64 `VarChar(500)` crashes (`P4-HR09-006`).
- **Honest error & retry states** (`<ErrorState onRetry={...} />`) wired across all 10 ESS & HR Core mobile panels (`P4-HR09-019`).
