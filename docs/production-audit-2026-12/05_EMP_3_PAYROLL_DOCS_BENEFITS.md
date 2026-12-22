# EMP-3 Employee Portal E2E Audit: Payroll, Payslips, Tax, Loans, Benefits & HR Documents

**Audit Date:** 2026-12-22  
**Auditor:** `emp-3` (Employee Portal E2E Auditor — Payroll, Benefits, HR Documents & Files)  
**Environment:** Live CMS `http://default-tenant.localhost:3000` | Live API `http://localhost:4000` (Tenant `tenant-default-001` — TSV GLOBAL SOLUTIONS PVT LTD)  
**Test Persona:** `employee@masterhrms.com` (`user-emp-001`, roles `["employee"]`, User Profile `"Alex Rivera"` mapped to Employee `emp-bday-avatar-001` / `TSV007` `"Sarah Connor"`)  
**Cross-Role Coordination:** Live HR ↔ Employee loop verified with `@hr-payroll` (board `#19`, `#24`, `#26`, `#39`, `#41`) and read-only HR API checks (`hr@masterhrms.com`)  
**Production Verdict:** **NO-GO (8 P0 Release Blockers, 9 P1 High Defects, 7 P2 Medium UX/Data Issues)**

---

## Executive Summary

End-to-end live Playwright Chromium + port-4000 API/binary/RBAC auditing across all **17 routes** in the EMP-3 scope (**14 canonical/assigned Employee routes** + **3 broken alias paths** `/me/payroll/reimbursements`, `/me/payroll/loans`, `/me/documents/letters`) uncovered **critical financial, security/privacy, and HR ↔ Employee synchronization failures** that block production go-live:

1. **P0 Financial Risk — EWA Fabricates ₹45,000 Salary & Never Auto-Recovers in Payroll:** Despite Sarah Connor having **no salary structure** (`salary: null`), `/me/payroll/ewa` (`GET /api/me/ewa/my-ewa`) invents a fake `₹45,000` salary and 22 worked days (`wave3-talent-ewa-ai.routes.ts:484,487`), marking her eligible for `₹15,000` instant drawdown and already holding a disbursed ₹1,500 drawdown (`EWA-202612-C59F`, `recoveredAt: null`). Confirmed with `@hr-payroll` (`#26`): the primary Paydesk payroll engine (`hr-payroll.routes.ts:807`) never queries `ewaDrawdownRequest`, so disbursed EWA is never deducted from payroll.
2. **P0 Privacy & RBAC Breaches Across Documents, Files & Draft Payslips:**
   - Plain `employee` role gets **HTTP 200** from `GET /api/hr/documents` and `GET /api/hr/documents/:id` (`hr-documents.routes.ts:15` `allowReads: true`), leaking other employees' document metadata and file paths (including `DOC-8596` `passport_identity` → `/uploads/documents/employee/1792217673337-d7026855.pdf`; raw binary download is blocked with 403 by `uploads-security.middleware.ts`, but full JSON PII metadata is exposed).
   - `GET /api/v1/files?parentId=root&view=my` leaks **24 HR/admin folders** (`ownerId: user-hr-001`, `user-hr-admin-001`) into every employee's `"My Files"` (`files.service.ts:73-79` OR-clause `{ isFolder: true, parentId: options.parentId || null }`).
   - Unpublished draft payslips (`isPublished: false`) are **leaked in bulk (16 duplicate Oct 2026 rows)** via `GET /api/v1/me/payslips`, and **downloadable as 23 KB PDFs (HTTP 200)** via `GET /api/v1/me/payroll/payslips/:id/download/pdf` (`me-payroll.routes.ts:127` omits `publishedOnly: true`) and `GET /api/payroll/suite/payslips/:id/detail` (HTTP 200).
3. **P0 Broken HR ↔ Employee Loops (Letters, Loans, Tax, Mandatory Docs & Ask Payroll):**
   - **Letter Requests Black-Hole:** Employee letter requests submitted via `/me/documents/requests` (`POST /api/me/documents/requests` → `DocumentRequest`) have **zero HR endpoints or UI** (`GET /api/hr/documents/requests` → **404**, `documentService.resolveRequest()` has **0 callers**), while HR-generated letters (`GeneratedLetter`) have **zero Employee UI** (`/me/documents/letters` → **404**).
   - **Loan EMI Dead-End & Broken Loan Deletion:** Employee-requested loans hardcode past `deductionStartMonth: "2026-10"` (`reimbursements-loans/page.tsx:48`), create **0 EMI installments**, HR approval (`PATCH /api/v1/hr/payroll/loans/:id`) never generates installments, and HR `DELETE /api/v1/hr/payroll/loans/:id` crashes with **HTTP 400** (`tx.loanRepaymentSchedule` is `undefined`).
   - **Corrupted Statutory Tax Forms & Broken HR Tax Totals:** Saving `taxRegime: "old"` (`₹50,000` 80C) still renders **`Declared Tax Regime: NEW (2026-2027)`** inside downloaded `FORM_12BB` & `FORM_16` PDFs (`me-payroll.routes.ts:608` reads `taxDecl.regime` instead of `taxDecl.taxRegime`), HR's `GET /api/v1/hr/payroll/tax/declarations` always returns `totalDeclared: 0` (`hr-payroll.routes.ts:4390`), and `/me/payroll/tax` has **zero investment proof upload UI** despite backend `POST /api/v1/me/tax-declaration/proofs`.
   - **Hidden Mandatory Document Compliance:** Sarah Connor has **5 missing required documents (`0%` compliance)** on `GET /api/me/documents/compliance` (PAN, Aadhaar, Bank Proof, Contract, Education — directly causing her Oct 2026 payroll BLOCKERs reported by `@hr-payroll` in `#19`), yet **no Employee UI surfaces this checklist or lets her upload them**.

> **Infrastructure Note (Observed Live During Audit):** During concurrent swarm crawling, the Next.js dev server on port 3000 (`PID 5692`) grew to 25.96 GB RAM and OOM-exited (`#33–#36`), then restarted with an 8 GB cap (`#40`). Live Chromium desktop (`1440×900`) + mobile (`390×844`) captures were completed on `/me/payroll`, `/me/payroll/payslips`, `/me/payroll/salary`, `/me/payroll/tax`, `/me/payroll/reimbursements`, `/me/payroll/loans`, `/me/payroll/reimbursements-loans`, `/me/payroll/ewa`, `/me/benefits`, and `/me/documents/letters` (HTTP 404); the remaining cold routes (`/me/payroll/revisions`, `/me/payroll/statutory-forms`, `/me/documents`, `/me/documents/requests`, `/me/documents/contracts`, `/me/documents/acknowledgements`, `/me/files`) were verified end-to-end via live port-4000 API execution, binary PDF decompression, RBAC checks, and full TSX source verification while honoring the coordinator's single-tab throttling directive (`#40`).

---

## 1. Route-by-Route Pass/Fail Matrix (17 Routes)

