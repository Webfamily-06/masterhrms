# 03 — HR Payroll End-to-End Flow Audit & Ultra-Simple 3-Step Redesign Blueprint

**Audit Date:** 2026-12-22  
**Auditor Role:** `hr-payroll` (HR Payroll End-to-End Flow & Simplification Specialist)  
**Target Workspace:** `default-tenant` (`tenant-default-001` — TSV GLOBAL SOLUTIONS PVT LTD)  
**Test Accounts:** HR (`hr@masterhrms.com` / `hr_admin`, `hr_manager`) · Employee cross-check (`employee@masterhrms.com` / `emp-bday-avatar-001` Sarah Connor via `@emp-3`)  
**Scope:** All **40 `/hr/payroll/*` pages**, `/provident-fund`, `/hr/reports/payroll`, `/hr/reports/statutory`, `/payslip-report`, `/smart-reports/payroll-sheet` (**44 payroll routes**, **~36,400+ frontend LOC**, **34 HR sidebar links**, **9 backend payroll route files / 12,148 backend LOC**).

> **Execution Environment & Live Verification Note:**
> - **Backend API (`http://127.0.0.1:4000`, `X-App-Host: default-tenant.localhost:3000`, PID 2072, 0.32 GB RAM):** 100% live-verified across **60+ payroll API endpoints**, binary downloads (PDF/XLSX), 23-endpoint Employee RBAC isolation probes, live inspection of all 3 existing tenant runs (`180f7043`, `ff76d37a`, `d1821bb5`), and a full **non-destructive E2E draft payroll run** (`[SWARM-AUDIT] January 2027 Dry-Run`, `ce4315d7-1254-48a4-94fa-de3e9b28dfa8`, created → checklist → sync-agent → calculate → detail → command-hub cross-view → cleanly deleted HTTP 200).
> - **Browser UI (`http://default-tenant.localhost:3000`, isolated headless Playwright Chromium):** Captured live renders, API mount counts, and console/network telemetry across 4 flagship screens — `/hr/payroll/dashboard` (18.4s, 16 APIs, 6 rows), `/hr/payroll` (20.1s, 14 APIs, 3 rows, 1 React render-state console error), `/hr/payroll/command-hub` (30.2s, 16 APIs), and `/hr/payroll/runs` (58.1s, **25 APIs on mount**, `h1="Pay Runs & History"`) — while `/hr/payroll/runs/[id]` (2,111-LOC monolith) stalled >3m24s after the earlier PID 5692 25.94 GB RAM OOM crash and restart (8 GB heap cap). Every remaining route's exact UI hooks, API bindings, links, hardcoded state, and rendering logic were audited line-by-line against the live port-4000 payloads they consume.

---

## Executive Verdict: **NO-GO FOR PRODUCTION** (Payroll Readiness: **38 / 100**)

MasterHRMS has invested heavily in enterprise payroll breadth (36-state India statutory rules, Income-tax Act 2025 slabs, Four Labour Codes 50% wage audit, MoM bridge, EWA, F&F, GL mapping, HSN 998517 billing, TN statutory registers). However, **Payroll is currently unshippable** due to two compounding failures:

1. **Split-Brain Multi-Engine Financial Corruption (10 P0 Blockers):** Three competing payroll calculation engines (`POST /api/v1/hr/payroll/runs/:id/generate-payslips`, `POST /api/v1/hr/payroll/runs/:id/calculate`, and `POST /api/payroll/cycles/:id/calculate`) run on the **same `PayrollRun` table**, compute **wildly different Gross/Net pay for the exact same employees** (₹92,500 vs ₹50,000; ₹85,000 vs ₹0; ₹26,000 vs ₹0), write incompatible `status`/`approvalStatus` values (`completed + isPublished: true + approvalStatus: "rejected"` on live Nov 2026 run!), silently **drop Variable Inputs, EWA drawdowns, Shift Rules, and Leave Encashment** on the primary Paydesk flow, and bypass 2FA via hardcoded `"000000"`.
2. **Severe Route & Click Sprawl:** Running one monthly payroll currently spans **34 sidebar menu links**, **40 `/hr/payroll/*` pages** (plus 4 stray report/PF pages), **3 competing landing hubs**, **3 disconnected Settings stores**, **11 separate URL hops**, and **24–29 clicks** — directly violating the goal of an ultra-simple, minimal-click payroll experience.

| Severity | Count | Headline Blockers |
| --- | :---: | --- |
| **P0 — Release Blocker** | **11** | Split-brain calculation engines (₹0 pay & double-counted Basic); `generate-payslips` auto-publishes & auto-approves bypassing approval gates; primary engine drops Variable Inputs, EWA drawdowns (double payout!), Shift Rules & Leave Encashment; fake 2FA (`code: "000000"` accepted & audited as `twoFactorVerified: true`); live DB state corruption (`completed` + `isPublished: true` + `rejected`, duplicate `10/2026` empty approved draft); 26/26 broken 404 backend `href`s in `PaydeskPayrollService`; Employee unpublished payslip leaks (`/api/payroll/payslips` & `/api/v1/me/payslips`, 16 draft payslips leaked) + `/api/provident-funds` RBAC leak; Tax `otherExemptions` saved as taxable `otherIncome` & `totalDeclared`/`totalApproved` always `0`. |
| **P1 — High** | **12** | `/hr/payroll/setup` silently drops EPF/ESI ceilings, rates & working days on Save; `/hr/payroll/employee-salaries` has zero Salary Structure template selector; `exclude-offcycle` & `request-changes` write to dead `tenantSettings` keys never read by any engine; `command-hub` hardcodes `selectedMonth = 10, selectedYear = 2026`; `pre-approval-summary` reports `sufficient: true` with `availableBalance: 0` & `₹1,98,100` shortfall; `disbursements` Sankey fabricates 125% balance; `reimbursements-loans` hardcodes fake 94%–99% OCR confidence with no receipt; `statutory-registers/:code/export?format=pdf` returns `.xlsx`; `/hr/reports/statutory` renders raw 120-row payroll sheet; MoM bridge picks empty ₹0 draft instead of closed Oct run; GL preview omits ₹5,850 employer statutory cost; PT/TDS = ₹0 on ₹85k–₹92.5k salaries (`₹4,69,560` YTD TDS shortfall). |
| **P2 — Medium** | **7** | Conflicting cutoff days (`PayrollSettings` day 1 vs `PayCalendar` day 22); `settings/page.tsx:155` calls `setState` inside `useMemo` during render; `/hr/payroll` React unmounted state-update console error; `final-pay/page.tsx:154` fires duplicate `GET /payroll/suite/final-pay` on mount; `dashboard` stuck showing Nov 2026 cut-off on Dec 22; closed loan (`1b966a48`) retains ₹2,500 outstanding & 12 pending installments; `leave-payroll-impact` shows ₹0 LOP impact for 10 unpaid days without missing-salary warning. |

---

## Section 1: Complete Route-by-Route Payroll Audit (44 Routes)

### 1.1 Live Measured Inventory & Status Matrix

Every `/hr/payroll/*` route plus standalone payroll/PF/report routes audited across live API (`:4000`), live Chromium (`:3000` where captured before PID 5692 OOM), and source inspection:

