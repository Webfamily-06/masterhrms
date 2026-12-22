# MasterHRMS Phase 1 Remediation & Live QA Verification Report (`PHASE_1_REMEDIATION_REPORT`)

**Verification Date:** 2026-12-22
**QA Gate Owner:** `p1-qa-verifier` (Phase 1 Build, Test & Live Regression QA Gate)
**Implementation Workers:** `p1-payroll-hub`, `p1-tenant-admin`, `p1-hr-core`, `p1-hr-talent-exit`, `p1-ess-polish`, `p1-nav-perf`
**Target Codebase:** `C:\Users\TSV Global Solutions\Documents\hrms`. Cumulative working tree (Phase 0 + Phase 1): `329` entries (`140` CMS, `170` server, `69` new files), plus `6` new Phase 1 Vitest suites with `60` regression tests.
**Live Environments Verified:**
- Express API `http://localhost:4000`, fresh `server/dist/index.js`
- CMS `http://default-tenant.localhost:3000`, Next.js `16.5.3` Turbopack, restarted to load the new `next.config.ts` redirects

**Governance Compliance:**
- `0` edits to `server/prisma/schema.prisma`
- `0` `.env` edits
- `0` git commits or pushes
- `0` dirty test records: every live probe was read-only or rejected with `403`, and the Quick-Hire drawer was opened but never submitted

Related reports: [MASTER_PRODUCTION_READINESS_REPORT.md](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/production-audit-2026-12/MASTER_PRODUCTION_READINESS_REPORT.md) · [PHASE_0_REMEDIATION_REPORT.md](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/production-audit-2026-12/PHASE_0_REMEDIATION_REPORT.md)

---

## 1. Executive Summary & Updated Verdict

> [!IMPORTANT]
> ### **Updated verdict: `GO (CONTROLLED PILOT)` / `CONDITIONAL GA`. Overall weighted readiness score: `86 / 100` (`+8` from Phase 0's `78 / 100`; `+45` from the `41 / 100` baseline)**
>
> All **28 / 28** P1 high-severity defects (`M-P1-01` .. `M-P1-28`) are remediated in code. Verification results:
> - **TypeScript:** `0` errors in `server/` and `CMS/`.
> - **Vitest:** `56 / 56` files and `387 / 387` tests pass. This includes all `10` Phase 0 + Phase 1 suites (`117 / 117`).
> - **Live API:** `47 / 47` probes pass on port `4000`.
> - **Redirects:** `11 / 11` legacy Payroll redirects resolve `307 → 200`.
> - **Playwright:** `49 / 49` single-tab Chromium routes pass, with `0` console errors, `0` page errors, `0` HTTP 5xx and `0` unexpected 403s.
>
> The QA gate caught **2 regressions** that the workers' unit tests had missed. Both were routed to their owners, fixed and re-verified before sign-off (see §2.4).

### Phase 1 P1 Closure Breakdown (`28 / 28` Remediated)

| Verification Status | Count | Master P1 IDs |
| :--- | :---: | :--- |
| **`FIXED & VERIFIED`** *(live API and/or live Playwright, plus unit tests and typecheck)* | **21** | `M-P1-01`, `M-P1-02`, `M-P1-03`, `M-P1-04`, `M-P1-05`, `M-P1-07`, `M-P1-08`, `M-P1-09`, `M-P1-11`, `M-P1-13`, `M-P1-14`, `M-P1-15`, `M-P1-16`, `M-P1-17`, `M-P1-18`, `M-P1-19`, `M-P1-20`, `M-P1-21`, `M-P1-22`, `M-P1-24`, `M-P1-25` |
| **`FIXED (STATIC)`** *(code fixed, proven by Vitest unit tests, typecheck clean; live write paths deliberately not run under the zero-dirty-data rule)* | **7** | `M-P1-06`, `M-P1-10`, `M-P1-12`, `M-P1-23`, `M-P1-26`, `M-P1-27`, `M-P1-28` |
| **`DEFERRED`** | **0** | None |

### The 4 Flagship Flow Simplifications (User Mandate)