| # | Route | Assigned vs Actual | Verification Mode | HTTP / Hydration | Desktop `1440px` | Mobile `390px` | Console / API Errors | Verdict | Key Findings |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `/me/payroll` | Assigned (Orphaned from Sidebar!) | Live Chromium + API | `200` / Hydrated (`6.5s` SPA) | Pass (`1440/1440`) | Pass (`390/390`) | `0` console, `0` 4xx/5xx (`POST /me/tickets` `201`) | **PARTIAL (P1)** | Orphaned from `employee-sidebar.ts`; reads `taxData?.regime` (always shows `"New Regime (Default)"`) & `statutoryData?.forms` (undefined); `Ask Payroll` ticket (`TCK-731323`) unreachable from HR sidebar; broken dark brand logo `<img>`. |
| 2 | `/me/payroll/payslips` | Assigned & Sidebar | Live Chromium + API | `200` / Hydrated | Pass (`1440/1440`) | Pass (`390/390`) | `0` console, `0` 4xx/5xx | **PARTIAL (P0)** | Renders clean empty state (`Payslips (0)`) & Statutory tab works, **but** backend split-brain leaks 16 unpublished draft payslips via `/api/v1/me/payslips` & allows **HTTP 200 PDF download** of unpublished payslips via `/api/v1/me/payroll/payslips/:id/download/pdf`. |
| 3 | `/me/payroll/salary` | Assigned & Sidebar | Live Chromium + API | `200` / Hydrated | Pass (`1440/1440`) | Pass (`390/390`) | `0` console, `0` 4xx/5xx | **PARTIAL (P2)** | `currentSalary: null`; clicking `Reveal Salary` toggles button to `Hide Figures` while KPIs remain masked `₹ ••••••` (`salary/page.tsx:60-66`). |
| 4 | `/me/payroll/tax` | Assigned & Sidebar | Live Chromium + API | `200` / Hydrated | Pass (`1440/1440`) | **FAIL** (`582/390` main overflow!) | `0` console, `0` 4xx/5xx (`POST /tax/declare` `200`) | **FAIL (P1)** | Zero investment proof upload UI (`input[type="file"]` count = `0`) despite backend proof API; mobile header overflows `390px` by `192px`; saved Old Regime corrupted in Form 16/12BB PDF & zeroed out in HR API. |
| 5 | `/me/payroll/reimbursements` | Assigned Alias | Live Chromium + HTTP | **`404`** | N/A (Lost Page) | N/A | `1` console error (`404 Not Found`) | **FAIL (P2)** | No route or `next.config.ts` redirect to `/me/payroll/reimbursements-loans?tab=reimbursements`; renders `"Uh-oh! This page is lost"`. |
| 6 | `/me/payroll/loans` | Assigned Alias | Live Chromium + HTTP | **`404`** | N/A (Lost Page) | N/A | `1` console error (`404 Not Found`) | **FAIL (P2)** | No route or `next.config.ts` redirect to `/me/payroll/reimbursements-loans?tab=loans`; renders `"Uh-oh! This page is lost"`. |
| 7 | `/me/payroll/reimbursements-loans` | Actual Canonical & Sidebar | Live Chromium + API | `200` / Hydrated | Pass (`1440/1440`) | Pass (`390/390`) | `0` console, `0` 4xx/5xx (`42` API calls on mount) | **FAIL (P0/P1)** | Loan modal hardcodes past `deductionStartMonth: "2026-10"` with no input; `Pending` (undisbursed) loan inflates `Outstanding Balance: ₹2,000`; `EMI Schedule` has `0` rows even after HR approval; Claim modal has zero receipt upload input; HR `DELETE /loans/:id` crashes `400`. |
| 8 | `/me/payroll/revisions` | Assigned & Sidebar | Live API + Source | API `200` (`[]`) | Addon unlocked | — | `0` API errors | **PARTIAL (P2)** | Returns empty `revisions/arrears/letters` cleanly; addon-lock fallback links employee to `/tenant/addon` (`revisions/page.tsx:117` — unauthorized tenant admin route!). |
| 9 | `/me/payroll/statutory-forms` | Sidebar Canonical | Live API + PDF Decompression + Source | API `200` + 4 PDFs `200` | — | — | `0` API errors | **FAIL (P0/P1)** | All 4 PDFs (`FORM_16`, `FORM_12BB`, `PF_FORM_11`, `PF_FORM_31`) generate `2KB` `%PDF-1.3`, **but** print **`Declared Tax Regime: NEW`** even when employee declared **`OLD`** (`me-payroll.routes.ts:608`), show `INR 0` gross with `Not Provided` PAN/UAN and no link to update KYC. |
| 10 | `/me/payroll/ewa` | Assigned & Sidebar | Live Chromium + API | API `200` (`400` on `<500` val) | Pass | Pass (`390/390`) | `0` unexpected errors | **FAIL (P0)** | **Fabricates ₹45,000 salary & 22 worked days** for `salary: null` employee (`maxEligibleInr: 15000`, `eligible: true`); already disbursed ₹1,500 (`EWA-202612-C59F`, `recoveredAt: null`) which Paydesk payroll **never recovers**; addon-lock links to `/tenant/addon`. |
| 11 | `/me/benefits` | Assigned & Sidebar | Live Chromium + API | `200` / Hydrated | Pass (`1440/1440`) | Pass (`390/390`) | `0` console, `0` 4xx/5xx | **PARTIAL (P1)** | Plans (`ASA`, ₹5L cover) & `Enroll` modal work cleanly, **but** Corporate NPS Tax Shield shows `INR 0/yr` because backend reads `emp.salary` (`null`) instead of `EmployeeSalaryAssignment`; addon-lock links to `/tenant/addon`. |
| 12 | `/me/documents` | Assigned & Sidebar | Live API + Source | API `200` (`3` docs) | — | — | `0` API errors (leaks `200` on HR endpoints!) | **FAIL (P0)** | Directly re-exports `hr/documents/page.tsx`: raw Prisma `/me/documents` response mismatches HR UI schema (`status: "verified"` -> `Published: 0`, `0 Folders`, empty `All Categories` filter); empty state leaks **`Upload Document` button** (`page.tsx:699`); `Review` drawer leaks HR `Compare` (hardcoded fake diff), `Redline`, `Approve`, `RBAC & Share` (`/hr/documents` link); `GET /me/documents` leaks `[Private]` `employeeId: null` docs; `GET /api/hr/documents` leaks other employees' `passport_identity` to plain `employee`! |
| 13 | `/me/documents/letters` | Assigned Alias | Live HTTP | **`404`** | N/A | N/A | `404 Not Found` | **FAIL (P0)** | Missing Employee Letters page! HR-generated letters (`GeneratedLetter` from `/hr/documents/letters`) have **no way** to be viewed or downloaded by employees in `/me/*`. |
| 14 | `/me/documents/requests` | Actual Canonical & Sidebar | Live API + Source | API `200` / `POST 201` | — | — | `0` API errors (`DELETE` -> `404`) | **FAIL (P0)** | **Complete HR black-hole:** Employee requests (`DocumentRequest`) are invisible to HR (`GET /api/hr/documents/requests` → `404`, `resolveRequest` has 0 callers, absent from `/hr/approvals`); UI has no Download/View button for `ISSUED` letters and no Cancel/Delete action. |
| 15 | `/me/documents/contracts` | Assigned & Sidebar | Live API + Source | API `200` (`[]`) | — | — | `0` API errors | **FAIL (P1)** | Directly re-exports `hr/documents/contracts/page.tsx`: renders HR admin copy (`"Manage employee contracts"`), empty `All Types` & `All Employees` dropdowns (`contracts/page.tsx:592-615`), and `"Assigned to"` column to employees. |
| 16 | `/me/documents/acknowledgements` | Assigned & Sidebar | Live API + Source | API `200` (`[]`) | — | — | `0` API errors | **FAIL (P1)** | Directly re-exports `hr/documents/acknowledgements/page.tsx`: renders HR admin copy (`"Track employee acknowledgments"`), empty `All Users` dropdown (`acknowledgements/page.tsx:533-536`), and `"Employee"` column to employees. |
| 17 | `/me/files` | Assigned & Sidebar | Live API + Source | API `200` / CRUD `201→200` | — | — | `0` API errors | **FAIL (P0)** | **`view=my` leaks 24 HR/admin folders** (`files.service.ts:73-79`) into employee's `"My Files"`; storage widget calls `/v1/files/stats` leaking **tenant-wide `100.7 MB / 50 GB` (107 files, 42 folders)** instead of personal `/v1/files/usage/me` (`0 B / 75 GB`); clicking `Shared` sends duplicate `?view=shared-with-me&category=Shared&view=my` (`unified-file-manager.tsx:317-336`); `F3_Shared_Folder` has corrupt `type: "FILE", isFolder: true`. |