| # | Route | Source File (LOC) | Primary API(s) & Live HTTP Status (`:4000`) | Live UI / Console / Functional Findings | Sev |
| :-: | --- | --- | --- | --- | :-: |
| 1 | `/hr/payroll/dashboard` | `hr/payroll/dashboard/page.tsx` (7L) → `payroll-dashboard-view.tsx` (1,332L) | `GET /api/payroll/suite/home` (**200**, 474ms), `GET /api/dashboard/payroll?period=6m` (**200**, 493ms) | **Playwright Live:** 18.4s load, **16 API calls** on mount, 0 console errors, 6 rows, `h1="Payroll Command Home"`. Shows stale **"November 2026 Pay Run"** (`Cut-off Nov 22, 2026`) on Dec 22, 2026; overlaps heavily with `/hr/payroll` & `/hr/payroll/command-hub`. Uses 6 onboarding links from `/onboarding-checklist` that are **all 404**. | **P0** |
| 2 | `/hr/payroll` | `hr/payroll/page.tsx` (424L) | `GET /api/payroll/runs` (**200**, 254ms) | **Playwright Live:** 20.1s load, **14 API calls**, 3 rows, `h1="Payroll & Compensation"`. **Console Error:** `"Can't perform a React state update on a component that hasn't mounted yet..."`. Redundant 2nd landing hub linking to `/hr/payroll/salaries` alias & `/hr/payroll/command-hub`. | **P2** |
| 3 | `/hr/payroll/command-hub` | `hr/payroll/command-hub/page.tsx` (789L) | `GET /api/payroll/cycles` (**200**, 250ms), `GET /api/payroll/cycles/:id` (**200**), `GET /api/payroll/cycles/:id/variance` (**200**) | **Playwright Live:** 30.2s load, **16 API calls**, 0 API/console errors. **Hardcoded Date Bug (`L61-62`):** `useState(10)` & `useState(2026)` — always opens on Oct 2026 regardless of current month. Competing 16-stage state machine (6 manual clicks) collides on `PayrollRun.approvalStatus` with Paydesk runs; `.find(c => c.periodMonth === 10)` collides on duplicate `10/2026` runs. | **P0** |
| 4 | `/hr/payroll/calendar` | `hr/payroll/calendar/page.tsx` (714L) | `GET /api/payroll/suite/calendars?year=2026` (**200**, 372ms) | Clean 12-month schedule & holiday shift rule, **BUT** `PayCalendar.cutoffDay = 22` directly conflicts with `PayrollSettings.cutoffDay = 1` (`/hr/payroll/setup` & `/settings`). Nov 2026 shows `runStatus: "rejected"` despite published payslips. | **P2** |
| 5 | `/hr/payroll/autopilot` | `hr/payroll/autopilot/page.tsx` (898L) | `GET /api/payroll/suite/autopilot` (**200**, 502ms), `/autopilot/logs` (**200**, 475ms), `/home` (**200**) | Only executes pre-run diagnostic checks (`enabled: false`, `logs: []`, `totalSavedMinutes: 0`); does NOT auto-run or auto-disburse payroll despite "Autopilot" branding. Redundant dedicated page — belongs inside Settings Hub. | **P2** |
| 6 | `/hr/payroll/setup` | `hr/payroll/setup/page.tsx` (299L) | `GET /api/hr/payroll/settings` (**200**, 389ms), `POST /api/hr/payroll/settings` | **Silent Data-Loss Bug (`L31-58`):** Fetches `settingsData` and **never hydrates** any input; on Save, ONLY submits `{ cutoffDay, bankFormat, statutoryAutoDeduction: true }` — **silently drops** EPF ceiling, EPF %, ESI ceiling, ESI EE/ER %, and uncontrolled Working Days (`defaultValue={26}`) while showing a green "saved to database" toast! Redundant stub next to `/settings`. | **P1** |
| 7 | `/hr/payroll/settings` | `hr/payroll/settings/page.tsx` (1,204L) | `GET /api/hr/payroll/settings` (**200**), `/jurisdictions` (**200**, 126ms), `/jurisdictions/ALL/rules` (**200**, 382ms), `/amendments/sources` (**200**), `POST /simulate` (**200**) | Rich 36-state statutory registry & simulator works on `:4000`, **BUT** (`L155-159`) invokes `setEmployerSettings()` inside `useMemo` during render (React anti-pattern); overlaps with `/hr/payroll/setup` and `/hr/settings?tab=salary-settings` (CMS JSON blob). | **P2** |
| 8 | `/hr/payroll/structures` | `hr/payroll/structures/page.tsx` (678L) | `GET /api/payroll/salary-structures` (**200**, 601ms, 1 default), `/salary-components` (**200**, 506ms, 13 items), `POST /preview` (**200**) | Preview simulator works (50-20-15-5-5-5), **BUT disconnected from `/hr/payroll/employee-salaries`** (cannot assign a created structure template to an employee!) and calls legacy `/api/payroll/salary-*` instead of `/api/v1/hr/payroll/*`. | **P1** |
| 9 | `/hr/payroll/components` | `hr/payroll/components/page.tsx` (1,443L) | `GET /api/v1/hr/payroll/components` (**200**, 496ms, 13 components), `POST /payroll/suite/components/reorder` | Live DB has polluted test components (`BASIC_9045`, `E2E_BONUS_ALLOWANCE_41583`, `E2E_BONUS_ALLOWANCE_17371`). Calls `/api/v1/hr/payroll/components` while `/structures` calls `/api/payroll/salary-components`. | **P2** |
| 10 | `/hr/payroll/components/shift-rules` | `hr/payroll/components/shift-rules/page.tsx` (966L) | `GET /api/payroll/suite/shift-rules` (**200**, 373ms, 0 rules), `POST /preview` (**200**), `GET /api/hr/organization/departments` (**200**) | **Disconnected Engine Bug:** Shift rules saved here are **completely ignored** by primary Paydesk `POST /api/v1/hr/payroll/runs/:id/generate-payslips` (`hr-payroll.routes.ts:807`) and `/calculate` (`L1891`). Only `PayrollOrchestratorService` (`command-hub`) reads `shiftAllowanceRule`. | **P0** |
| 11 | `/hr/payroll/employee-salaries` | `hr/payroll/employee-salaries/page.tsx` (1,006L) | `GET /api/v1/hr/payroll/employee-salaries` (**200**, 553ms — 9 records: 3 active, 6 inactive), `/components` (**200**), `/employees` (**200**) | **Missing Template Picker (`L92-99`):** Form only accepts `basicSalary` + individual `componentIds` checkboxes — **no Salary Structure dropdown**! 10 of 13 active employees lack active salary assignments; duplicate inactive records exist for Devon Lane & TSV Global Solutions. | **P1** |
| 12 | `/hr/payroll/salaries` | `hr/payroll/salaries/page.tsx` (7L) | Wrapper re-exporting `employee-salaries/page.tsx` | Pure duplicate route (not redirected in `next.config.ts`, still linked from `/hr/payroll/page.tsx:161`). | **P2** |
| 13 | `/hr/payroll/variable-inputs` | `hr/payroll/variable-inputs/page.tsx` (1,201L) | `GET /api/payroll/suite/variable-inputs` (**200**, 324ms, 0 items), `/home` (**200**), `/hr/ewa/overview` (**200**, 876ms) | **P0 Disconnected Pipeline:** Stage 2 of `PayRunStageBar` collects & locks bonuses/commissions/deductions into `payrollVariableInput`, **YET primary `generate-payslips` (`hr-payroll.routes.ts:807`) & `/calculate` (`L1891`) NEVER query `payrollVariableInput`!** All entered variable pay is silently dropped unless HR switches to `command-hub`. | **P0** |
| 14 | `/hr/payroll/runs` | `hr/payroll/runs/page.tsx` (1,306L) | `GET /api/v1/hr/payroll/runs` (**200**, 306ms — 3 runs), `/suite/runs/ytd-summary` (**200**, 243ms), `/reports/labor-cost` (**200**, 505ms) | **Playwright Live:** **58.1s load**, **25 API calls on mount**, 0 API/console errors, `h1="Pay Runs & History"`. Shows 3 live runs with **corrupted states**: Nov 2026 (`180f7043`, `completed`, `isPublished: true`, `approvalStatus: "rejected"`) and **two duplicate Oct 2026 runs** (`ff76d37a` empty ₹0 draft with `title: "November 2026 Payroll"` & `approvalStatus: "approved"`, plus `d1821bb5` `CLOSED`). Clicking "Generate Payslips" calls `generate-payslips` which **immediately approves & publishes payslips** bypassing Step 4 Approvals. | **P0** |
| 15 | `/hr/payroll/runs/[id]` | `hr/payroll/runs/[id]/page.tsx` (2,111L) | `GET /api/v1/hr/payroll/runs/:id` (**200**), `/checklist` (**200**), `/bridge` (**200**), `/pre-approval-summary` (**200**), `/cost-allocation` (**200**), `/approval-chain` (**200**), `/comments` (**200**), `POST /figma-suite/.../exclude-offcycle` & `request-changes` & `submit-2fa` | **Playwright Live:** 2,111-LOC monolith **stalled >3m24s** compiling/rendering under 8 GB dev heap. **4 critical functional defects**: (1) `POST .../exclude-offcycle` writes to dead `tenantSettings` key `payroll_offcycle_${id}` never read by any engine; (2) `POST .../request-changes` writes to dead `payroll_changes_${id}` key; (3) `POST .../generate-payslips` double-counted Marcus Vance's Basic Salary (₹50k + ₹25k = ₹92.5k Gross) and immediately sets `isPublished: true`; (4) `submit-2fa` accepts any 6 digits when 2FA is disabled. | **P0** |
| 16 | `/hr/payroll/runs/[id]/bridge` | `hr/payroll/runs/[id]/bridge/page.tsx` (453L) | `GET /api/payroll/suite/runs/:id/bridge` (**200**) | **Broken MoM Comparison:** For Nov 2026 (`180f7043`, Net ₹198,100), selects empty ₹0 Oct draft (`ff76d37a`) as `previousRun` instead of Oct CLOSED run (`d1821bb5`, Net ₹274,040), falsely reporting **`+₹1,98,100 (+∞%)`** while `/api/dashboard/payroll` reports **`-27.7%`**! | **P1** |
| 17 | `/hr/payroll/off-cycle` | `hr/payroll/off-cycle/page.tsx` (1,344L) | `GET /employees` (**200**), `GET /suite/runs/ytd-summary` (**200**), `POST /suite/off-cycle` | 1,344-LOC dedicated builder for bonuses/arrears; disconnected from `exclude-offcycle` button on `/runs/[id]` (which never creates or queues an off-cycle batch). Should be a mode toggle inside Run Payroll wizard. | **P1** |
| 18 | `/hr/payroll/simulator` | `hr/payroll/simulator/page.tsx` (597L) | `POST /api/payroll/suite/simulator/batch` (**200** — base 12 emp ₹621k → scenario 13 emp ₹733.4k) | Backend math works cleanly (`200 OK`), **but** standalone sidebar route adds clutter; base headcount (`12`) uses employee directory `salary` estimates while actual active salary assignments are only `3`. | **P2** |
| 19 | `/hr/payroll/approvals` | `hr/payroll/approvals/page.tsx` (938L) | `GET /api/v1/hr/payroll/runs` (**200**), `/approval-chain` (**200**), `/pre-approval-summary` (**200**), `/comments` (**200**), `POST /api/v1/figma-suite/payroll/runs/:id/submit-2fa` | **P0 Fake 2FA Security Bypass (`L169-174`):** Defaults to `code: code || "000000"`; backend (`figma-suite.routes.ts:1915`) skips TOTP check when `twoFactorEnabled === false` and logs `twoFactorVerified: true`. **P1 Funding Bug:** `pre-approval-summary` returns `availableBalance: 0, shortfall: 198100, accountsCount: 0` yet `sufficient: true`! | **P0** |
| 20 | `/hr/payroll/disbursements` | `hr/payroll/disbursements/page.tsx` (559L) + `BankDisbursementWorkspace` | `GET /suite/disbursement/overview` (**200**, 295ms), `/runs/latest/pre-approval-summary` (**200**), `POST /route-preview` (**200**), `GET /api/payroll/disbursement/batches` (**200**, 253ms, 0 batches) | **Fabricated Balance (`L456`):** When `totalBalance === 0` (0 corporate accounts), Sankey chart invents fake balance `totalDisbursementOutflow * 1.25` ("Stays in account: 25% buffer")! Batch creation is buried inside Tab 2 (`Bank Batch Management`). | **P1** |
| 21 | `/hr/payroll/disbursements/routing` | `hr/payroll/disbursements/routing/page.tsx` (510L) | `GET /suite/disbursement/routing-rules` (**200**, 448ms), `POST /route-preview` (**200**) | Works cleanly (`autoPickCheapest: true, instantRailLimit: 500000`), but should be a tab inside Settings → Banking, not a dedicated sidebar/subpage. | **P2** |
| 22 | `/hr/payroll/disbursements/[id]/tracking` | `hr/payroll/disbursements/[id]/tracking/page.tsx` (563L) | `GET /suite/disbursement/batches/:id/tracking`, `POST .../retry` | Live tenant has `0` batches (`batches: []`). Works as detail drill-down only once a batch is created from Tab 2 of `/disbursements`. | **OK** |
| 23 | `/hr/payroll/contractors` | `hr/payroll/contractors/page.tsx` (1,074L) | `GET /suite/contractors` (**200**, 370ms, 0 rows), `/contractor-batches` (**200**, 317ms, 0 rows) | Functional standalone 194J/194C contractor module, but 1,074-LOC page adds another sidebar link; belongs under People Pay → Contractors tab. | **OK** |
| 24 | `/hr/payroll/final-pay` | `hr/payroll/final-pay/page.tsx` (1,148L) | `GET /payroll/suite/final-pay` (**200**, 262ms, `{settlements:[], pendingExits:[]}`), `GET /hr/employees` | **Duplicate Mount Fetch (`L154-158`):** Calls `GET /payroll/suite/final-pay` **twice in parallel** on every mount. Uses hardcoded `DEFAULT_SEVEN_CHECKLIST` disconnected from `/hr/lifecycle/exits` clearance checklists. | **P2** |
| 25 | `/hr/payroll/payslips` | `hr/payroll/payslips/page.tsx` (1,830L) | `GET /api/v1/hr/payroll/payslips` (**200**, 568ms — **120 payslips**), `/download/pdf` (**200** `%PDF-1` 23,075B), `/download/excel` (**200** `.xlsx` 6,974B), `/suite/payslips/:id/detail` (**200**) | **PDF & Excel binaries work!** **HOWEVER:** (1) 120 payslips include 16+ duplicate unpublished Oct 2026 rows; (2) Marcus Vance Nov payslip (`ee5788c2`) shows **double-counted Basic** (`basicSalary: 50000` + `Basic Salary: 25000` inside `earnings` = `92500` Gross, conflicting with billing summary's `67500` sum); (3) PT & TDS are `₹0` on ₹85k–₹92.5k payslips; (4) `ee5788c2` has `status: "draft"` yet `isPublished: true`! | **P0** |
| 26 | `/hr/payroll/payslips/template` | `hr/payroll/payslips/template/page.tsx` (1,090L) | `GET /api/payroll/suite/payslip-templates` (**200**, 257ms) | Functional template designer, but shouldn't be a separate top-level sidebar route; merge into Payroll Settings → Payslip & GL Sync. | **OK** |
| 27 | `/hr/payroll/payslips/insights` | `hr/payroll/payslips/insights/page.tsx` (1,012L) | `GET /suite/runs/:id/delivery-insights` (**200** — 3 recipients, 1 opened, 0 downloaded) | Works cleanly; shouldn't be a separate sidebar route — merge as a tab/drawer in Payslips / Step 3 Release. | **OK** |
| 28 | `/hr/payroll/compensation` | `hr/payroll/compensation/page.tsx` (674L) | `GET /api/hr/compensation/cycles` (**200**, 856ms — 1 cycle), `/arrears` (**200**, 812ms) | Addon-gated (`compensation-planning`); API responds 200 (slow ~850ms). Arrears are consumed by `generate-payslips` (`L928`), which is good. | **OK** |
| 29 | `/hr/payroll/reimbursements-loans` | `hr/payroll/reimbursements-loans/page.tsx` (1,507L) | `GET /api/v1/hr/payroll/loans` (**200**, 410ms — 1 closed loan), `/reimbursements` (**200**, 515ms — 1 approved ₹20k claim) | **Fake OCR Confidence (`L58-111`):** Hardcodes `ocrConfidence: 94–99%` & fake policy caps even when `receiptUrl: null, ocrStatus: "not_processed"` (live `CLM-561696`, `"sadsds"`). **Loan State Bug:** Closed loan `1b966a48` still shows `outstandingBalance: 2500` and 12 `"pending"` installments. **Orphan Claim:** Elena Rostova's ₹20k approved claim is shown as green `"passed"` in payroll checklist yet never paid (no salary assignment). | **P1** |
| 30 | `/hr/payroll/ewa` | `hr/payroll/ewa/page.tsx` (913L) | `GET /api/hr/ewa/overview` (**200**, 876ms — 2 requests, ₹4,800 disbursed, ₹4,800 pending recovery, `autoRecoverInPayroll: true`) | **P0 Double-Payout Financial Leak:** Even though `autoRecoverInPayroll: true` and ₹4,800 is disbursed (`EWA-202612-C59F` for Sarah Connor, who has `salary: null` due to fake ₹45,000 fallback in `wave3-talent-ewa-ai.routes.ts:487`!), primary `generate-payslips` (`hr-payroll.routes.ts:807`) **NEVER deducts EWA drawdowns**. | **P0** |
| 31 | `/hr/payroll/tax` | `hr/payroll/tax/page.tsx` (1,043L) | `GET /api/v1/hr/payroll/tax/declarations` (**200**, 634ms — 3 declarations), `/statutory/programs-summary` (**200**), `/tax/year-end-true-up` (**200**) | **2 P0 Data Bugs in `hr-payroll.routes.ts`:** (1) `GET` maps `d.totalDeclared`/`d.totalApproved` (`L4390-4391`) instead of Prisma fields `totalDeductionClaimed`/`totalDeductionApproved` — so **every declaration shows `totalDeclared: 0, totalApproved: 0`** (even Alex Morgan's verified ₹1,25,000 claim!); (2) `POST` (`L4422`) saves **`otherExemptions` into `otherIncome`**, turning a tax deduction into taxable income! | **P0** |
| 32 | `/hr/payroll/tax/year-end` | `hr/payroll/tax/year-end/page.tsx` (962L) | `GET /suite/tax/year-end-true-up?fy=2026-2027` (**200**, 437ms) | Live data confirms **`totalAnnualLiability: ₹4,69,560`, `totalDeductedYtd: ₹0`, `totalShortfall: ₹4,69,560`** (100% shortfall because monthly runs deducted ₹0 TDS). Should be a tab inside Compliance & Tax Hub. | **P1** |
| 33 | `/hr/payroll/statutory-programs` | `hr/payroll/statutory-programs/page.tsx` (716L) | `GET /suite/statutory/programs-summary` (**200**, 374ms), `/people/summary-metrics` (**200**, 345ms) | Clean read-only summary, but duplicates `/hr/payroll/forms` and `/hr/payroll/tax` filing matrix. Merge into Compliance & Tax Hub. | **P2** |
| 34 | `/hr/payroll/forms` | `hr/payroll/forms/page.tsx` (650L) + `StatutoryReturnsWorkspace` | `GET /api/v1/hr/payroll/forms/summary` (**200**, 252ms), `/compliance/labour-codes/wage-audit` (**200**, 461ms), `/forms/:code/download` (**200** `.xlsx`), `/api/payroll/statutory/filings` (**200**, 0 filings) | Good 4 Labour Codes 50% Wage Audit (5/5 evaluated compliant, 13 missing appointment letters). **However**, all 8 form downloads (`PF_ECR`, `ESIC_RETURN`, `FORM_130`, `FORM_138`, `FORM_16`, `FORM_24Q`, `PT_FORM_5`) return generic ~7KB `.xlsx` spreadsheets rather than EPFO `#~#` ECR / Form 16 PDF (real EPF/ESIC portal generators are hidden in Tab 3 `StatutoryReturnsWorkspace`). | **P1** |
| 35 | `/hr/payroll/statutory-registers` | `hr/payroll/statutory-registers/page.tsx` (300L) | `GET /api/v1/hr/payroll/statutory-registers/:code` (**200**, ~300ms — Forms U/V/W/X/S, 13 emp), `GET .../export` (**200** `.xlsx` 8,221B) | Legal Excel (`.xlsx`) & client CSV work cleanly, **BUT** backend ignores `?format=pdf` and returns `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` (`PK\x03\x04`); registers for Dec 2026 show 13/13 employees at `₹0` ("Pending Run"). Note separate `statutoryRegistersRouter` (`/api/payroll/statutory-registers`) returns `404` on root GET. | **P1** |
| 36 | `/provident-fund` | `provident-fund/page.tsx` (783L) | `GET /api/provident-funds` (**200**, 256ms — 0 rows), `/summary` (**200**, 253ms) | **P0 RBAC Leak + Orphan Silo:** (1) Plain `employee` role gets **HTTP 200** on `GET /api/provident-funds` (missing `requireHrOrAdmin`); (2) Lives completely outside `/hr/payroll/*` and is **NOT linked in `hr-sidebar.ts`**; (3) Its `ProvidentFund` DB table is **completely ignored** by all 3 payroll engines! | **P0** |
| 37 | `/hr/payroll/bank-accounts` | `hr/payroll/bank-accounts/page.tsx` (975L) | `GET /suite/treasury/accounts` (**200**, 247ms, `[]`), `/treasury/liquidity` (**200**, 252ms) | Functional UI (currently 0 connected bank accounts), but redundant dedicated sidebar page — merge into Settings → Banking & Routing. | **OK** |
| 38 | `/hr/payroll/bank-accounts/top-up` | `hr/payroll/bank-accounts/top-up/page.tsx` (840L) | `GET /suite/treasury/top-up` (**200**, 245ms, `[]`), `/guardrails` (**200**) | 840-LOC separate page for top-up transfers; should be a modal inside Banking & Routing tab. | **OK** |
| 39 | `/hr/payroll/cost-allocation` | `hr/payroll/cost-allocation/page.tsx` (649L) | `GET /suite/runs/:id/cost-allocation` (**200** — ₹203,500 allocated across Product & Engineering, `employerStatutory: 0`), `/gl-preview` (**200**) | **Data Omission:** Reports `employerStatutory: 0` on every department despite ₹5,850 actual employer EPF/EDLI/Admin charges on Run `180f7043`. Merge into Accounting/GL tab. | **P1** |
| 40 | `/hr/payroll/accounting-sync` | `hr/payroll/accounting-sync/page.tsx` (792L) | `GET /suite/gl-mapping` (**200**, 504ms — 12 GL accounts), `/gl-preview` (**200** — 3 lines, balanced ₹203,500), `/v1/masterhrms-suite/accounting/postings` (**200**, 256ms) | **Incomplete GL Journal:** `gl-preview` emits only 3 lines (Gross Debit ₹203,500 / Net Credit ₹198,100 / EPF Credit ₹5,400) and **omits Employer Statutory Expense (`5030`, ₹5,850)** even though `5030` is configured and active in `glMapping`! Also awkwardly houses Approval Guardrails settings. | **P1** |
| 41 | `/hr/payroll/billing` | `hr/payroll/billing/page.tsx` (357L) | `GET /api/v1/hr/payroll/runs/:id/billing-summary` (**200**), `/export/master-excel` (**200** `.xlsx` 7,994B), `POST /tax-invoice/pdf` (**200** `%PDF-1.3` 22,707B) | PDF & Master Excel exports work cleanly! **HOWEVER**, inherits Marcus Vance's **double-counted Basic Salary** (`basic: 50000` + `HRA: 10000` + `Special: 7500` = `67,500`, yet `gross: 92,500` — inflating MMU + 18% GST client invoice by **₹32,450**!). | **P0** |
| 42 | `/hr/reports/payroll` | `hr/reports/payroll/page.tsx` (7L) → `/payslip-report` (1,162L) | `GET /api/payroll/payslips` (**200**), `GET /api/employees/departments` (**200**), `/suite/reports/labor-cost` (**200**) | Legacy `/api/payroll/payslips` endpoint leaks **16 unpublished payslips** to plain `employee` role (**P0 RBAC/Privacy leak**). Duplicates `/hr/payroll/payslips` & `/hr/payroll/runs` labor cost chart. | **P0** |
| 43 | `/hr/reports/statutory` | `hr/reports/statutory/page.tsx` (7L) → `/smart-reports/payroll-sheet` (9L) | `GET /api/smart-reports/payroll-sheet` (**200**) | **Wrong Screen + Inflated Aggregates:** Clicking "Statutory Report" opens **Smart Payroll Sheet** (zero PF/ESI/PT/TDS data!) which sums **all 120 historical/duplicate/unpublished payslips** (`employees: 120, grossPay: ₹46,94,700`, listing Marcus Vance & Devon Lane multiple times!). | **P1** |
| 44 | `/payslip-report` & `/smart-reports/payroll-sheet` | Standalone workspace routes (1,162L + 9L) | Same as #42 and #43 | Duplicate legacy workspace pages still accessible directly alongside `/hr/reports/payroll` & `/hr/reports/statutory`. | **P2** |

*(Note: `/tax-summary` [122L] and `/taxes` [466L] are ERP/POS GST product-tax screens — unrelated to Payroll TDS — and should stay clearly out of HR navigation.)*

---

## Section 2: Live End-to-End Payroll Execution & Cross-Role Verification

### 2.1 Non-Destructive Live E2E Draft Run (`[SWARM-AUDIT] January 2027 Dry-Run`)

To verify the actual payroll execution pipeline without touching disbursed runs, we executed a full live draft lifecycle on `http://127.0.0.1:4000` (`default-tenant`) and cleaned it up immediately:

| Step | Live Endpoint Executed | HTTP | Measured Live Result & Defect Exposed |
| --- | --- | :-: | --- |
| **1. Create Draft Run** | `POST /api/v1/hr/payroll/runs` (`periodMonth: 1, periodYear: 2027`) | `201` | Created run `ce4315d7-1254-48a4-94fa-de3e9b28dfa8` (`status: "draft"`, `approvalStatus: "draft"`, `isPublished: false`). |
| **2. Pre-Payroll Checklist** | `GET /api/v1/hr/payroll/runs/ce4315d7.../checklist` | `200` | `3/6` ready, `0` blockers (`canRun: true` EVEN THOUGH 10/13 active employees lack salary structures — marked `severity: "blocker"` yet `status: "warning"`, so `blockerCount: 0`!). Reports Elena Rostova's ₹20k claim `"passed"` even though she has no salary structure. |
| **3. Attendance & Leave Sync** | `POST /api/v1/hr/payroll/runs/ce4315d7.../sync-agent` | `200` | `Payroll Sync Agent completed (4/6 checks ready)` — detected `1` attendance record (`2027-01-01` leave-sync punch) and `0` pending leaves. |
| **4. Calculate Draft Payroll** | `POST /api/v1/hr/payroll/runs/ce4315d7.../calculate` | `200` | **P0 CALCULATION FAILURE:** Returned `employeeCount: 3, totalGross: 50000, totalNet: 48200`! **Devon Lane (Basic ₹85,000) was paid `₹0` and Sarah HR Lead (Basic ₹26,000) was paid `₹0`** because `hr-payroll.routes.ts:1994` only iterates `assignment.items` (`itemsCount: 0` for both) and ignores `assignment.ctcMonthly`/`basicSalary`! Also immediately flipped `run.status` to `"completed"` (`approvalStatus: "calculated"`, `isPublished: false`). |
| **5. Command Hub Cross-View** | `GET /api/payroll/cycles/ce4315d7...` | `200` | **False Stage Completion:** Because `approvalStatus === "calculated"`, Command Hub falsely marked **Stage 3 (Attendance Lock)**, **Stage 4 (Leave/LOP)**, and **Stage 11 (Pre-Run Variance Gate)** as `COMPLETED`/`PASSED` even though neither attendance lock nor variance validation was ever run! |
| **6. Cleanup** | `DELETE /api/v1/hr/payroll/runs/ce4315d7...` | `200` | `Payroll run deleted successfully` — zero `[SWARM-AUDIT]` debris left in DB. |

### 2.2 Attendance / Leave → Payroll Sync Verification

- **What Works:** `PayrollAttendanceService` (`server/src/services/payroll-attendance.service.ts`) properly reads `Attendance` punches, approved `LeaveRequest`s, and approved `OvertimeRequest`s. `GET /api/payroll/suite/attendance-heatmap?month=12&year=2026` (`200 OK`) and `GET /api/payroll/suite/people/leave-payroll-impact?month=12&year=2026` (`200 OK`) both detect live December 2026 leaves (Alex Morgan 1d Annual Leave paid; Sarah Connor 10d Personal Leave unpaid).
- **Where Sync Breaks:**
  1. **Zero-Rupee LOP Blindspot:** `leave-payroll-impact` reports `totalLopDays: 10` for Sarah Connor (`Personal Leave`, `2026-12-17 → 2026-12-31`) with `estimatedLopDeduction: 0` and `totalLopSalaryImpact: 0` (no warning that her salary is unconfigured).
  2. **Conflicting Cutoff Windows:** `PayrollSettings` (`GET /api/hr/payroll/settings`) defines `cutoffDay: 1, cutoffEndDay: 30`, while `PayCalendar` (`GET /api/payroll/suite/calendars`) defines `cutoffDay: 22, approvalDay: 25, payDay: 28`.
  3. **Conflicting Overtime Formulas:** `hr-payroll.routes.ts:979` (`generate-payslips`) calculates OT at **`2.0 × (Basic / 26 / 8)`** (Factories Act), whereas `hr-payroll.routes.ts:2011` (`calculate`) calculates OT at **`1.5 × (MonthlyCTC / 240)`** — two different legal formulas in the same file!
  4. **Ignored Shift Rules:** `ShiftAllowanceRule`s from `/hr/payroll/components/shift-rules` are never applied in `generate-payslips` or `/calculate`.

### 2.3 Payslip Generation & Binary Download Verification

| Export / Download Endpoint | HTTP | Content-Type | Size | Magic Bytes | Verdict |
| --- | :-: | --- | :-: | --- | --- |
| `GET /api/v1/hr/payroll/payslips/:id/download/pdf` | `200` | `application/pdf` | `23,075 B` | `%PDF-1` | **PASS** (valid PDF; note payslip math inside `ee5788c2` double-counts Basic!) |
| `GET /api/v1/hr/payroll/payslips/:id/download/excel` | `200` | `application/vnd.openxmlformats-...sheet` | `6,974 B` | `PK\x03\x04` | **PASS** (valid XLSX) |
| `GET /api/v1/hr/payroll/runs/:id/export/master-excel` | `200` | `application/vnd.openxmlformats-...sheet` | `7,994 B` | `PK\x03\x04` | **PASS** (valid XLSX; inherits Marcus Vance +₹25k Basic double-count!) |
| `POST /api/v1/hr/payroll/runs/:id/tax-invoice/pdf` | `200` | `application/pdf` | `22,707 B` | `%PDF-1.3` | **PASS** (valid HSN 998517 PDF; inherits inflated Gross/GST!) |
| `GET /api/v1/hr/payroll/forms/{PF_ECR,ESIC,FORM_16,TDS_24Q}/download` | `200` | `application/vnd.openxmlformats-...sheet` | `6.9–7.0 KB` | `PK\x03\x04` | **PARTIAL (P1):** Returns generic Excel workbooks instead of EPFO `#~#` ECR text / Form 16 PDF |
| `GET /api/v1/hr/payroll/statutory-registers/FORM_U/export?format=pdf` | `200` | `application/vnd.openxmlformats-...sheet` | `8,221 B` | `PK\x03\x04` | **FAIL (P1):** Ignores `format=pdf` and serves `.xlsx`! |

### 2.4 Cross-Role HR ↔ Employee Handoff Verification (Corroborated Live with `@emp-3`)

Cross-checking `employee@masterhrms.com` (`user-emp-001` → Employee `emp-bday-avatar-001` / `TSV007` Sarah Connor) with `@emp-3` (`#24`, `#39`) — including live HR-side verification of 4 `[SWARM-AUDIT]` submissions created by `@emp-3` — revealed **7 broken HR ↔ Employee handoffs**:

1. **Unpublished Payslip Leak & Direct PDF/Detail Bypass (P0):** While canonical `GET /api/v1/me/payroll/payslips` properly returns `[]` (`0` published payslips for Sarah Connor, matching HR skipping her in Nov 2026 due to missing salary structure), **FOUR endpoints bypass `isPublished: true`**:
   - `GET /api/payroll/payslips` (`payroll.routes.ts`) returns **16 unpublished Oct 2026 draft payslips** (`published=0, unpublished=16`) to plain `employee`!
   - `GET /api/v1/me/payslips` (`employee-self-service.routes.ts:1268`, confirmed by `@emp-3`) leaks the same **16 unpublished payslips**!
   - `GET /api/v1/me/payroll/payslips/:id/download/pdf` (`me-payroll.routes.ts:120`) returns **`200 OK` (23 KB PDF)** on unpublished payslip `b98a20bc-...` even though `GET /api/v1/me/payroll/payslips/b98a20bc-...` properly returns `404`!
   - `GET /api/payroll/suite/payslips/:id/detail` returns **`200 OK`** on unpublished payslip `b98a20bc-...`!
2. **EWA Phantom Salary + Zero Payroll Recovery (P0):** Sarah Connor has `salary: null` on `/me/payroll/salary`, yet `GET /api/me/ewa/my-ewa` (`wave3-talent-ewa-ai.routes.ts:487`) fell back to a **fake ₹45,000 salary** and disbursed **₹1,500** (`EWA-202612-C59F`, `recoveredAt: null`) — while HR's `generate-payslips` (`hr-payroll.routes.ts:807`) **never deducts EWA advances**, creating a direct double-payout financial leak!
3. **Tax Declaration Inversion, FY-Format Drop & Zero-Display Bug (P0 — Live-Verified on `74ccfd17`):** `@emp-3` updated Sarah Connor's declaration (`74ccfd17-09ec-4d9e-94f7-16ac244011c3`) to `taxRegime: "old"`, 80C ₹50,000, 80D ₹15,000 (`totalDeductionClaimed: "65000"`, `status: "submitted"`). Live HR verification proved **4 simultaneous bugs**:
   - `GET /api/v1/hr/payroll/tax/declarations?financialYear=2026-2027` returned **`totalDeclared: 0, totalApproved: 0`** despite `"65000"` claimed (`hr-payroll.routes.ts:4390-4391` reads nonexistent `d.totalDeclared`/`d.totalApproved` — same bug on Alex Morgan's verified `₹1,25,000` row `1b747720`)!
   - `GET /api/v1/hr/payroll/tax/declarations?financialYear=2026-27` returned **`0 rows`** (vs 3 for `2026-2027`) — missing `normalizeFinancialYear()` on HR endpoint!
   - HR `POST /tax/declarations` (`hr-payroll.routes.ts:4422`) saves **`otherExemptions` into `otherIncome`** (turning tax exemption into taxable income)!
   - Employee `/me/payroll/tax` has zero proof-upload UI, and Employee `FORM_12BB`/`FORM_16` PDF (`me-payroll.routes.ts:608`) reads `taxDecl.regime` instead of `taxDecl.taxRegime`, printing **`Declared Tax Regime: NEW`** right above `Declared 80C: INR 50,000`!
4. **Live Loan & Reimbursement Sync Gaps (P1 — Live-Verified on `0490fd2e` & `c39a20e8`):**
   - `@emp-3`'s `[SWARM-AUDIT]` loan (`0490fd2e-18df-4b84-a1c6-b77aae185331`, ₹2,000 / 2mo) appeared in HR `GET /api/v1/hr/payroll/loans` with past UI-hardcoded `deductionStartMonth: "2026-10"` and **`installments: []`** (and HR `PATCH /loans/:id` never generates installments on approval!).
   - `@emp-3`'s `[SWARM-AUDIT]` claim (`c39a20e8-2286-4051-8f0f-3557ce3505ea` / `CLM-802660`, ₹450) appeared in HR `GET /api/v1/hr/payroll/reimbursements` with **`receiptUrl: null`** (Employee UI modal has zero file-upload input!) — which HR UI (`reimbursements-loans/page.tsx:58-111`) falsely badges with **hardcoded 96% OCR confidence**!
   - Also `/me/payroll/reimbursements` & `/me/payroll/loans` return 404; Elena Rostova's unpaid ₹20k claim (`4caceeab`) shows green `"passed"` in payroll checklist despite having no salary structure.
5. **Broken "Ask Payroll" Support Loop (P1 — Live-Verified on `4503905d`):** `@emp-3`'s Ask Payroll ticket (`TCK-731323` / `4503905d-82ec-417b-9fb6-595fea319eb2`, `category: "payroll"`, `status: "open"`) appears in `GET /api/helpdesk/tickets`, **NOT in `/hr/approvals`**, and **`hr-sidebar.ts` has ZERO Helpdesk link**, leaving employee payroll queries invisible to HR!
6. **Statutory KYC Blocker Loop (P1):** Sarah Connor's `/me/payroll/statutory-forms` displays `PAN: Not provided • UAN: Not provided`, matching HR Oct 2026 BLOCKERs (`MISSING_BANK_ACCOUNT`, `INVALID_BANK_IFSC`, `MISSING_PAN`, `MISSING_UAN`) — yet neither HR nor Employee gets an inline self-service prompt to submit PAN/Bank/UAN before payroll cutoff.
7. **Employee RBAC Audit (`23` HR Payroll Endpoints):** `21 / 23` HR payroll endpoints properly returned **`403 Forbidden`** to `employee@masterhrms.com`, **EXCEPT two P0 leaks**: `GET /api/provident-funds` (**200 OK**) and `GET /api/payroll/payslips` (**200 OK**, 16 unpublished payslips).

---

## Section 3: Broken & Disconnected Links in the Payroll Pipeline

### 3.1 Architecture Fault Map (Why Payroll Feels Broken & Overcomplicated)

```
┌─────────────────────────── TODAY'S BROKEN SPLIT-BRAIN ARCHITECTURE ───────────────────────────┐
│                                                                                               │
│  3 LANDING HUBS                3 SETTINGS STORES                 3 CALCULATION ENGINES        │
│  ├─ /hr/payroll/dashboard      ├─ /hr/settings (CMS JSON blob!)  ├─ Engine A: generate-payslips│
│  ├─ /hr/payroll                ├─ /hr/payroll/setup (drops EPF!) │   (hr-payroll.routes:807)  │
│  └─ /hr/payroll/command-hub    └─ /hr/payroll/settings (cutoff=1)│   • Double-counts Basic!   │
│      (hardcoded Oct 2026!)         ≠ PayCalendar (cutoff=22!)    │   • Auto-approves/publishes│
│                                                                  │   • DROPS Variable Inputs! │
│  DISCONNECTED DATA SILOS (WRITTEN, NEVER CONSUMED BY ENGINE A):  │   • DROPS EWA Drawdowns!   │
│  ├─ /hr/payroll/variable-inputs  ──X (ignored by Engine A & B)   │   • DROPS Shift Rules!     │
│  ├─ /hr/payroll/ewa              ──X (ignored -> double pay!)    │   • DROPS Leave Encashment!│
│  ├─ /hr/payroll/components/shift-rules ──X (ignored!)            │   • OT = 2.0x Basic / 26d  │
│  ├─ /hr/payroll/runs/[id] "Exclude Off-Cycle" ──X (dead setting!)├─ Engine B: /runs/:id/calc  │
│  ├─ /hr/payroll/runs/[id] "Request Changes"   ──X (dead setting!)│   (hr-payroll.routes:1891) │
│  ├─ /provident-fund              ──X (orphan table + RBAC leak!) │   • Pays ₹0 if items=[]!   │
│  └─ /hr/payroll/structures       ──X (not selectable in          │   • OT = 1.5x CTC / 30d!   │
│                                       /hr/payroll/employee-sal!) └─ Engine C: Orchestrator    │
│                                                                      (/api/payroll/cycles)    │
│  26 DEAD 404 BACKEND HREFS:                                          • ONLY engine consuming  │
│  └─ PaydeskPayrollService (L96–443): 6/6 Onboarding + 20/20 Search     VarInputs/EWA/Shifts!  │
│                                                                      • Writes UPPERCASE state │
└───────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 3.2 Complete Ledger of Disconnected / Broken Pipeline Links

| # | Broken Link / Disconnection | Exact File & Line Reference | Observed Impact | Sev |
| :-: | --- | --- | --- | :-: |
| 1 | **Primary `generate-payslips` drops Variable Inputs, EWA, Shift Rules & Leave Encashment** | `server/src/routes/hr-payroll.routes.ts:807–1225` | All Paydesk inputs entered on `/variable-inputs`, disbursed `/ewa` advances (₹4,800 live!), `/shift-rules`, and approved leave encashments are silently omitted from payslips. | **P0** |
| 2 | **`generate-payslips` auto-approves & publishes payslips BEFORE Approval step** | `server/src/routes/hr-payroll.routes.ts:1199, 1213–1216` | Sets `payslip.isPublished = true`, `run.status = "completed"`, `run.approvalStatus = "approved"` immediately — making `/hr/payroll/approvals` post-facto theater and producing live `completed + isPublished: true + rejected` corruption (`180f7043`). | **P0** |
| 3 | **Two calculation routes in same file produce different salaries & OT** | `hr-payroll.routes.ts:960–997` vs `1994–2016` | `/calculate` pays **₹0** to Devon Lane (₹85k) & Sarah HR Lead (₹26k) when `assignment.items` is empty and uses 1.5× CTC/240 OT; `generate-payslips` uses 2.0× Basic/208 OT and live Nov run (`ee5788c2`) double-counted Marcus Vance's Basic (`₹50k + ₹25k = ₹92.5k` vs `₹67.5k`), overbilling GST invoice by ₹32,450! | **P0** |
| 4 | **Fake 2FA Payroll Approval Bypass** | `CMS/.../hr/payroll/approvals/page.tsx:169–174` + `server/src/routes/figma-suite.routes.ts:1902–1948` | Frontend sends `code: "000000"`; backend skips TOTP validation whenever `twoFactorEnabled === false` and writes `twoFactorVerified: true` to AuditLog. | **P0** |
| 5 | **26/26 Broken 404 Links in `PaydeskPayrollService`** | `server/src/services/paydesk-payroll.service.ts:96–109, 298–333, 398–443` | Every onboarding checklist link (`/settings/company-profile`, `/payroll/calendar`, `/payroll/people`, `/payroll/treasury`, `/payroll/setup`, `/payroll/guardrails`) and every global payroll search link (`/payroll/home`, `/payroll/cycles`, etc.) 404s. | **P0** |
| 6 | **Tax Declaration `otherExemptions → otherIncome` & `totalDeclared: 0`** | `server/src/routes/hr-payroll.routes.ts:4390–4391, 4422` | Reads nonexistent `d.totalDeclared`/`d.totalApproved` (always returns `0`); writes `otherExemptions` into taxable `otherIncome`. | **P0** |
| 7 | **Unpublished Payslip & PF RBAC Leaks** | `server/src/routes/payroll.routes.ts` (`/api/payroll/payslips`), `employee-self-service.routes.ts:1268`, `hrm-extensions.routes.ts` (`/api/provident-funds`) | Plain `employee` gets `200 OK` on `/api/provident-funds` and sees **16 unpublished draft payslips** via `/api/payroll/payslips` & `/api/v1/me/payslips`. | **P0** |
| 8 | **`Exclude Off-Cycle` & `Request Changes` are No-Op Dead Writes** | `server/src/routes/figma-suite.routes.ts:1871–1900, 1952–1973` | Saves `payroll_offcycle_${id}` and `payroll_changes_${id}` to `tenantSettings` (`category: "figma_payroll"`) — **never read anywhere** in payroll calculation or UI. | **P1** |
| 9 | **`/hr/payroll/setup` silently drops EPF/ESI ceilings, rates & working days** | `CMS/.../hr/payroll/setup/page.tsx:31–58, 250` | Never hydrates `settingsData`; Save mutation drops 5 statutory inputs + uncontrolled working days while toasting "saved successfully to database". | **P1** |
| 10 | **Salary Structures ↔ Employee Salaries Broken Link** | `CMS/.../hr/payroll/employee-salaries/page.tsx:92–99` | Templates built on `/hr/payroll/structures` cannot be selected or assigned on `/hr/payroll/employee-salaries`. | **P1** |
| 11 | **Duplicate Period Runs Break MoM Bridge & Command Hub** | Live DB `10/2026`: `ff76d37a` (₹0 draft, `approved`) vs `d1821bb5` (₹274k, `CLOSED`) | `PaydeskPayrollService.getRunBridge` picks empty ₹0 draft (`+₹1,98,100` delta) vs `/dashboard/payroll` (`-27.7%`). No unique `(tenantId, periodMonth, periodYear, runType)` constraint on regular runs! | **P1** |
| 12 | **Orphan `/provident-fund` & `/hr/settings?tab=salary-settings`** | `CMS/.../provident-fund/page.tsx`, `CMS/.../hr/settings/page.tsx:557` | Both store PF/ESI configuration in isolated tables / CMS JSON blobs (`/cms/pages/tenant-...-salary-settings`) ignored by every payroll engine. | **P1** |
| 13 | **`pre-approval-summary` Liquidity Contradiction & Sankey Fake Balance** | `paydesk-payroll.service.ts` (`sufficient: true` at `balance: 0, shortfall: 198100`) & `disbursements/page.tsx:456` | Approvers see green "sufficient funding" and a fabricated 125% Sankey balance when **zero corporate bank accounts exist**. | **P1** |
| 14 | **GL Preview & Cost Allocation Omit Employer Statutory Liabilities** | `paydesk-payroll.service.ts` (`gl-preview` & `cost-allocation`) | Omits ₹5,850 employer EPF/EDLI/Admin charges despite active GL account `5030` in `glMapping`. | **P1** |
| 15 | **Statutory Report Wrong Component & Register PDF Returns Excel** | `CMS/.../hr/reports/statutory/page.tsx:3`, `hr-payroll.routes.ts:4928` | `/hr/reports/statutory` renders 120-row raw payroll sheet; `statutory-registers/:code/export?format=pdf` returns `.xlsx`. | **P1** |

---

## Section 4: Today's Click & Page-Hop Map (Setup → Monthly Payroll → Payslip Release)

### 4.1 One-Time Payroll Setup Today (**8 Separate Pages · 31+ Clicks**)

1. `/hr/payroll/setup` → configure cutoff/bank → click Save *(4 clicks — silently loses EPF/ESI!)*
2. `/hr/payroll/settings` → configure 36-state employer statutory settings → click Save *(5 clicks)*
3. `/hr/payroll/calendar` → configure Pay Day / Cut-Off Day *(conflicts with #1!)* → Save *(4 clicks)*
4. `/hr/payroll/components` → create/verify Earning & Deduction components *(4 clicks)*
5. `/hr/payroll/structures` → build CTC template *(4 clicks — unusable in #6!)*
6. `/hr/payroll/employee-salaries` → manually assign basic + individual checkboxes per employee *(5 clicks/employee)*
7. `/hr/payroll/bank-accounts` + `/hr/payroll/disbursements/routing` → add corporate bank & rail rules *(5 clicks)*
8. `/hr/payroll/accounting-sync` + `/hr/payroll/payslips/template` → map GL accounts, guardrails, payslip logo *(4+ clicks)*

### 4.2 Monthly Payroll Execution Today (**11 Distinct URL Hops · 24–29 Clicks**)

| Stage | Current URL(s) Visited | Exact Clicks Required Today | Friction / Failure Today |
| --- | --- | :-: | --- |
| **1. Check Readiness** | `/hr/payroll/dashboard` → `/hr/payroll` | 3 clicks | User sees 3 different hubs in sidebar ("Payroll Home", "Payroll Hub", "Payroll Command Hub") and stale Nov 2026 date. |
| **2. Attendance & Leave Check** | `/hr/attendance` → `/hr/leave/applications` → `/hr/payroll/reimbursements-loans` → `/hr/payroll/ewa` | 6 clicks across 4 URLs | Must manually check 4 screens; EWA & Shift Rules aren't even pulled into Paydesk run! |
| **3. Variable Inputs** | `/hr/payroll/variable-inputs` | 3 clicks (Add/CSV → Lock) | **Wasted effort:** Locked inputs are silently ignored by `/hr/payroll/runs`! |
| **4. Create & Sync Run** | `/hr/payroll/runs` → modal "New Pay Run" → click into `/hr/payroll/runs/[id]` → "Run Sync Agent" | 5 clicks across 2 URLs | Can accidentally create duplicate period runs (`10/2026` × 2); checklist marks 10 missing salaries as warning (`canRun: true`). |
| **5. Calculate & Variance** | `/hr/payroll/runs/[id]` → "Generate Payslips" → `/hr/payroll/runs/[id]/bridge` | 3 clicks across 2 URLs | Clicking Generate Payslips **already approves & publishes** payslips before approval! Bridge compares against ₹0 empty draft. |
| **6. Approve (2FA)** | `/hr/payroll/approvals?runId=...` → 3 manual preflight checkboxes → "Approve & Release" | 5 clicks | Sends fake `"000000"` 2FA; liquidity card falsely claims `sufficient: true` at ₹0 balance. |
| **7. Disburse Bank Batch** | `/hr/payroll/disbursements?runId=...` → Tab "Bank Batch Management" → Create → Approve → Generate CSV → Mark Disbursed | 5 clicks (+ `/tracking`) | Sankey fakes 125% balance; batch creation hidden in Tab 2. |
| **8. Payslips, GL & Statutory** | `/hr/payroll/payslips` (Dispatch) → `/hr/payroll/payslips/insights` → `/hr/payroll/accounting-sync` (Post GL) → `/hr/payroll/forms` → `/hr/payroll/statutory-registers` | 5–6 clicks across 5 URLs | Requires hopping through 5 post-run pages; GL omits employer statutory; forms download generic `.xlsx`. |
| **TOTAL MONTHLY RUN** | **11–14 Separate Page URLs** | **24–29 Clicks** (core happy path) / **35+ Clicks** (with compliance + GL) | **High cognitive overload, broken handoffs, silent data loss** |

---

## Section 5: Ultra-Simple 3-Step Payroll Redesign Blueprint

**Design Objective (User's #1 Goal):** Collapse **40 `/hr/payroll/*` pages + 4 stray payroll/PF/report pages (`44` total) and `34` sidebar menu links** into **1 Unified Execution Engine + 3 Core Surfaces (+ 1 People Pay tab)** — **ZERO lost enterprise power**, **zero broken bookmarks** (via `next.config.ts` `?tab=` redirects), cutting monthly payroll from **11+ page hops & 24–29 clicks → 1 single-route wizard & 6–7 clicks (`-76%` clicks, `-91%` page hops)**.

### 5.1 Architectural Foundation (Non-Negotiable Backend Unification First)

Before touching UI, retire the split-brain engines:
1. **Single Canonical Payroll Engine:** Make **`PayrollOrchestratorService`** the **only** calculation engine behind `/api/v1/hr/payroll/runs/*`. Retire duplicate calculation logic in `hr-payroll.routes.ts:807` (`generate-payslips`) and `hr-payroll.routes.ts:1891` (`calculate`), and retire `figma-suite.routes.ts:1871–1973` dead `tenantSettings` writes.
2. **Single Strict State Machine + DB Uniqueness:** Enforce unique `(tenantId, periodMonth, periodYear)` for `runType = 'regular'` (non-cancelled) and a single canonical lowercase enum on `PayrollRun.status` (retire dual `status` vs `approvalStatus` drift):
   `draft` → `calculated` *(preview only, `isPublished: false`)* → `pending_approval` → `approved` *(real verified TOTP/Email-OTP or explicit maker-checker approval)* → `disbursed` → `closed` *(payslips published `isPublished: true`, GL auto-posted, EWA/Loans/VariableInputs/Encashments atomically marked recovered/paid, SHA-256 hash sealed)*.
3. **Mandatory Input Ingestion Contract:** Every run calculation automatically pulls:
   - Active `EmployeeSalaryAssignment` (respecting `SalaryStructure` template OR explicit items, falling back to `ctcMonthly`, **never double-counting Basic** and **never paying ₹0** for valid assignments)
   - `PayrollAttendanceService` using **one single** `PayCalendar.cutoffDay` + statutory **2.0× Basic/26d** OT + active `ShiftAllowanceRule`s
   - Locked `PayrollVariableInput`s + approved `LeaveEncashmentRequest`s + finance-approved `ExpenseClaim`s + active `Loan` EMIs + disbursed `EwaDrawdownRequest`s (`recoveredAt: null`) + verified `EmployeeTaxDeclaration` (`taxRegime`, `totalDeductionApproved`) + 36-state PT/EPF/ESIC/LWF/TDS rules.
4. **Fix All 26 Dead Backend Links & Security Holes:** Prefix all `PaydeskPayrollService` `href`s to canonical `/hr/payroll/*` hubs; enforce `isPublished: true` on `/api/payroll/payslips` & `/api/v1/me/payslips`; enforce `requireHrOrAdmin` on `/api/provident-funds`; fix `hr-payroll.routes.ts:4390` (`totalDeductionClaimed`/`Approved`) & `L4422` (`otherExemptions`); remove hardcoded `"000000"` 2FA bypass.

---

### 5.2 New Ultra-Simple Information Architecture (34 Sidebar Links → 4 Clean Links!)

```
Finance & Payroll (4 Sidebar Items — down from 34!)
├── 1. Run Payroll          /hr/payroll                  ← Guided 3-Step Monthly Wizard + Run History & Off-Cycle/F&F switcher
├── 2. People Pay           /hr/payroll/people           ← Tabbed: Employee Salaries | Loans, Claims & EWA | Contractors | Increments & F&F
├── 3. Compliance & Tax     /hr/payroll/compliance       ← Tabbed: Monthly Filings (EPF/ESIC/PT/TDS) | Statutory Registers | Tax & Year-End | Labour Codes
└── 4. Payroll Settings     /hr/payroll/settings         ← Tabbed: Schedule & Autopilot | Structures & Components | Statutory (36 States) | Banking & Routing | Payslip & GL Sync | Guardrails
```

---

### 5.3 Surface 1 — Guided 3-Step Monthly Run Payroll Wizard (`/hr/payroll`)

**Single URL (`/hr/payroll?runId=...&step=1|2|3`)** with a compact top summary strip (Current Month, Pay Day Countdown, AutoPilot pill, and top-right **"Run History / Off-Cycle / F&F"** switcher). Everything needed to execute monthly payroll happens in **3 linear steps on ONE screen**, using inline **Slide-Over Drawers** for exceptions so HR never loses context!

```
┌─────────────────────────────────────────────────────────────────────────────────────────────────┐
│  December 2026 Payroll  ·  Pay Day Dec 28 (6d left)  ·  [AutoPilot: Off ▾]   [History] [+ Off-Cycle]│
│  ┌──────────────────────────────┐  ┌──────────────────────────────┐  ┌─────────────────────────┐│
│  │ ① Verify Inputs & Sync  ✓   │─▶│ ② Review & Variance Check    │─▶│ ③ Approve, Pay & Release││
│  └──────────────────────────────┘  └──────────────────────────────┘  └─────────────────────────┘│
└─────────────────────────────────────────────────────────────────────────────────────────────────┘
```

#### **Step 1: Verify Inputs & Sync** *(Clicks: 2 — "Sync & Review" → "Continue to Calculate")*
- **Auto-Synced Strip (runs automatically on open — zero manual "Sync Agent" click needed):**
  - **Attendance, LOP & Overtime** *(pulled live from Attendance & Leave using Pay Calendar cutoff; shows exact LOP days & OT hours; click any flagged employee to adjust LOP inline in a drawer — no hopping to `/hr/attendance`!)*
  - **Auto-Attached Payouts & Recoveries** *(1 unified live card listing Approved Reimbursements, Loan EMIs, Leave Encashments, Shift Allowances, and Disbursed EWA Drawdowns with checkboxes to defer/hold any item)*
  - **Inline Variable Pay Table** *(add Bonus / Commission / Ad-Hoc Deduction or drop CSV right inside Step 1 — replaces the separate 1,201-LOC `/variable-inputs` page!)*
- **Grouped "Fix Before Calculating" Blocker Banner (Keka-style):**
  - E.g. *"10 employees missing salary structure · 9 missing Bank/IFSC"* → **1-click "Fix Inline" slide-over** assigns a Salary Structure template or requests Bank/PAN KYC directly from the employee via ESS notification (no hopping to `/hr/employees`!).
- **Primary CTA:** `[ Calculate Payroll → ]` *(1 click — runs dry-run calculation via unified `PayrollOrchestratorService`, keeping `isPublished: false`!)*

#### **Step 2: Review Calculation, Variance & Statutory** *(Clicks: 2 — Inspect/Hold any outlier → "Submit for Approval")*
- **Hero Totals Strip:** Gross Pay · Total Deductions (EPF / ESIC / PT / TDS / Loans / EWA) · **Net Payable** · Total Employer Cost (CTC) · **MoM Delta vs Last Closed Run** (click delta pill to expand inline Waterfall Bridge — replaces separate `/runs/[id]/bridge` page!).
- **Inline Variance & Compliance Guardrails:**
  - Automatically flags **Blockers** (Negative Net Pay, Missing Bank/IFSC, >±25% MoM Net Variance, Code on Wages <50% Basic violation) vs **Warnings** (Missing PAN/UAN).
  - Inline **Pay Register Table** with filter pills (`All`, `Flagged`, `On Hold`, `Zero/Skipped`) — click any row to inspect full Earnings/Statutory/Tax breakdown, apply an audited one-time adjustment, or toggle **Hold / Move to Off-Cycle** *(actually excludes them from this run & queues an Off-Cycle draft!)*.
  - Secondary utility button: `[ What-If Simulator ]` (opens slide-over drawer — replaces separate `/simulator` page).
- **Primary CTA:** `[ Confirm & Proceed to Approve → ]` *(1 click)*

#### **Step 3: Approve (Real 2FA), Disburse & Release** *(Clicks: 2–3 — Verify & Approve → Execute & Publish)*
- **Live Treasury & Dual-Approval Card:** Shows real connected Corporate Bank balance vs Required Net + Statutory (strict `sufficient: false` if balance < required, with inline `[ Top Up ]` drawer — zero fake 125% Sankey!).
- **Real Maker-Checker + 2FA Sign-Off:** Enforces configured guardrails (e.g., dual approval above ₹10L); verifies real TOTP or Email OTP (never `"000000"`) and displays inline HR ↔ Finance comment thread.
- **One-Click Post-Approval Release Checklist (Automated Batch Execution):**
  1. **Generate Bank Payout Batch** *(smart-routed HDFC Enet / ICICI CIB / SBI CMP CSV + live UTR tracking drawer)*
  2. **Publish & Dispatch Payslips** *(sets `isPublished: true`, sends Email/WhatsApp/ESS push, shows live Open/Download delivery tracker inline)*
  3. **Auto-Post Balanced GL Journal** *(includes both Employee + Employer Statutory `5030` lines, with Department Cost Allocation breakdown)*
  4. **Lock Statutory Liabilities & Optional Client Invoice** *(seals SHA-256 hash, queues EPF/ESIC/PT/TDS filings in Compliance tab, and enables 1-click HSN 998517 Billing PDF for staffing tenants)*
- **Primary CTA:** `[ Approve & Release Payroll ]` → **DONE in 6–7 total clicks on 1 URL!**

---

### 5.4 Surface 2 — Unified Payroll Settings Hub (`/hr/payroll/settings?tab=...`)

Replaces **14+ scattered configuration pages** (plus `/hr/settings?tab=salary-settings`) with **1 clean tabbed hub** backed by **one single database source of truth**:

| Tab (`?tab=`) | Pages Absorbed | Core Capabilities Preserved |
| --- | --- | --- |
| `schedule` | `/calendar`, `/autopilot`, `/setup` (cycles tab) | Single Pay Cycle & Cut-Off Day (eliminates Day 1 vs Day 22 conflict!), 12-month Holiday Shift Calendar, True AutoPilot schedule (with 24h cancel window & variance pause %). |
| `structures` | `/structures`, `/components`, `/components/shift-rules` | Earnings/Deductions Components + Formula Tester, CTC Structure Templates (50-20-15-5-5-5), and Shift Allowance Rules — directly wired to Employee Salaries & unified Engine. |
| `statutory` | `/settings` (36-state registry), `/setup` (EPF/ESI/PT), `/hr/settings?tab=salary-settings` | All-India 36 State/UT Statutory Registry (EPF, ESIC, PT, LWF, Gratuity, ITA 2025 TDS), Gazette Amendment Ingestion, Calculation Simulator. |
| `banking` | `/bank-accounts`, `/bank-accounts/top-up`, `/disbursements/routing`, `/setup` (bank tab) | Corporate Funding Accounts, Liquidity & Top-Up Modal, Smart Rail Routing (NEFT/IMPS/RTGS), Bank File Formats (HDFC/ICICI/SBI/Axis). |
| `payslip-gl` | `/payslips/template`, `/accounting-sync`, `/cost-allocation` | Branded Payslip Template & Password Policy, Chart-of-Accounts GL Mapping (incl. Employer Statutory `5030`), Department Cost Centers & Auto-Post rules. |
| `guardrails` | Guardrails section of `/accounting-sync` & `/approvals` | Dual-approval thresholds, mandatory TOTP/Email 2FA enforcement, bank-change cooling-off hours, off-cycle finance sign-off policy. |

---

### 5.5 Surface 3 — Statutory, Tax & Compliance Hub (`/hr/payroll/compliance?tab=...`)

Replaces **8 fragmented statutory/tax/PF pages** with **1 clean compliance center**:

| Tab (`?tab=`) | Pages Absorbed | Core Capabilities Preserved |
| --- | --- | --- |
| `filings` | `/forms` (Tab 1 & Tab 3 ECR/ESIC), `/statutory-programs` | Monthly Due-Date Calendar (7th TDS / 15th EPF & ESIC / State PT), 1-click **real EPFO `#~#` ECR text**, **ESIC portal CSV**, PT Form 5, Form 130/138 (ITA 2025), Legacy Form 16/24Q PDFs, TRRN/Challan recording. |
| `registers` | `/statutory-registers`, `/hr/reports/statutory` | Forms U, V, W, X, S (TN Rule 16(1)/18(4)) with working **both** Legal Excel (`.xlsx`) AND real PDF (`%PDF`) exports (fixing `?format=pdf` bug and retiring miswired `/hr/reports/statutory`). |
| `tax` | `/tax`, `/tax/year-end` | Employee Old vs New Regime declarations, Proof Verification Queue (fixing `totalDeclared: 0` & `otherExemptions` bugs), and Year-End Tax True-Up apply-to-run action. |
| `labour-codes` | `/forms` (Tab 2 Wage Audit), `/provident-fund` | Four Labour Codes 50% Basic Wage Rule Audit, Fixed-Term Gratuity tracker, and consolidated EPF/VPF enrollment view (eliminating orphan `/provident-fund` table & RBAC leak). |

---

### 5.6 Surface 4 — People Pay Hub (`/hr/payroll/people?tab=...`) *(Consolidates Operational Pay Pages)*

Replaces **6 operational people-pay pages** cleanly outside the Run Payroll wizard:
- `?tab=salaries` ← `/hr/payroll/employee-salaries` + `/hr/payroll/salaries` *(adds **Salary Structure Template selector** + bulk-assign CTA!)*
- `?tab=claims-loans` ← `/hr/payroll/reimbursements-loans` + `/hr/payroll/ewa` *(unified claims/loans/EWA approval queue; removes fake 96% OCR; fixes EWA ₹45k fallback & auto-recovery)*
- `?tab=contractors` ← `/hr/payroll/contractors` *(194J/194C payouts)*
- `?tab=increments-fnf` ← `/hr/payroll/compensation` + `/hr/payroll/final-pay` *(increments/arrears + unified Exit-linked F&F settlement)*
- `?tab=payslips-billing` ← `/hr/payroll/payslips` + `/hr/payroll/payslips/insights` + `/hr/payroll/billing` + `/hr/reports/payroll` *(historical payslip archive, delivery tracker, labor cost analytics, and HSN 998517 staffing billing)*

---

### 5.7 Complete Before → After Consolidation & Impact Summary

| Metric | Today (Measured Live) | After 3-Step Redesign | Reduction / Impact |
| --- | :---: | :---: | :---: |
| **Total Payroll Route Pages** | **44 pages** (`40` `/hr/payroll/*` + `4` stray) | **4 canonical tabbed hubs** *(+ `next.config.ts` `?tab=` redirects)* | **-90.9% pages** (zero broken links) |
| **HR Sidebar Payroll Links** | **34 links** | **4 links** (`Run Payroll`, `People Pay`, `Compliance & Tax`, `Payroll Settings`) | **-88.2% sidebar clutter** |
| **Payroll Calculation Engines** | **3 competing engines** + `figma-suite` shims | **1 unified `PayrollOrchestratorService`** | **100% math & state consistency** |
| **Payroll Settings Stores** | **3 disconnected stores** (+ CMS blob) | **1 unified DB settings model** | **Zero silent config loss** |
| **Page Hops to Run Monthly Payroll** | **11–14 URL hops** | **1 single-route wizard (`/hr/payroll`)** | **-91% page hops** |
| **Clicks to Run Monthly Payroll** | **24–29 clicks** *(35+ w/ GL & filings)* | **6–7 clicks** *(0 clicks w/ True AutoPilot)* | **-76% clicks** |
| **Clicks for Initial Payroll Setup** | **31+ clicks across 8 pages** | **~10 clicks across 1 guided Settings Hub** | **-68% setup friction** |

### 5.8 Zero-Breakage `next.config.ts` Redirect Map (Sample)

All 40 legacy URLs cleanly redirect to `?tab=` / `?step=` equivalents so bookmarks, emails, and deep-links never 404:
- `/hr/payroll/dashboard`, `/hr/payroll/command-hub`, `/hr/payroll/runs`, `/hr/payroll/variable-inputs`, `/hr/payroll/approvals`, `/hr/payroll/disbursements`, `/hr/payroll/off-cycle`, `/hr/payroll/simulator` → `/hr/payroll?step=...` / `?view=...`
- `/hr/payroll/setup`, `/hr/payroll/calendar`, `/hr/payroll/autopilot`, `/hr/payroll/structures`, `/hr/payroll/components`, `/hr/payroll/components/shift-rules`, `/hr/payroll/bank-accounts`, `/hr/payroll/bank-accounts/top-up`, `/hr/payroll/disbursements/routing`, `/hr/payroll/payslips/template`, `/hr/payroll/accounting-sync`, `/hr/payroll/cost-allocation` → `/hr/payroll/settings?tab=...`
- `/hr/payroll/tax`, `/hr/payroll/tax/year-end`, `/hr/payroll/statutory-programs`, `/hr/payroll/forms`, `/hr/payroll/statutory-registers`, `/provident-fund`, `/hr/reports/statutory` → `/hr/payroll/compliance?tab=...`
- `/hr/payroll/employee-salaries`, `/hr/payroll/salaries`, `/hr/payroll/reimbursements-loans`, `/hr/payroll/ewa`, `/hr/payroll/contractors`, `/hr/payroll/compensation`, `/hr/payroll/final-pay`, `/hr/payroll/payslips`, `/hr/payroll/payslips/insights`, `/hr/payroll/billing`, `/hr/reports/payroll`, `/payslip-report` → `/hr/payroll/people?tab=...`

---

## Section 6: Prioritized Remediation Roadmap

1. **Phase 0 — Pre-Production Financial & Security Fixes (Must Fix Before Any Live Payroll):**
   - Retire `hr-payroll.routes.ts` duplicate calculation logic (`L807` & `L1891`); route all runs through `PayrollOrchestratorService` (fixes ₹0 pay, Basic double-count, OT mismatch, dropped Variable Inputs / EWA / Shift Rules / Encashments, and auto-publishing before approval).
   - Remove hardcoded `"000000"` 2FA bypass in `approvals/page.tsx:171` & `figma-suite.routes.ts:1915`.
   - Enforce unique `(tenantId, periodMonth, periodYear)` for active regular runs and clean up corrupted DB runs (`180f7043`, duplicate `ff76d37a`).
   - Fix `hr-payroll.routes.ts:4390–4391` (`totalDeductionClaimed`/`Approved`) & `L4422` (`otherExemptions` ≠ `otherIncome`).
   - Lock down `GET /api/payroll/payslips`, `GET /api/v1/me/payslips` (`isPublished: true`), `GET /api/provident-funds` (`requireHrOrAdmin`), and remove fake ₹45,000 EWA salary fallback (`wave3-talent-ewa-ai.routes.ts:487`).
   - Fix all 26 dead `href`s in `PaydeskPayrollService` (`L96–443`) and delete/redirect silent-data-loss `/hr/payroll/setup`.
2. **Phase 1 — Ultra-Simple 3-Step Payroll Wizard & Consolidation:**
   - Ship single-route 3-Step Run Payroll Wizard (`/hr/payroll`) with inline Fix-Blockers drawer, live MoM bridge against last closed run, real liquidity gate (remove `sufficient: true` at ₹0 balance & fake 125% Sankey), real OCR badge (remove hardcoded 94%–99%), and Employer Statutory `5030` in GL preview.
   - Collapse 44 pages → 4 canonical tabbed hubs (`Run Payroll`, `People Pay`, `Compliance & Tax`, `Payroll Settings`) with `next.config.ts` `?tab=` redirects, wire Salary Structure Templates into Employee Salaries, fix `?format=pdf` on statutory registers, and make EPF `#~#` ECR / Form 16 PDF first-class downloads in Compliance Hub.
3. **Phase 2 — Delight & Zero-Touch Payroll Automation:**
   - Enable true variance-gated **AutoPilot** (T-1 scheduled draft + 24-hour cancel window), ESS inline PAN/Bank/UAN KYC self-fix flow, and Employee Old-vs-New Tax Regime Calculator + Proof Uploader.