| # | Flagship Flow | Before (Audit) | After Phase 1 (Live Verified) |
| :---: | :--- | :--- | :--- |
| **1** | **Payroll: 44 pages → 4 hubs, with a 3-step wizard** | 34 Payroll sidebar items across 44 fragmented pages. The run flow went through `command-hub` → `runs` → `variable-inputs` → `approvals` → `disbursements` with dead ends. | 4 sidebar hubs: `Run Payroll`, `People Pay`, `Compliance & Tax`, `Payroll Settings`. Each hub's `page.tsx` is **105–135 LOC** and lazy-loads its tabs with `next/dynamic({ ssr:false })` and `?tab=` URL sync. `/hr/payroll` is a single-route **Verify → Review → Approve/Disburse/Publish** wizard. All **21** hub/tab URLs load `200` with zero errors. All legacy URLs `307`-redirect to the matching hub tab, and `/hr/payroll/runs/[id]` stays deep-linkable (`200`). |
| **2** | **Hiring: 5-step wizard → 6-field Quick-Hire drawer** | Step 1 forced a password before the login toggle. Step 5 hard-blocked on 5 mandatory uploads. No onboarding, shift or leave seeding. | A `Quick Hire` button on `/hr/employees` opens a drawer. Live check confirmed `Work Email`, `Date of Joining`, `Department`, `CTC`, plus the auto-provision toggles. Day-1 default shift roster, pro-rated leave accruals and onboarding checklist are seeded post-commit. The full form's toggle order is fixed and document uploads are optional. |
| **3** | **Employee ↔ HR service loop (Helpdesk + Approvals)** | HR had no Helpdesk link. SLAs lived in browser `localStorage`. ESS showed fake stats (`Siddharth Verma`, `1.8 Hours`). `/hr/approvals` lacked WFH, timesheet, asset and helpdesk items. | `HR Helpdesk` is in the HR sidebar. `/hr/helpdesk` is a DB-backed service desk with SLA CRUD (`/api/helpdesk/sla-policies`, where the employee `POST` gets `403`) and live stats computed from real tickets. `/me/helpdesk` is read-only, with no fake text. The unified inbox now carries `timesheet`, `asset_request`, `helpdesk_ticket`, `leave`, `regularization`, `shift_swap`, `profile_change`, `payroll_run`, `workflow` and `alert`. |
| **4** | **Exit: 4 split engines → 1 Exit Hub → F&F** | `notice-period`, `exits`, `exit-intelligence` and `final-pay` ran 4 separate state machines, with manual salary re-entry. | All views use the canonical `EmployeeExit` (`/api/v1/hr/lifecycle/exits` returns `200`). Each exit shows live No-Dues progress by department and its unreturned-asset count, with a 1-click `Launch F&F Settlement` link to `/hr/payroll/people?tab=increments-fnf`. |

### Module Readiness Scorecard (Phase 0 vs Phase 1)

| Module / Track | Post-Phase 0 | Post-Phase 1 | Delta | Key Post-Phase 1 State |
| :--- | :---: | :---: | :---: | :--- |
| **1. Tenant Admin Portal** | `82` | **`88`** | `+6` | HR gets scoped access to HR-policy settings (`200`). HR is locked out of data-export, storage, billing invoices and custom-domain (`403` ×4), while admin access still works (`200`). Real Admin Audit Logs tab with CSV export. Self-serve downgrade/cancel. |
| **2. HR Core (Org, Employees, Attendance, Leave)** | `80` | **`87`** | `+7` | Quick-Hire drawer with Day-1 provisioning. Regularization times use IST wall-clock. Daily reports moved off `WorkspaceTodo`. Live-attendance math fixed. Leave gender eligibility enforced. Complete unified inbox. |
| **3. HR Payroll** | `78` | **`89`** | `+11` | 4-hub / 3-step wizard. Liquidity gate is honest. Variance bridge compares against the last *completed* run. GL is balanced including employer statutory `5030`. Statutory register PDF is real. Statutory report uses published runs only. All 6 statutory settings persist. |
| **4. HR Talent, Assets, Docs, Meetings, Settings & Exit** | `82` | **`88`** | `+6` | Unified Exit Hub. Real Attrition and Training reports. Social Wall moderation. Meeting attendees persist. Audited delete endpoints. Lifecycle notifications. |
| **5. Employee Self-Service (`/me/*`)** | `80` | **`89`** | `+9` | `/me/team` no longer leaks the company list. Zero duplicate-key errors. ESS-native assets (Acknowledge), warnings, trips, training, goals and holidays. Calendar has zero 403s. Notifications are portal-scoped. POI upload and regime comparator added, with no overflow at 390px. |
| **6. Performance, Speed & Code Hygiene** | `72` | **`81`** | `+9` | The 5 target slow APIs are **−56% to −95% faster warm** than pre-Phase 1, and `−71%` to `−97.7%` faster than the audit numbers. Background polling pauses when the tab is hidden. `WorkspaceShell` went from `2,745L → 1,698L`, with lazy drawers and command palette. |
| **7. IA Consolidation** | `45` | **`72`** | `+27` | Payroll went from 44 pages to 4 hubs (34 → 4 sidebar items). Helpdesk and Workflow Studio are exposed in the sidebar. ESS has a Common Apps topbar. 41 legacy `/hr/payroll/*` redirect rules in `next.config.ts`. |
| **OVERALL WEIGHTED PLATFORM** | **`78`** *(Conditional Pilot)* | **`86`** *(Pilot GO / Conditional GA)* | **`+8`** | **No unfixed P0 or P1 code defects remain.** |

---

## 2. Static Verification, Build & Unit Test Results

### 2.1 Git Hygiene & Scope Check
- `git status --short -- server/prisma/schema.prisma` returned **empty**, and `git diff --stat` on it returned **empty**: no schema edits.
- `git status --short --untracked-files=all | Select-String "(^|/)\.env"` returned **`0` matches**.
- Working tree: `329` entries, cumulative across Phase 0 and Phase 1. Nothing was committed or pushed.

### 2.2 Build & TypeScript Gates (final run after both hotfixes)

| Target | Command | Result |
| :--- | :--- | :---: |
| **`server/` typecheck** | `npx tsc --noEmit` | **PASS** (`0` errors, `SERVER_TSC_EXIT=0`) |
| **`server/` build (`dist/`)** | `npx tsc` + copy `src/lib/password-worker.cjs → dist/lib/` | **PASS** (`BUILD_TSC_EXIT=0`). `prisma generate` was skipped to avoid the Windows `EPERM` DLL lock while :4000 is running; the schema is unchanged. |
| **`CMS/` typecheck** | `npx tsc --noEmit` | **PASS** (`0` errors, `CMS_TSC_EXIT=0`) |