---

## 2. Sidebar Cleanliness, Topbar UX & Workspace Shell Audit

Measured live in Playwright Chromium on `http://default-tenant.localhost:3000/me/payroll` (`employee@masterhrms.com`, `1440×900` & `390×844`):

- **Access Denied Check (`PASS`):** Zero `"Access Denied"`, `"Forbidden"`, or `"Unauthorized"` items rendered anywhere in the Employee Sidebar (`hasAccessDenied: false`).
- **Severe Sidebar Bloat (`P1`):** **`112` links** rendered inside `<aside>` for a single standard employee! Under **My Pay & Tax** alone there are **8 separate pages**; under **My Documents** there are **4 separate pages** (plus `/me/files` in Section 6).
- **Orphaned Employee Hub (`P1`):** `/me/payroll` (`772` LOC HumaniZen dashboard with KPI strip, 6-month trend chart, itemized slip, statutory tab, and `Ask Payroll` button) is **missing from `CMS/src/nav/employee-sidebar.ts`** (`hasMePayrollOverviewLink: false`). Employees cannot navigate to it from the sidebar.
- **Non-`/me/*` Portal Leaks in Employee Sidebar (`P1`):** Live DOM audit captured 3 links breaking the `"100% /me/* scoped"` contract declared at the top of `employee-sidebar.ts`:
  - `Mail Inbox` → `/email`
  - `Email Accounts` → `/settings/email-accounts` (Settings route!)
  - `Meeting Hub` → `/meeting-hub` (`employee-sidebar.ts:255`)
- **Admin-Only/Irrelevant Clutter Visible in Employee Sidebar (`P2`):** `Asset Valuation` (`/me/assets/depreciations`), duplicate `My Awards` (`/me/awards`) + `Lifecycle Awards` (`/me/lifecycle/awards`), `Appraisal Cycles` (`/me/performance/cycles`), `Performance Rubrics` (`/me/performance/indicators`), and raw `Add-on` pill text concatenated directly onto labels (`"My Salary RevisionsAdd-on"`, `"My Earned Wage AccessAdd-on"`, `"My Benefits & ESOPsAdd-on"`).
- **Broken Brand Logo Image on Every Workspace Page (`P2`):** Every live Chromium page recorded a broken `<img>` (`naturalWidth === 0`):
  `http://default-tenant.localhost:3000/uploads/branding/tenant-default-001-logoDark-1795610601024.png`
- **Topbar UX (`PASS` with Perf Warning):** `64px` height, `overflowX: false` on both desktop and `390px` mobile; clean controls (`Toggle Navigation Menu`, `Toggle Sidebar Mini Rail`, `Search... ⌘K`, Notifications badge `5`, `Team Chat`, `Toggle Full View Canvas`, `Toggle Fullscreen`, Theme toggle, `User Profile`). However, every full route load fires **16–34 duplicate bootstrap API calls** (`calls/pending` called 2–3×, `workspace/system-settings/public` called 2×, `auth/me` called 2×) and displays `"LOADING WORKSPACE..."` for 8–45s under cold dev load.

---

## 3. Exact Broken / Stopped Flows & Master Defect Ledger

### P0 — Production Release Blockers (8 Defects)

#### `EMP3-P0-01` — EWA Fabricates ₹45,000 Salary for Unpaid Employees & Never Auto-Recovers in Payroll
- **Route / API:** `/me/payroll/ewa` | `GET /api/me/ewa/my-ewa` (`200`), `POST /api/me/ewa/drawdown` (`201`)
- **Source:** `server/src/routes/wave3-talent-ewa-ai.routes.ts:484,487,518,521` & `server/src/routes/hr-payroll.routes.ts:807`
- **Live Evidence:**
  - `GET /api/v1/me/payroll/salary` returns `{"currentSalary":null,"revisionHistory":[]}`.
  - Yet `GET /api/me/ewa/my-ewa` returns `employee.salary: null` AND `eligibility: { eligible: true, daysWorkedSoFar: 22, earnedWageAccruedInr: 33000, alreadyDrawnThisMonthInr: 1500, maxEligibleInr: 15000, flatConvenienceFeeInr: 49 }`.
  - Live DB already contains a disbursed drawdown for Sarah Connor: `EWA-202612-C59F` (`requestedAmountInr: "1500"`, `netDisbursedInr: "1451"`, `status: "disbursed"`, `payoutUtr: "SBX-IMPS-31461429"`, `recoveredAt: null`).
  - Root cause: `monthlyNetBaseInr: Number(emp.salary || 45000)` invents a fake ₹45,000 salary and `Math.max(attCount, Math.min(now.getDate(), 25))` invents 22 worked days. Confirmed with `@hr-payroll` (`#26`): `POST /api/v1/hr/payroll/runs/:id/generate-payslips` never queries `ewaDrawdownRequest`, so disbursed advances are **never deducted from payroll**.
- **Fix:** Fail closed (`eligible: false`, `"No active salary structure assigned"`) whenever active `EmployeeSalaryAssignment` is missing; derive `monthlyNetBaseInr` strictly from active `EmployeeSalaryAssignment.ctcMonthly` (not `Employee.salary` fallback `45000`); wire `ewaDrawdownRequest` recovery into `hr-payroll.routes.ts` payslip generation.

#### `EMP3-P0-02` — Cross-Employee Document PII Breach (`GET /api/hr/documents` Accessible to Plain `employee` Role)
- **Route / API:** `/me/documents` | `GET /api/hr/documents` (`200`), `GET /api/hr/documents/:id` (`200`)
- **Source:** `server/src/routes/hr-documents.routes.ts:15` (`allowReads: true`) & `hr-documents.routes.ts:990,1768`; `server/src/routes/me-documents.routes.ts:36-41`
- **Live Evidence:**
  - Authenticated as plain `employee` (`employee@masterhrms.com`, `roles: ["employee"]`), `GET /api/hr/documents` returned **HTTP 200** with **5 tenant documents** including other employees' files: `DOC-3645` (`experience_letter`) and `DOC-8596` (`passport_identity`).
  - `GET /api/hr/documents/<DOC-8596-id>` returned **HTTP 200** exposing `{"title":"passport_identity","fileUrl":"/uploads/documents/employee/1792217673337-d7026855.pdf"}`. (`HEAD` on the static `/uploads/...` PDF returned `403`, containing raw file download, but full JSON PII metadata is breached.)
  - Additionally, `GET /api/me/documents` (`me-documents.routes.ts:36`) queries `OR: [{ employeeId: employee.id }, { employeeId: null }]` with **zero filtering for `status: "published"` or `[Private]` tags**, returning `DOC-2024`, `DOC-5991`, `DOC-4140` (`notes: "[Private] [Owner:user-emp-001]"`, `employeeId: null`) to **every** employee in the tenant!
- **Fix:** Set `allowReads: false` on `hrDocumentsRouter` (keep explicit self-service exceptions only for own downloads/acknowledgements); filter `GET /api/me/documents` strictly to `status: "published"` AND exclude `[Private]` documents not owned by the caller.

#### `EMP3-P0-03` — Unpublished Draft Payslip Leak & PDF Download Bypass
- **Route / API:** `/me/payroll/payslips` | `GET /api/v1/me/payslips` (`200`), `GET /api/v1/me/payroll/payslips/:id/download/pdf` (`200`), `GET /api/payroll/suite/payslips/:id/detail` (`200`)
- **Source:** `server/src/routes/employee-self-service.routes.ts:1268,1299-1311`; `server/src/routes/me-payroll.routes.ts:127,138`; `server/src/routes/paydesk-payroll.routes.ts:380`
- **Live Evidence:**
  - `GET /api/v1/me/payroll/payslips` correctly returns `[]` (`isPublished: true`) and `GET /api/v1/me/payroll/payslips/b98a20bc-333a-42fc-a6a8-dfb540b94a6c` returns **404**.
  - **HOWEVER**, legacy `GET /api/v1/me/payslips` ignores `isPublished` and returns **16 duplicate unpublished Oct 2026 payslips** (`isPublished: false`, 15 `status: "draft"` with `payrollRunId: null`, 1 linked to Oct run `d1821bb5-...`, Gross ₹23,200 / Net ₹21,608).
  - Worse, `GET /api/v1/me/payroll/payslips/b98a20bc-.../download/pdf` returned **HTTP 200 (23,277 bytes valid PDF)** because `me-payroll.routes.ts:127` calls `servePayslipPdf(req, res, { employeeId: employee.id })` **without `publishedOnly: true`** (despite `servePayslipPdf` supporting `publishedOnly` at `hr-payroll.routes.ts:3015`!). `GET /api/payroll/suite/payslips/b98a20bc-.../detail` also returned **HTTP 200** for the unpublished draft.
- **Fix:** Enforce `isPublished: true` in `employee-self-service.routes.ts:1268` (or deprecate/redirect to `mePayrollRouter`), pass `{ employeeId: employee.id, publishedOnly: true }` in `me-payroll.routes.ts:127,138` and `employee-self-service.routes.ts:1301,1310`, and enforce `isPublished: true` in `assertPayslipAccess()` for non-privileged roles.

#### `EMP3-P0-04` — `/me/files` (`view=my`) Leaks 24 HR/Admin Folders & Tenant-Wide Storage Quota to Every Employee
- **Route / API:** `/me/files` | `GET /api/v1/files?parentId=root&view=my` (`200`), `GET /api/v1/files/stats` (`200`)
- **Source:** `server/src/services/files/files.service.ts:73-79`; `CMS/src/components/apps/file-manager/unified-file-manager.tsx:268,317-336`
- **Live Evidence:**
  - `GET /api/v1/files?parentId=root&view=my` for `employee@masterhrms.com` (`user-emp-001`) returned **24 folders**, nearly all owned by HR/Admin users (`user-hr-001`, `user-hr-admin-001`, `0a250081-...`), e.g. `Audit_Parent_Folder_*`, `Core Team *`, `Collab_Folder_*`, `Test Folder -1/-2`. Root cause (`files.service.ts:78`): `OR: [{ ownerId }, { uploadedBy }, { isFolder: true, parentId: options.parentId || null }]` dumps every root folder in the tenant regardless of owner.
  - `UnifiedFileManager` calls `GET /api/v1/files/stats`, showing **tenant-wide `100.7 MB / 50 GB` (`107 files, 42 folders`)** to an employee whose real personal quota (`GET /api/v1/files/usage/me`) is **`0 B / 75 GB` (`0 files`)**!
  - Clicking **Shared** in `/me/files` sends a malformed duplicate query parameter `?view=shared-with-me&category=Shared&view=my` (`unified-file-manager.tsx:318` + `:335`), which Express parses as an array `["shared-with-me", "my"]`.
  - Also spotted DB corruption: `F3_Shared_Folder` has `type: "FILE"` AND `isFolder: true`.
- **Fix:** Remove `{ isFolder: true, parentId: ... }` from `view === "my"` in `files.service.ts:78` (only include owned/explicitly-shared/system folders); use `/api/v1/files/usage/me` when `role === "me"`; guard `if (!params.has("view"))` before appending `view=my`.