### 2.3 Vitest Regression Suites (`server/`, `npx vitest run --testTimeout=20000`)

| Suite | Tests | Result |
| :--- | :---: | :---: |
| `phase1-payroll.test.ts` | 10 | PASS |
| `phase1-tenant-admin.test.ts` | 13 | PASS |
| `phase1-hr-core.test.ts` | 13 | PASS |
| `phase1-hr-talent-exit.test.ts` | 7 | PASS |
| `phase1-ess-polish.test.ts` | 7 | PASS |
| `phase1-nav-perf.test.ts` | 10 | PASS |
| **Phase 1 subtotal** | **60** | **60 / 60** |
| `phase0-hr-flows` / `phase0-payroll` / `phase0-rbac-tenant` / `phase0-perf-cache` | 17 / 17 / 14 / 9 | **57 / 57** |
| **All suites (existing + Phase 0 + Phase 1)** | **387** | **56 / 56 files · 387 / 387 tests · `VITEST_EXIT=0`** |

### 2.4 QA Gate Catches & Hotfix Loop

| # | Gate Stage | Defect Caught | Root Cause (`file:line`) | Owner → Fix | Re-Verification |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | Full Vitest (static) | **6 failures** in `src/tests/wave6-external-calendar-sync.test.ts`: `500` instead of `403/200/400` on every addon-gated calendar route | `server/src/middleware/entitlements.ts:257-290`. The new `Promise.all` evaluated `db.tenantModule.findFirst(...)` synchronously, so a missing or throwing delegate raised `TypeError` before `.catch()` was attached. Every `requireEntitlement` route then returned 500. The old sequential code was wrapped in try/catch. | `p1-nav-perf` (#105 → #106): each lookup is now wrapped in an async IIFE with a `typeof db.X?.findY === "function"` guard and a `.catch(fallback)`. | `56/56` files, `387/387` tests |
| **2** | Live API (port 4000) | `GET /api/v1/payroll/suite/runs/:id/bridge` returned **HTTP 500 on all 3 runs**, which broke the Step 2 MoM Variance Bridge. Playwright saw the same 500 on `/hr/payroll?step=2`. | `server/src/services/paydesk-payroll.service.ts:1728`: `status: { in: COMPLETED_RUN_STATUSES }` passed `closed`/`disbursed`/`COMPLETED`/... into Prisma enum `PayrollStatus { draft, processing, completed, paid }`. Unit mocks hid it. | `p1-payroll-hub` (#109 → #110): DB filter restricted to `["completed","paid"]`, with the broad match kept only in memory. All other new `status:{in:[]}` filters were audited against the schema, and an enum assertion was added to the unit test. | Bridge `200` ×3. Nov-2026 now compares against **Oct-2026 completed `d1821bb5`** (₹2,74,040), not the empty ₹0 Oct draft `ff76d37a`. `/hr/payroll?step=2` has 0 errors. |

---

## 3. Live Regression Evidence (Before vs After)

### 3.1 Live API Probes (`http://localhost:4000`): `47 / 47` PASS

| Area | Probe (role) | Audit Baseline | Phase 1 Live Result | Verdict |
| :--- | :--- | :--- | :--- | :---: |
| **Liquidity gate (`M-P1-08`)** | `GET /payroll/suite/runs/180f7043/pre-approval-summary` (HR) | `sufficient: true` at ₹0 balance vs ₹198.1k required | **`sufficient:false`**, `availableBalance:0`, `totalRequired:209,350` (net ₹1,98,100 + statutory ₹11,250), `shortfall:209,350`. Oct run: `sufficient:false`, shortfall ₹2,97,440. | **PASS** |
| **MoM bridge (`M-P1-08`)** | `GET /payroll/suite/runs/:id/bridge` ×3 (HR) | Compared against the ₹0 Oct draft | `200` ×3. Nov `previousRun = d1821bb5` (Oct **completed**, ₹2,74,040, 8 employees). | **PASS** (after hotfix #2) |
| **Balanced GL + `5030` (`M-P1-08`)** | `GET /payroll/suite/runs/:id/gl-preview` (HR) | Omitted ₹5,850 employer statutory, so it did not balance | Nov: **Dr ₹2,09,350 = Cr ₹2,09,350**, `5030` present. Oct: **Dr ₹2,97,440 = Cr ₹2,97,440**, `5030` present. Draft: 0 = 0. | **PASS** |
| **Real PDF register (`M-P1-08`)** | `GET /hr/payroll/statutory-registers/FORM_W/export?format=pdf` | Returned `.xlsx` | `200`, `application/pdf`, magic **`%PDF-`**, 3,006 B. Default request without `format=pdf` still returns `.xlsx` (`PK`). | **PASS** |
| **Published-only statutory (`M-P1-20`)** | `GET /hr/payroll/statutory-summary` | 120-row raw sheet summing unpublished slips (₹46.9L) | `200`. Period rows come only from published runs (e.g. `2026-11`, `isPublished:true`, 3 employees, PF ₹11,250). | **PASS** |
| **Settings hydration (`M-P1-02`)** | `GET /hr/payroll/settings` | 5 statutory fields dropped | All 6 fields returned: `epfCeiling 15000`, `epfPercentage 12`, `esiCeiling 21000`, `esiEmployeePct 0.75`, `esiEmployerPct 3.25`, `workingDays 26`. | **PASS** |
| **HR-policy access (`M-P1-03`)** | `GET /api/workspace/system-settings` (HR / employee) | HR got `403` | **HR `200`** · employee `403` | **PASS** |
| **HR over-privilege (`M-P1-05`)** | `data-export`, `tenant/storage/summary`, `billing/invoices`, `custom-domain` (HR) | `200` (over-privileged) | **`403` ×4**. Admin still gets `200` on storage summary and invoices. | **PASS** |
| **Audit logs API (`M-P1-04`)** | `GET /api/workspace/audit-logs?limit=5` (admin) | 0 UI callers | `200` with real logs (e.g. `EMPLOYEE_AWARD_REVOKED`) | **PASS** |
| **Helpdesk DB SLA (`M-P1-01`)** | `GET /helpdesk/sla-policies` (HR, emp), `POST` (emp), `GET /helpdesk/stats`, `GET /tickets?desk=payroll` | SLAs in `localStorage`, stats fake | GET `200`/`200`. Employee POST **`403`**. Stats are real (`14` tickets, `13` open, `1` in progress, `0%` SLA compliance). Desk filter `200`. | **PASS** |
| **Exit Hub (`M-P1-19`)** | `GET /api/v1/hr/lifecycle/exits` | 4 split engines | `200` | **PASS** |
| **Training report (`M-P1-20`)** | `GET /api/hr/training/overview` | Hardcoded `88%` | `completionRate: 0` at `0` enrollments (honest) | **PASS** |
| **Social Wall (`M-P1-21`)** | `GET /hr/engagement/overview`, `GET /hr/engagement/posts` (HR / emp) | `/feed` 404, no HR visibility | Overview includes `socialPosts`. `/posts`: HR `200`, employee **`403`**. | **PASS** |
| **Unified inbox (`M-P1-22`)** | `GET /api/v1/figma-suite/inbox/unified` (HR) | Missing WFH, timesheet, asset, helpdesk | `200`, with sources `timesheet`, `asset_request`, `helpdesk_ticket`, `leave`, `regularization`, `shift_swap`, `profile_change`, `payroll_run`, `workflow`, `alert` | **PASS** |
| **Shell 500s (`M-P1-24`)** | `GET /api/pusher/config`, `GET /api/platform/notifications/popups/active` (HR + emp) | HTTP 500 | **`200` ×4** | **PASS** |
| **ESS team / approvals (`M-P1-13`)** | `GET /api/v1/me/team`, `GET /api/v1/me/approvals` (emp) | 12-employee company leak; leaves missing | `/me/team` → `{"data":[]}` (no leak) · `/me/approvals` `200` | **PASS** |
| **Daily reports / live attendance (`M-P1-11`)** | `GET /me/attendance/daily-reports` (emp), `GET /hr/attendance/live` (HR) | Saved into `WorkspaceTodo` | `200` / `200` | **PASS** |
| **Comp-off gating (`M-P1-14`)** | `GET /me/leave/encashment-compoff/policy-status` | Dead-end `400 COMPOFF_DISABLED` | `200` | **PASS** |
| **Payroll RBAC** | `GET /api/v1/hr/payroll/runs` (emp) | – | `403` | **PASS** |

### 3.2 Legacy Payroll Redirects (`CMS :3000`, HR cookie): `11 / 11` PASS

| Legacy URL | Status | Destination | Final |
| :--- | :---: | :--- | :---: |
| `/hr/payroll/setup` | `307` | `/hr/payroll/settings?tab=statutory` | `200` |
| `/hr/payroll/command-hub` | `307` | `/hr/payroll` | `200` |
| `/hr/payroll/employee-salaries` | `307` | `/hr/payroll/people?tab=salaries` | `200` |
| `/hr/payroll/filings` | `307` | `/hr/payroll/compliance?tab=filings` | `200` |
| `/hr/payroll/tax` | `307` | `/hr/payroll/compliance?tab=tax-yearend` | `200` |
| `/hr/payroll/runs` | `307` | `/hr/payroll?tab=history` | `200` |
| `/hr/payroll/reimbursements-loans` | `307` | `/hr/payroll/people?tab=claims-loans-ewa` | `200` |
| `/hr/payroll/statutory-registers` | `307` | `/hr/payroll/compliance?tab=registers` | `200` |
| `/hr/payroll/structures` | `307` | `/hr/payroll/settings?tab=structures` | `200` |
| `/hr/payroll/guardrails` | `307` | `/hr/payroll/settings?tab=guardrails` | `200` |
| `/hr/payroll/runs/[id]` *(must not redirect)* | `200` | – | `200` |

### 3.3 Single-Tab Playwright Chromium Regression Matrix: `49 / 49` PASS

Setup: headless Chromium, one browser and one tab per role, reused sequentially. Origin is `http://default-tenant.localhost:3000`. Auth uses real `POST /api/auth/login` tokens with the PQC proof injected. Each route captures console errors, page errors, 5xx responses and API 403s, and also asserts that the final URL equals the target.

| Role | Routes | Feature Assertions (all `true`) | Console / PageErr / 5xx / 403 |
| :--- | :--- | :--- | :---: |
| **HR** | `/hr/payroll` + `?step=2`, `?step=3`, `?tab=history\|approvals\|disbursements\|off-cycle\|fnf\|simulator` (9) | Sidebar has exactly the 4 Payroll hubs (`/hr/payroll`, `/people`, `/compliance`, `/settings`) plus `HR Helpdesk` (`/hr/helpdesk`) and `Workflow Studio` (`/workflows`). Wizard shows Verify / Review / Approve. Step 2 shows the variance view. Step 3 shows the liquidity/treasury gate. | 0 / 0 / 0 / 0 |
| **HR** | `/hr/payroll/people` + 4 tabs, `/hr/payroll/compliance` + 3 tabs, `/hr/payroll/settings` + 5 tabs (15) | `claims-loans-ewa` shows no fake `94–99% OCR` badge | 0 / 0 / 0 / 0 |
| **HR** | `/hr/payroll/setup`, `/hr/payroll/employee-salaries` (browser follow) | Land on `/hr/payroll/settings?tab=statutory` and `/hr/payroll/people?tab=salaries` | 0 / 0 / 0 / 0 |
| **HR** | `/hr/reports/statutory`, `/hr/settings/hr-policies`, `/hr/employees`, `/hr/helpdesk`, `/hr/reports/attrition`, `/hr/reports/training`, `/hr/engagement`, `/hr/lifecycle/exits`, `/workflow-approvals` (9) | Statutory page shows PF/ESI/TDS. HR policies has no 403 or forbidden copy. **Quick Hire** button opens a drawer with Work Email / Date of Joining / Department / CTC. Helpdesk page and SLA panel render. Attrition and Training reports render. Social Wall / Moderation tab present. | 0 / 0 / 0 / 0 |
| **Workspace Admin** | `/tenant/audit-logs` | `Admin Audit Logs` tab and `Export CSV` present | 0 / 0 / 0 / 0 |
| **Employee** | `/me/payroll/tax` | POI `<input type="file">` present. Old vs New Regime comparator present. | 0 / 0 / 0 / 0 |
| **Employee (390×844 mobile)** | `/me/payroll/tax` | `scrollWidth ≤ 390` (no overflow; was `582/390`) | 0 / 0 / 0 / 0 |
| **Employee** | `/me/payroll`, `/me/payroll/reimbursements-loans`, `/me/helpdesk`, `/me/team`, `/me/leave/policies`, `/me/assets`, `/me/calendar`, `/me/notifications`, `/me/dashboard`, `/me/leave`, `/me/training` (11) | Helpdesk has no `Add SLA Policy` and no `Siddharth Verma`. Team shows the "no direct reports" empty state. Leave policies has **0 React duplicate-key errors**. Assets has no `/hr/assets` or `/asset-dashboard` links. Calendar has **0 API 403s**. Notifications has no `Review & approve`. Dashboard topbar `[data-testid=topbar-common-apps]` is present. | 0 / 0 / 0 / 0 |

Page loads were `3.9–7.7s` per route on Turbopack dev with warm compile, `~4.5s` median. Pass 1 ran `4.0–9.6s` with first-time compilation.

### 3.4 Slow API Speedups (`M-P1-25`): Live Latency, Before vs After

Method: 4 sequential calls per endpoint (1 cold + 3 warm). The "Pre-Phase 1" column was measured today on the same machine and data, against the old `server/dist` before the restart.

| Endpoint (role) | Audit Baseline | Pre-Phase 1 (cold / warm median) | **Post-Phase 1 (cold / warm median)** | Warm Δ vs Pre | Δ vs Audit |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `GET /api/internal-reminders` (HR) | `9,379ms` | `504 / 503ms` | **`340 / 219ms`** | **−56%** | **−97.7%** |
| `GET /api/mail/tenant-settings` (admin) | `5,115ms` | `2,683 / 2,036ms` | **`1,477 / 109ms`** | **−94.6%** | **−97.9%** |
| `GET /api/hr/succession-skills/overview` (HR) | `4,075ms` | `669 / 663ms` | **`375 / 260ms`** | **−61%** | **−93.6%** |
| `GET /api/hr/benefits/overview` (HR) | `2,269ms` | `702 / 734ms` | **`424 / 259ms`** | **−65%** | **−88.6%** |
| `GET /api/me/engagement/hub` (employee) | `1,479ms` | `876 / 862ms` | **`641 / 256ms`** | **−70%** | **−82.7%** |
| `GET /api/calendar/events` (employee, single sample) | `2,898ms` | – | **`1,156ms`** | – | **−60%** |
| `GET /api/chat/conversations` (HR, single sample) | `2,355ms` | – | **`582ms`** | – | **−75%** |
| `GET /api/v1/tenant/storage/summary` (admin, single sample) | `5,562ms` | – | `2,650ms` | – | −52% *(not in Phase 1 scope; see §5)* |

> [!NOTE]
> Warm medians benefit from the new 15s/30s per-tenant read caches, which are invalidated on mutation. Cold first-call numbers are the conservative figure: every target endpoint is still `−27%` to `−45%` faster cold than before Phase 1. `HR` gets `403` on `/api/mail/tenant-settings` (correct RBAC), so that endpoint was measured as the workspace admin.

**Turbopack RAM:** the CMS dev server (PID `56512`) measured `1,946 MB` working set after pass 1 and `2,094 MB` working set / `1,445 MB` private after pass 2. Both passes together compiled about 50 routes and 21 lazy hub tabs. The API process uses `390 MB`. This is the same order as Phase 0's `1.65 GB`, against the `25.96 GB` audit baseline. There is no runaway growth.

---

## 4. Master 28-P1 Remediation Ledger (`M-P1-01` .. `M-P1-28`)

| ID | Status | Owner(s) | Key Files | Remediation & Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **`M-P1-01`** | **`FIXED & VERIFIED`** | `p1-hr-talent-exit`, `p1-nav-perf` | [helpdesk.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/helpdesk.routes.ts), [hr/helpdesk/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/hr/helpdesk/page.tsx), [me/helpdesk/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/me/helpdesk/page.tsx), [hr-sidebar.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/nav/hr-sidebar.ts) | DB-backed SLA CRUD stored in `Setting` `helpdesk_sla` (employee `POST` → `403`). Desk filters. Real stats. New HR Service Desk page. `HR Helpdesk` in the sidebar. `localStorage`, admin controls and fake metrics removed from ESS. Verified live by API and Playwright. |
| **`M-P1-02`** | **`FIXED & VERIFIED`** | `p1-payroll-hub`, `p1-nav-perf` | [hr-payroll.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/hr-payroll.routes.ts), [settings/_tabs/statutory-registry-tab.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/hr/payroll/settings/_tabs/statutory-registry-tab.tsx), [next.config.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/next.config.ts) | All 6 statutory fields are hydrated, and partial saves merge with the existing DB config instead of dropping fields. `/hr/payroll/setup` → `307` → `settings?tab=statutory`. The live GET returns all 6 fields. The write path is unit-proven. |
| **`M-P1-03`** | **`FIXED & VERIFIED`** | `p1-tenant-admin` | [workspace.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/workspace.routes.ts), [tenant-system-settings-console.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/settings/tenant-system-settings-console.tsx) | `HR_POLICY_SETTING_SECTIONS` scoped read/write for `hr_admin`; core tenant, security, SMTP and billing sections stay `403`. Live: HR `200`, employee `403`, `/hr/settings/hr-policies` renders with no 403. |
| **`M-P1-04`** | **`FIXED & VERIFIED`** | `p1-tenant-admin` | [tenant/audit-logs/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/tenant/audit-logs/page.tsx) | Default `Admin Audit Logs` tab (`/api/workspace/audit-logs?limit=500`) with filters, JSON inspector, and CSV export that neutralizes formula injection. Live Playwright confirmed the tab and export. |
| **`M-P1-05`** | **`FIXED & VERIFIED`** | `p1-tenant-admin` | [workspace.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/workspace.routes.ts), [tenant-storage.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/tenant-storage.routes.ts), [tenant-domain.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/tenant-domain.routes.ts), [billing.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/billing.routes.ts) | Data-export, storage, invoices, custom-domain and change-plan are restricted to Workspace, Tenant and Super Admin. Live: HR `403` ×4, admin `200`. |
| **`M-P1-06`** | **`FIXED (STATIC)`** | `p1-tenant-admin` | [workspace.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/workspace.routes.ts), [tenant/users/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/tenant/users/page.tsx) | `Create / Link Employee Profile` toggle. `PUT /users/:id` syncs name, email and phone to `Employee` inside `$transaction`. Unit-proven; a live user create was avoided (zero dirty data). |
| **`M-P1-07`** | **`FIXED & VERIFIED`** | `p1-hr-core` | [quick-hire-drawer.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/hr/quick-hire-drawer.tsx), [hr/employees/new/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/hr/employees/new/page.tsx), [employee.service.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/employee.service.ts) | 6-field Quick-Hire drawer (live: opens with all fields). Toggle reordered. Uploads optional. Batched post-commit `provisionDay1Defaults` seeds shift, pro-rated leave and checklist (unit-proven). |
| **`M-P1-08`** | **`FIXED & VERIFIED`** | `p1-payroll-hub`, `p1-hr-core` | [paydesk-payroll.service.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/paydesk-payroll.service.ts), [hr-payroll.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/hr-payroll.routes.ts), [figma-suite.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/figma-suite.routes.ts), [employee-salaries/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/hr/payroll/employee-salaries/page.tsx) | **Live:** (1) honest liquidity gate, Sankey 125% fabrication removed; (3) bridge uses the last completed run (after hotfix #2); (4) GL balanced with `5030`; (6) no fake OCR; (8) command-hub retired into the wizard; (9) real `%PDF-`. **Unit:** (2) `exclude-offcycle` / `request-changes` persist to Payslip/PayrollRun/Comment; (5) YTD TDS redistribution; (7) Structure Template picker plus `structureId` persistence. |
| **`M-P1-09`** | **`FIXED & VERIFIED`** | `p1-payroll-hub` | [me/payroll/tax/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/me/payroll/tax/page.tsx), [me-payroll.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/me-payroll.routes.ts) | Per-section POI file input, Old-vs-New comparator, no overflow at 390px (live). `/me/payroll` field paths fixed. ESS claim receipt upload and `receiptUrl` persisted. |
| **`M-P1-10`** | **`FIXED (STATIC)`** | `p1-hr-core` | [me-attendance.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/me-attendance.routes.ts), [hr-attendance.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/hr-attendance.routes.ts) | Regularization times are submitted and formatted in `Asia/Kolkata` wall-clock time (no UTC `Z` / `getUTCHours()`). Unit-proven; a live regularization submit was avoided. |
| **`M-P1-11`** | **`FIXED & VERIFIED`** | `p1-hr-core` | [me-attendance.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/me-attendance.routes.ts), [hr-attendance.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/hr-attendance.routes.ts) | Daily reports are stored as Settings (no `/me/todo` pollution). HR merge counts `late` and `half_day`. Live distinct-employee math fixed. `On Leave` label. Live endpoints `200`; math is unit-proven. |
| **`M-P1-12`** | **`FIXED (STATIC)`** | `p1-hr-talent-exit` | [hr-meetings.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/hr-meetings.routes.ts) | `MeetingAttendee` rows persisted for all meeting modes. Vitest regression; a live meeting create was avoided. |
| **`M-P1-13`** | **`FIXED & VERIFIED`** | `p1-ess-polish`, `p1-hr-core` | [me/team/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/me/team/page.tsx), [employee-self-service.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/employee-self-service.routes.ts), [leave.service.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/leave.service.ts) | No company fallback (live `data:[]` and empty state). `/me/approvals` merges leave requests. Year selector covers current and next year. Inactive types filtered. Gender eligibility enforced (unit). |
| **`M-P1-14`** | **`FIXED & VERIFIED`** | `p1-ess-polish` | [me/leave/policies/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/me/leave/policies/page.tsx), [organization.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/organization.routes.ts) | Composite keys (live: 0 duplicate-key errors). `maxCarryForwardDays` mapped. Comp-off/encashment policy-status gating (`200`). Server-side holiday filtering with branch names. |
| **`M-P1-15`** | **`FIXED & VERIFIED`** | `p1-ess-polish` | [me/assets/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/me/assets/page.tsx), [me-lifecycle.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/me-lifecycle.routes.ts) | Every leaky HR re-export is replaced by an ESS-native page: assets (Acknowledge), warnings (Acknowledge/Appeal), complaints, trips, reviews, training, job postings and announcements (`/view`). Live: 0 `/hr/assets` or `/asset-dashboard` links. |
| **`M-P1-16`** | **`FIXED & VERIFIED`** | `p1-ess-polish` | [me/training/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/me/training/page.tsx), [my-profile-view.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/profile/my-profile-view.tsx) | 10 serializer fixes: training title/hours, goals, appraisal scores, interview rounds, award `%PDF-`, real depreciation, NPS from active salary, shifts, policies, profile banner. Live: `/me/training` has 0 errors. The remaining fixes are unit-proven and typecheck clean. |
| **`M-P1-17`** | **`FIXED & VERIFIED`** | `p1-ess-polish`, `p1-nav-perf` | [unified-calendar-app.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/calendar/unified-calendar-app.tsx), [WorkspaceShell.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/layout/WorkspaceShell.tsx) | Calendar uses `mode="me"` and skips google-sync status for employees (live: 0 403s). Common Apps topbar (Calendar, To-Do, Chat, Mail → `/me/*`) is live. Addon-lock CTAs no longer point employees to `/tenant/addon`. |
| **`M-P1-18`** | **`FIXED & VERIFIED`** | `p1-hr-talent-exit` | [WorkspaceNotificationCenter.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/notifications/WorkspaceNotificationCenter.tsx), [lifecycle.service.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/lifecycle.service.ts) | `portalScope="me"` CTA and URL mapping (live: no `Review & approve`). HR payroll preference switches hidden. Fail-safe notifications on asset, warning, exit and helpdesk actions (unit). |
| **`M-P1-19`** | **`FIXED & VERIFIED`** | `p1-hr-talent-exit` | [hr-lifecycle.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/hr-lifecycle.routes.ts), [hr/lifecycle/exits/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/hr/lifecycle/exits/page.tsx) | 3 views unified on `EmployeeExit`, with live clearance summary, unreturned assets and current salary. F&F handoff. Live: API `200`, page has 0 errors. |
| **`M-P1-20`** | **`FIXED & VERIFIED`** | `p1-hr-talent-exit`, `p1-payroll-hub` | [hr/reports/attrition/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/hr/reports/attrition/page.tsx), [hr/reports/training/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/hr/reports/training/page.tsx), [hr/reports/statutory/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/hr/reports/statutory/page.tsx), [training.service.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/training.service.ts) | Real Attrition, Training/LMS and published-only Statutory reports. The hardcoded `88%` is gone. All 3 pages are live with 0 errors. |
| **`M-P1-21`** | **`FIXED & VERIFIED`** | `p1-hr-talent-exit`, `p1-hr-core` | [engagement-suite.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/engagement-suite.routes.ts), [hr/engagement/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/hr/engagement/page.tsx), [hr-recruitment.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/hr-recruitment.routes.ts) | Social Wall moderation tab with HR-guarded `/posts`, pin and audited delete (live: HR `200`, employee `403`). Onboarding parent status auto-advances (unit). |
| **`M-P1-22`** | **`FIXED & VERIFIED`** | `p1-hr-core`, `p1-nav-perf` | [figma-suite.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/figma-suite.routes.ts), [workflow-approvals/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/workflow-approvals/page.tsx) | Unified inbox carries WFH, timesheet, asset, encashment, comp-off and helpdesk items (live source list). `/workflow-approvals` is wired to the unified inbox. `Workflow Studio` is in the HR sidebar. |
| **`M-P1-23`** | **`FIXED (STATIC)`** | `p1-tenant-admin` | [billing.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/billing.routes.ts), [tenant/billing/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/tenant/billing/page.tsx), [tenant/files/storage/page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/tenant/files/storage/page.tsx) | Self-serve downgrade/cancel, invoice PDF, UTR offline payment, annual rate display. No fake connector credentials. Storage reconcile runs only on click. Unit-proven; live billing mutations were avoided. |
| **`M-P1-24`** | **`FIXED & VERIFIED`** | `p1-hr-core` | [pusher.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/pusher.routes.ts), [global-notifications.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/global-notifications.routes.ts) | Graceful `200` responses. Live: `200` ×4 for HR and employee, and 0 5xx across all 49 Playwright routes. |
| **`M-P1-25`** | **`FIXED & VERIFIED`** | `p1-nav-perf` | [entitlements.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/middleware/entitlements.ts), [mail-settings.store.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/email/mail-settings.store.ts), [calendar.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/calendar.routes.ts), [chat.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/chat.routes.ts) | Parallel entitlement lookups (after hotfix #1), lean selects, bounded `take`, short tenant caches, batched chat/calendar waves. Live: −56% to −95% warm (§3.4). |
| **`M-P1-26`** | **`FIXED (STATIC)`** | `p1-nav-perf` | [AppProviders.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/providers/AppProviders.tsx) | Global `refetchIntervalInBackground: false` and lazy call widgets. The Phase 0 timer removals still hold. No dedicated live duplicate-mount count was taken. |
| **`M-P1-27`** | **`FIXED (STATIC)`** | `p1-nav-perf`, `p1-payroll-hub` | [WorkspaceShell.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/layout/WorkspaceShell.tsx), [WorkspaceCommandDialog.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/layout/WorkspaceCommandDialog.tsx) | `⌘K` palette, Copilot, notification drawer and overlays are lazy-loaded (`2,745L → 1,698L`). The 4 hubs lazy-load tab panels. A production `.next` chunk measurement is still pending a CI build. |
| **`M-P1-28`** | **`FIXED (STATIC)`** | `p1-hr-core`, `p1-hr-talent-exit`, `p1-nav-perf` | [hr-documents.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/hr-documents.routes.ts), [shifts.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/shifts.routes.ts), [internal-reminders.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/modules/internal-reminders/internal-reminders.routes.ts) | `employeeId` exposed on HR documents. RBAC-guarded, tenant-scoped, audited deletes for swaps, doc requests, referrals, timesheets, PIPs, exits, appeals, asset requests and reminders. Unit-proven. **Tenant seed-DB scrub** (`super_admin` on 3 users, `@hrms.local` test users, Department Head permissions) still needs an approved data patch, as in Phase 0. |

---

## 5. Residual Observations & Recommended Next Steps

> [!WARNING]
> These are **not Phase 1 regressions**. They are pre-existing behaviours or out-of-scope items found during live QA.

1. **Cross-origin workspace handoff (P2, pre-existing).** Opening `http://localhost:3000/<path>` bounces through `default-tenant.localhost:3000/auth?token=<JWT>&redirect=<path>`. This intermittently lands on `/hr/dashboard` or `/tenant/dashboard` instead of the redirect target (5/49 routes in pass 1). The JWT in the query string can also leak through logs and `Referer`. Recommendation: use a one-time short-lived handoff code instead of the raw JWT, and always honour `redirect`.
2. **`GET /api/v1/tenant/storage/summary` is still 2.65s** for the admin (was 5.56s), and `GET /api/v1/hr/payroll/runs` takes 1.37s. Both are good candidates for Phase 2 latency work.
3. **Live write-path E2E pending in staging** for `M-P1-06`, `M-P1-07` (submit), `M-P1-10`, `M-P1-12` and `M-P1-23`. These are unit-proven, but live writes were intentionally avoided under the zero-dirty-data rule. Run them on a disposable staging tenant.
4. **Approved data patches carried over from Phase 0:** `M-P0-36`/`M-P0-37` SQL updates, plus the `M-P1-28` seed scrub (super_admin users, `@hrms.local` accounts, the `tenentadmin@` typo, Department Head permissions).
5. **Production build telemetry:** run `CMS npm run build` in CI to quantify the bundle savings from `M-P1-27` and the lazy hubs, and to close the Phase 0 `M-P0-39`/`M-P0-40` condition.
6. **Data signal, not a defect:** the live helpdesk shows `14` tickets, all past SLA (`0%` compliance). With the SLA engine now real, HR should triage the backlog before pilot.
7. **Cosmetic:** `GET /api/v1/hr/payroll/settings` returns `updatedAt: new Date()` on every read, so the UI shows a misleading "last saved" time. Persist and return the real timestamp.

**Recommended path to GA:** close items 1, 3, 4 and 5, then run Phase 2 (P2 backlog plus the remaining IA consolidation outside Payroll). The platform is cleared for a **controlled pilot** now.

---

## 6. Evidence Artifacts (QA Scratch)

All raw outputs are in `C:\Users\TSV Global Solutions\.gemini\antigravity\brain\948710d0-e9cf-45d8-8f68-90357068a34d\scratch\`:
- `live-api.mjs` / `live-api2.txt` / `live-api-results.json`: 47 API probes and 11 redirect probes.
- `live-ui.mjs` / `live-ui2.txt` / `live-ui-results.json`: 49-route Playwright matrix (pass 2). `live-ui.txt` is pass 1.
- `perf-probe.mjs` / `perf-before.txt` / `perf-after.txt`: latency before and after.
- `vitest-full.txt` (pre-hotfix, 6 fails) · `vitest-full2.txt` / `vitest-full3.txt` (387/387).
- `shots/`: `hub1-wizard`, `hub1-step3`, `hub2-people`, `hub3-compliance`, `hub4-settings`, `hr-helpdesk`, `hr-quick-hire`, `tenant-audit-logs`, `me-payroll-tax` screenshots.