#### `EMP3-P0-05` — Letter Requests Black-Hole & Missing `/me/documents/letters` (Bidirectional Dead-End)
- **Route / API:** `/me/documents/requests` & `/me/documents/letters` (`404`) | `POST /api/me/documents/requests` (`201`), `GET /api/hr/documents/requests` (`404`)
- **Source:** `CMS/src/app/(workspace)/me/documents/requests/page.tsx:1-200`, `CMS/src/app/(workspace)/hr/documents/letters/page.tsx:1-288`, `server/src/routes/hr-documents.routes.ts`, `server/src/services/document.service.ts:869`, `CMS/next.config.ts:161`
- **Live Evidence:**
  - Submitted `[SWARM-AUDIT]` Bonafide letter request (`id: 2a3e6c90-c7a7-4041-9d6e-cf98677c83c2`) via `POST /api/me/documents/requests` → `201`, visible in `GET /api/me/documents/requests` (`status: "PENDING"`).
  - **Employee → HR stopped cold:** `GET /api/hr/documents/requests` returned **`404`**, `next.config.ts:161` & `hr-sidebar.ts:427` redirect `/hr/documents/requests` → `/hr/documents/letters` (which ONLY queries `GeneratedLetter`, returning `[]`), `letterReqVisibleInHrUnifiedInbox: false`, and `documentService.resolveRequest()` (`document.service.ts:869`) has **0 callers anywhere in the codebase**. No HR user can ever see, approve, or fulfill an employee's letter request!
  - **HR → Employee stopped cold:** `/me/documents/letters` returns **HTTP 404** (`"Uh-oh! This page is lost"`). `me-documents.routes.ts` has no endpoint for `GeneratedLetter`, and `/me/documents/requests/page.tsx` renders no Download/View button even if `status === "ISSUED"` (`issuedMediaId` is ignored).
  - Neither `/api/me/documents/requests/:id` nor `/api/hr/documents/requests/:id` supports `DELETE` (both `404`), so employees cannot cancel mistaken requests.
- **Fix:** Expose `GET/PATCH /api/hr/documents/requests` wired to `documentService.listRequests`/`resolveRequest` as a tab on `/hr/documents/letters` (and in `/hr/approvals`); expose `GET /api/me/documents/letters` combining `GeneratedLetter` + `DocumentRequest` with PDF/print download inside a unified `/me/documents` hub, and redirect `/me/documents/letters` cleanly.

#### `EMP3-P0-06` — Mandatory Employee Document Compliance Checklist (`0%`, 5 Missing Payroll KYC Docs) Completely Hidden from UI
- **Route / API:** `GET /api/me/documents/compliance` (`200`) — **0 UI callers in `CMS/src/app/(workspace)/me/`**
- **Source:** `server/src/routes/me-documents.routes.ts:147-159` & `:161-312` (`POST /:id/renew`)
- **Live Evidence:**
  - `GET /api/me/documents/compliance` returned `totalRequired: 5, compliantCount: 0, complianceRate: 0` with 5 `MISSING` mandatory documents: `AADHAAR_NATIONAL_ID`, `BANK_PROOF_CHEQUE`, `CURRENT_EMPLOYMENT_CONTRACT`, `EDUCATIONAL_CERTIFICATE`, `PAN_TAX_ID`.
  - `@hr-payroll` (`#19`) confirmed Oct 2026 payroll flagged Sarah Connor with **BLOCKERs (missing bank/IFSC/PAN/UAN)** — yet **zero screens** in `/me/documents*` or `/me/payroll*` display this checklist or allow Sarah Connor to upload missing mandatory KYC proofs!
- **Fix:** Surface the mandatory compliance checklist as the top banner/tab of `/me/documents` (and link directly from `/me/payroll/statutory-forms` when PAN/UAN/Bank is missing) with an inline self-service upload flow.

#### `EMP3-P0-07` — Employee Loan Approval Never Generates EMI Schedule & HR Loan Delete Crashes (`HTTP 400`)
- **Route / API:** `/me/payroll/reimbursements-loans` | `POST /api/v1/me/payroll/loans/request` (`201`), `PATCH /api/v1/hr/payroll/loans/:id`, `DELETE /api/v1/hr/payroll/loans/:id` (`400`)
- **Source:** `server/src/routes/me-payroll.routes.ts:471-521`, `server/src/routes/hr-payroll.routes.ts:4195-4239`, `CMS/src/app/(workspace)/me/payroll/reimbursements-loans/page.tsx:45-51,96`
- **Live Evidence:**
  - Live UI loan modal (`reimbursements-loans/page.tsx:48`) has **no Start Month input** and silently submits hardcoded past month `deductionStartMonth: "2026-10"` (accepted with `201` in Dec 2026, `loanId: 0490fd2e-18df-4b84-a1c6-b77aae185331`).
  - `POST /me/payroll/loans/request` creates `EmployeeLoan` with **0 installments** (`emiModalRows: 0` verified live in Chromium), and HR approval (`PATCH /hr/payroll/loans/:id`) only flips `status` without creating `LoanInstallment` rows — so approved employee-requested loans have empty EMI schedules and never auto-recover!
  - Furthermore, live Chromium verified that the `pending` (undisbursed, `disbursedAmount: 0`) loan immediately inflated the **`Outstanding Balance` KPI to `₹2,000`** (`reimbursements-loans/page.tsx:96` fails to filter `status === "active"`).
  - Attempting cleanup via `DELETE /api/v1/hr/payroll/loans/0490fd2e-...` crashed with **HTTP 400**: `{"error":"Cannot read properties of undefined (reading 'deleteMany')"}` because `hr-payroll.routes.ts:4232` references nonexistent `tx.loanRepaymentSchedule` instead of `tx.loanInstallment`.
- **Fix:** Add a month picker defaulting to next month (`YYYY-MM`) with future-month validation; generate `LoanInstallment` rows inside `PATCH /hr/payroll/loans/:id` when transitioning to `active`; filter `totalOutstanding` to `active` loans; fix `tx.loanInstallment.deleteMany` in `hr-payroll.routes.ts:4232`.

#### `EMP3-P0-08` — `/me/documents` Re-Exports HR Admin Page with Schema Mismatch, Upload Button Leak & HR Review Drawer Leak
- **Route / API:** `/me/documents` | `GET /api/me/documents` (`200`), `POST /api/hr/documents/:id/download` (`200`), `GET /api/v1/figma-suite/documents/:id/workspace` (`200`)
- **Source:** `CMS/src/app/(workspace)/me/documents/page.tsx:1-5`, `CMS/src/app/(workspace)/hr/documents/page.tsx:175,282,536,595,699,724`, `CMS/src/components/humanizen/hz-document-review-drawer.tsx:136-260`
- **Live Evidence:**
  - `GET /api/me/documents` returns raw Prisma rows (`status: "verified"`, `requiresSignature`, no `lastUpdate`, no `categoryColor`) while `hr/documents/page.tsx` expects enriched HR shape (`status: "published"`, `requiresAcknowledgment`), causing **all 3 documents to show `Published: 0`, `0 Folders`**, and empty `All Categories` filter (`enabled: !isEmployeePortal`).
  - Clicking any empty status tab (`Draft`, `Under Review`, etc.) exposes the **`Upload Document` button** (`hr/documents/page.tsx:699` lacks `!isEmployeePortal` guard), opening an HR upload modal that submits to `POST /hr/documents` (403).
  - Clicking **`Review`** (`hr/documents/page.tsx:724`) opens `HzDocumentReviewDrawer`, exposing `Compare` (hardcoded fake diff text!), `Redline` (`POST /api/v1/figma-suite/documents/:id/markup`), `Approve & Activity`, and `RBAC & Share` (copies `/hr/documents` URL!) to plain employees (`GET /api/v1/figma-suite/documents/:id/workspace` returned **200 OK** to `employee`).
- **Fix:** Build a dedicated read-only Employee Document Vault view (or strict ESS mode) consuming an enriched `/api/me/documents` response, hiding HR status workflow tabs/empty category filters/Upload CTA/Redline & Share tabs, and moving download tracking to `POST /api/me/documents/:id/download`.

---

### P1 — High-Severity Functional, Sync & UX Defects (9 Defects)

| ID | Route / Area | Evidence & Root Cause | Concrete Fix |
| --- | --- | --- | --- |
| **EMP3-P1-01** | `/me/payroll/statutory-forms` (`FORM_16`, `FORM_12BB`) | **PDF prints wrong Tax Regime (`NEW` when `OLD` is saved):** Decompressed live `FORM_12BB` & `FORM_16` PDF streams after saving `taxRegime: "old"`, `section80C: 50000` literally read: `Declared Tax Regime: NEW (2026-2027) Declared Chapter VI-A / 80C: INR 50,000`. Root cause: `server/src/routes/me-payroll.routes.ts:608` reads `(taxDecl as any).regime` instead of `taxDecl.taxRegime`. | Change `(taxDecl as any).regime` → `taxDecl.taxRegime` at `me-payroll.routes.ts:608` and include 80D/HRA/Home Loan Interest summary lines. |
| **EMP3-P1-02** | `/me/payroll/tax` ↔ HR Tax Declarations | **HR sees `totalDeclared: 0` & misses short FY filter:** Saved `65,000` total deductions (`id: 74ccfd17-...`), yet `GET /api/v1/hr/payroll/tax/declarations` returned `totalDeclared: 0, totalApproved: 0` (`hr-payroll.routes.ts:4390-4391` reads nonexistent `d.totalDeclared`/`d.totalApproved` instead of `d.totalDeductionClaimed`/`d.totalDeductionApproved`). Also `?financialYear=2026-27` returned **0 rows** (vs 3 for `2026-2027`) due to missing `normalizeFinancialYear()`. Confirmed with `@hr-payroll` (`#41`). | Map `totalDeductionClaimed`/`totalDeductionApproved` and normalize `financialYear` via `normalizeFinancialYear()` in `hr-payroll.routes.ts:4372,4390`. |
| **EMP3-P1-03** | `/me/payroll/tax` | **Zero Investment Proof Upload UI & Mobile Overflow (`582/390`):** Live Chromium confirmed `fileInputCount: 0`, `hasUploadProofButton: false` on `/me/payroll/tax` (`tax/page.tsx:265-290` only renders `"No investment proof files attached yet"`), even though backend `POST /api/v1/me/tax-declaration/proofs` (`employee-self-service.routes.ts:1503`) and HR verification `PATCH /api/v1/hr/payroll/tax/proofs/:id` exist! Also header action row overflows `390px` mobile width (`mobileMainDims: "582/390"`). | Add per-section proof upload (`80C`, `80D`, `HRA`, `Sec 24`) wired to `me-payroll.routes.ts` and wrap header actions (`flex-wrap`) on mobile. |
| **EMP3-P1-04** | `/me/payroll` | **Orphaned from Sidebar + Stale Regime & Forms Field Mismatch:** `/me/payroll` is missing from `employee-sidebar.ts`. Its UI reads `taxData?.regime` (`page.tsx:371,646` — actual field is `taxData?.declaration?.taxRegime`) so it always displays `"New Regime (Default)"`, and reads `statutoryData?.forms` (`page.tsx:687` — actual field is `statutoryData?.availableForms`). | Wire `/me/payroll` as the primary `My Pay & Tax` landing hub and fix both response field paths. |
| **EMP3-P1-05** | `/me/payroll` (`Ask Payroll`) | **Payroll Inquiries Unreachable from HR Sidebar / Approvals:** Live UI submission created ticket `TCK-731323` (`4503905d-...`, `category: "payroll"`, `POST /api/v1/me/tickets` `201`), visible in `GET /api/helpdesk/tickets`, **but** absent from `/hr/approvals` (`visibleInHrUnifiedInbox: false`) and `CMS/src/nav/hr-sidebar.ts` has **0 Helpdesk links** (`#41` corroborated by `@hr-payroll` & `#14` by `@bench-4`). | Add `/hr/helpdesk` to `hr-sidebar.ts` and route `category: "payroll"` tickets into `/hr/approvals` and `/hr/payroll` inbox. |
| **EMP3-P1-06** | `/me/payroll/reimbursements-loans` | **Expense Claim Modal Lacks Receipt Upload (While HR Fabricates 96% OCR Badge):** Submitting `[SWARM-AUDIT]` claim `CLM-802660` (`c39a20e8-...`, ₹450) worked (`201`) and synced to HR, **but** UI has zero `<input type="file">` for receipts (`receiptUrl: null`), yet HR's claims screen falsely displays a hardcoded 96% OCR confidence badge (`@hr-payroll` `#41`). | Add file upload (PDF/JPG/PNG) in the Submit Claim dialog using `/v1/media/upload` and pass `receiptUrl` to `POST /api/v1/me/payroll/reimbursements`. |
| **EMP3-P1-07** | `/me/documents/contracts` & `/me/documents/acknowledgements` | **Re-Exported HR Admin Views Show Dead Filter Dropdowns & HR Copy to Employees:** Both routes re-export HR pages (`hr/documents/contracts/page.tsx` & `acknowledgements/page.tsx`) with `enabled: !isEmployeePortal` on lookup queries, leaving employees staring at empty `All Types`, `All Employees`, and `All Users` dropdowns, `"Assigned to"` / `"Employee"` columns, and HR management descriptions. | Hide HR-only filter dropdowns and employee columns when `isEmployeePortal` is true, and adjust titles/descriptions to first-person ESS copy. |
| **EMP3-P1-08** | `/me/benefits` | **Corporate NPS Tax Shield Calculates `INR 0/yr` When `Employee.salary` Is Null:** `benefits-admin.routes.ts:302` computes `annualBasic = Number(emp.salary || 0) * 12 * 0.5` without checking `EmployeeSalaryAssignment`, so employees managed through Payroll Salary Structures see `est. INR 0/yr tax-free employer contribution`. | Derive `annualBasic` from active `EmployeeSalaryAssignment` BASIC component first, falling back to `emp.salary`. |
| **EMP3-P1-09** | Identity / Seed Data Mismatch (`employee@masterhrms.com`) | **User Profile vs Employee Record Name Split:** `user-emp-001` (`employee@masterhrms.com`) has `profile.fullName = "Alex Rivera"` (top-right avatar/profile & `DOC-2024` `"Alex Annual Compensation"`), while mapped `Employee` record `emp-bday-avatar-001` (`TSV007`) is `"Sarah Connor"` (displayed on Statutory Forms, EWA, Benefits, Payslips). Also `emp-demo-001` (`Alex Morgan`) has `email: "employee@masterhrms.com"` with `userId: null` (`#25`). | Reconcile seed user-to-employee binding (`userId`, `email`, `fullName`) and enforce unique `(tenantId, email)` on `Employee`. |

---

### P2 — Medium UX, Routing & Polish Issues (7 Defects)

| ID | Route / File | Issue & Evidence | Fix |
| --- | --- | --- | --- |
| **EMP3-P2-01** | `/me/payroll/reimbursements`, `/me/payroll/loans` | Both return **HTTP 404** (`"Uh-oh! This page is lost"`) with console `404` error; `next.config.ts` has no redirects to `/me/payroll/reimbursements-loans`. | Add permanent redirects in `CMS/next.config.ts` to `/me/payroll/reimbursements-loans?tab=reimbursements` and `?tab=loans`. |
| **EMP3-P2-02** | `/me/payroll/revisions`, `/me/payroll/ewa`, `/me/benefits` | Add-on locked alerts render `<Link href="/tenant/addon"><Button>Open Marketplace</Button></Link>` (`revisions/page.tsx:117`, `ewa/page.tsx:52`, `benefits/page.tsx:90`) — clicking sends an **employee** to a Tenant Admin page! | Replace with a `"Contact HR / Admin"` message or `"Request Enablement"` ticket CTA for employees. |
| **EMP3-P2-03** | `/me/payroll/salary` | Clicking `Reveal Salary` when `currentSalary` is `null` flips button to `Hide Figures` while KPI cards remain `₹ ••••••` (`salary/page.tsx:60-66`), looking broken instead of showing `"Not Assigned"`. | Show `"Not Assigned"` when `!currentSalary` and disable the reveal toggle when there are no figures to unmask. |
| **EMP3-P2-04** | `/me/payroll/tax` | Split-brain tax endpoints: `GET /api/v1/me/payroll/tax` returns `declaration: null`, whereas legacy `GET /api/v1/me/tax-declaration` (`employee-self-service.routes.ts:1358`) **mutates DB on GET** by auto-creating a draft row! Also lacks Old vs New Regime Tax Savings Calculator. | Deprecate `/api/v1/me/tax-declaration` GET auto-create and add an inline Old vs New tax comparator card on `/me/payroll/tax`. |
| **EMP3-P2-05** | Employee Sidebar (`CMS/src/nav/employee-sidebar.ts`) | **112 sidebar links**, 3 non-`/me/*` links (`/email`, `/settings/email-accounts`, `/meeting-hub`), and unspaced `"Add-on"` badges concatenated onto accessible link text (`"My Benefits & ESOPsAdd-on"`). | Consolidate Employee sidebar to ~20–22 hubs, scope all links to `/me/*`, and add `aria-hidden` or spacing on badges. |
| **EMP3-P2-06** | Global Workspace Shell (`WorkspaceShell.tsx`) | Broken dark-mode logo image (`/uploads/branding/tenant-default-001-logoDark-1795610601024.png`, `naturalWidth === 0`) on every audited `/me/*` page, plus `16–42` API calls per full route navigation. | Fix missing dark logo upload or fallback cleanly to `logoLight` / monogram; deduplicate `calls/pending` & `system-settings/public` calls. |
| **EMP3-P2-07** | `/me/payroll/reimbursements-loans` | `LoanRepayment` table does not display loan creation/start month or remarks, and Expense Claims tab lacks category selector (backend auto-assigns first tenant category `"PAYROLL_REIMB"`). | Expose expense category selector and display start month/remarks/receipt link in the claims & loans tables. |

---

## 4. HR ↔ Employee End-to-End Synchronization Matrix

Verified live with `@hr-payroll` (`#19`, `#24`, `#26`, `#39`, `#41`) and port-4000 HR API cross-checks (`hr@masterhrms.com`):

| Flow | Employee Action (`/me/*`) | HR Side (`/hr/*`) | Sync Verdict | Exact Sync Gap |
| --- | --- | --- | --- | --- |
| **Published Payslips** | `/me/payroll/payslips` (`0` slips) | Nov 2026 run skipped Sarah (no salary structure); Oct 2026 had BLOCKERs | **PARTIAL (P0 Bypass)** | UI matches (`0` published), **but** legacy `/api/v1/me/payslips` leaks 16 unpublished drafts and `/me/payroll/payslips/:id/download/pdf` serves `200` 23KB PDF for unpublished slips. |
| **Salary Structure** | `/me/payroll/salary` (`null`) | `/hr/payroll/employee-salaries` (9/12 employees unassigned) | **SYNCED (UX Gap)** | Both agree `null`; ESS `Reveal Salary` still shows `₹ ••••••`. |
| **Tax Declarations & Proofs** | Saved `OLD` + ₹65K (`74ccfd17-...`) | `GET /hr/payroll/tax/declarations` sees row | **BROKEN (P1)** | HR API returns `totalDeclared: 0` (`hr-payroll.routes.ts:4390`), `?financialYear=2026-27` returns `0` rows, `FORM_12BB`/`FORM_16` PDF prints `NEW`, and ESS has zero proof upload UI. |
| **Reimbursements** | Submitted `CLM-802660` (₹450) | Visible in `GET /hr/payroll/reimbursements` (`pending`) | **PARTIAL (P1)** | Data syncs (`payroll_addition`), **but** ESS has no receipt upload (`receiptUrl: null`) while HR displays fake `96% OCR` badge. |
| **Loans & EMI Recovery** | Submitted loan `0490fd2e-...` (₹2K) | Visible in `GET /hr/payroll/loans` (`pending`) | **BROKEN (P0)** | Hardcoded past start month `"2026-10"`, `0` installments created on request OR HR approval, `pending` loan inflates ESS `Outstanding Balance`, and HR `DELETE /loans/:id` crashes `400`. |
| **Earned Wage Access (EWA)** | `EWA-202612-C59F` (₹1,500 disbursed) | Visible in `GET /api/hr/ewa/overview` (`disbursed`) | **BROKEN (P0)** | ESS fabricates ₹45K salary when `salary: null`; Paydesk payroll run (`hr-payroll.routes.ts:807`) never deducts disbursed EWA (`recoveredAt: null`). |
| **Benefits & NPS** | Sees HR plan `ASA` (₹5L) | Configured in `/hr/benefits` | **PARTIAL (P1)** | Plan catalog syncs; Corporate NPS shield shows `INR 0/yr` because it ignores `EmployeeSalaryAssignment`. |
| **Ask Payroll Inquiry** | Created `TCK-731323` (`4503905d-...`) | Exists in `GET /api/helpdesk/tickets` | **BROKEN (P1)** | Absent from `/hr/approvals` unified inbox AND `hr-sidebar.ts` has **0 Helpdesk links**, stranding inquiries. |
| **Letter Requests ↔ HR Letters** | Submitted `2a3e6c90-...` (`BONAFIDE`) | `GET /hr/documents/requests` → `404`; `/hr/documents/letters` → `0` | **COMPLETELY BROKEN (P0)** | Total bidirectional disconnect: HR cannot see/resolve `DocumentRequest` (`resolveRequest` has 0 callers), and Employee cannot see `GeneratedLetter` (`/me/documents/letters` → `404`). |
| **Mandatory KYC Compliance** | `GET /me/documents/compliance` (`0%`, 5 missing) | Oct 2026 Payroll flagged PAN/Bank/UAN BLOCKERs | **BROKEN (P0)** | No Employee UI exposes the 5 missing compliance docs or upload workflow to clear HR's payroll blockers. |
| **Company Documents Vault** | `/me/documents` (`3` raw rows) | `/hr/documents` (`5` enriched rows) | **BROKEN (P0)** | Schema drift (`verified` vs `published`), `[Private]` leak on `employeeId: null`, and plain employee can read all HR docs via `GET /api/hr/documents`. |
| **Personal Files (`/me/files`)** | `GET /v1/files?view=my` | HR Admin folders (`user-hr-001`) | **BROKEN (P0)** | Employee `"My Files"` leaks 24 HR/admin folders and tenant-wide `100.7 MB / 50 GB` storage stats. |

---

## 5. UX Friction & Simplification Blueprint (14 Pages → 4 Focused Employee Hubs)

Today, an employee managing pay, benefits, and HR documents must hunt across **14 separate routes** (`8` under `My Pay & Tax`, `4` under `My Documents`, `1` orphaned `/me/payroll`, `1` `/me/files`) inside a **112-link sidebar**—and still encounters 404s, missing proof uploads, and HR admin filters.

### Recommended Consolidation Architecture (Zero Broken Links via `next.config.ts` `?tab=` Redirects)

| Target Unified Employee Hub | Absorbed Routes (Via `?tab=` Redirects) | Key UX & Touchpoint Simplifications |
| --- | --- | --- |
| **1. `/me/payroll` — My Pay & Tax Hub** *(6 tabs)* | `/me/payroll/payslips` (`?tab=payslips`), `/me/payroll/salary` (`?tab=salary`), `/me/payroll/revisions` (`?tab=revisions`), `/me/payroll/reimbursements-loans` (`?tab=claims-loans`), `/me/payroll/reimbursements`, `/me/payroll/loans`, `/me/payroll/tax` (`?tab=tax`), `/me/payroll/statutory-forms` (`?tab=statutory`), `/me/payroll/ewa` (`?tab=ewa`) | • Make `/me/payroll` the **single sidebar entry** for compensation (`8` sidebar links → `1`).<br>• Merge `My Tax Declarations` + `Form 16 & Statutory` into one **Tax & Forms** tab with an **Old vs New Regime Calculator** + inline **Proof Upload**.<br>• Add **Receipt Upload** to Expense Claims and a **Start Month Picker** to Loan Requests.<br>• Add a top **Payroll Readiness Banner** when Bank/PAN/UAN is missing (deep-linking to KYC upload). |
| **2. `/me/benefits` — My Benefits & Perks** *(Standalone only if `benefits-admin` active)* | `/me/benefits` (tabbed: `Coverages & e-Cards` · `Open Plans` · `Claims` · `ESOPs & NPS`) | • Hide `/tenant/addon` CTA for employees.<br>• Fix Corporate NPS estimate to read active `EmployeeSalaryAssignment`. |
| **3. `/me/documents` — My Documents & Letters** *(4 tabs)* | `/me/documents` (`?tab=vault`), `/me/documents/requests` + `/me/documents/letters` (`?tab=letters`), `/me/documents/contracts` (`?tab=contracts`), `/me/documents/acknowledgements` (`?tab=acknowledgements`) + new **`?tab=compliance`** checklist | • Collapse `4` sidebar links → **`1` clean hub**.<br>• Replace re-exported HR admin pages with read-only Employee views (zero empty `All Employees`/`All Categories` dropdowns, zero `Upload Document` or HR `Redline`/`RBAC` drawer leaks).<br>• Unify **Request a Letter** + **HR-Issued Letters (Download PDF)** into one **Letters** tab.<br>• Promote the **5-item Mandatory KYC Compliance Checklist** to a visible badge + upload drawer. |
| **4. `/me/files` — My Drive** *(Strictly Personal Scope)* | `/me/files` | • Scope strictly to caller's own files + explicitly shared files (`files.service.ts:78` fix) and show caller's personal quota (`/v1/files/usage/me`).<br>• Fix `Shared` duplicate `view` query bug. |

**Net Impact:** Cuts EMP-3 sidebar clutter from **13 sidebar links → 4 hubs (-69%)**, eliminates all 3 live `404` URLs, removes 100% of leaked HR admin chrome, and closes every broken HR ↔ Employee loop.

---

## 6. `[SWARM-AUDIT]` Non-Destructive Test Record & Cleanup Ledger

All live mutations created during this audit were prefixed with `[SWARM-AUDIT]` and verified with `@hr-payroll` (`#41`) before cleanup:

| Record Type | Record ID / Code | Created Via | Cleanup Action & Status |
| --- | --- | --- | --- |
| Expense Claim | `c39a20e8-2286-4051-8f0f-3557ce3505ea` (`CLM-802660`) | `POST /api/v1/me/payroll/reimbursements` | **DELETED** (`DELETE /api/v1/hr/payroll/reimbursements/:id` → `200`) |
| Tax Declaration | `74ccfd17-09ec-4d9e-94f7-16ac244011c3` (FY `2026-2027`) | `POST /api/v1/me/payroll/tax/declare` | **DELETED** (`DELETE /api/v1/hr/payroll/tax/declarations/:id` → `200`; restored original `null` state) |
| Ask Payroll Ticket | `4503905d-82ec-417b-9fb6-595fea319eb2` (`TCK-731323`) | Live UI `/me/payroll` → `POST /api/v1/me/tickets` | **DELETED** (`DELETE /api/helpdesk/tickets/:id` → `200`) |
| Personal File Folder | `4218c215-9aa2-4ebb-b294-fea6adbf4035` | `POST /api/v1/files/folders` | **PERMANENTLY PURGED** (`DELETE /api/v1/files/nodes/:id` → `200`) |
| Employee Loan | `0490fd2e-18df-4b84-a1c6-b77aae185331` (`[SWARM-AUDIT]`, ₹2,000) | `POST /api/v1/me/payroll/loans/request` | **CANCELLED (`outstandingBalance: 0`)** via `PATCH /api/v1/hr/payroll/loans/:id` (`200`). *Cannot hard-delete because `DELETE /api/v1/hr/payroll/loans/:id` fails with HTTP 400 (`EMP3-P0-07`: `tx.loanRepaymentSchedule` undefined).* |
| Document Letter Request | `2a3e6c90-c7a7-4041-9d6e-cf98677c83c2` (`BONAFIDE`, `[SWARM-AUDIT]`) | `POST /api/me/documents/requests` | **REMAINS `PENDING` (Cleanup Endpoint Missing)** — both `DELETE /api/me/documents/requests/:id` and `DELETE /api/hr/documents/requests/:id` return `404` (`EMP3-P0-05`). Requires manual DB cleanup if desired. |
