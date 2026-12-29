# 17 — MASTER QA AUTOMATION & ACCEPTANCE TEST SCENARIOS

> **Usage:** Actionable QA regression test suite covering Security, Multi-Tenancy, Onboarding, Employee Field Validation, Payroll/Indian Statutory Compliance, Attendance/Leave, Exit/F&F, and Integrations. Maps directly to `VALIDATION_TEST_MATRIX.csv` and `MASTER_GAP_REGISTER.csv`. Execute strictly against isolated staging/test tenants — never production data.

---

## Suite 1 — Authentication, Registration & Multi-Tenant Security (P0/P1)

| Test ID | Scenario | Steps / Test Data | Expected Outcome | Related Gap |
| --- | --- | --- | --- | --- |
| **QA-SEC-01** | Password Reset Log Hygiene | Trigger `POST /api/auth/forgot-password` in `NODE_ENV=production`; inspect server stdout/logs. | HTTP 200 returned; **zero** raw reset URL or 6-digit OTP appears anywhere in logs. | GAP-001 |
| **QA-SEC-02** | Cross-Tenant Offer Approval IDOR | Auth as Tenant A HR Admin; call `POST /api/v1/hr/recruitment/offers/<TenantB_OfferId>/approve`. | HTTP `403` or `404`; Tenant B offer remains unchanged. | GAP-007 |
| **QA-SEC-03** | Employee Directory `dataScope` Bypass | Auth as standard Employee; call `GET /api/v1/hr/employees?dataScope=ALL`. | Only caller's own record returned (or HTTP `403`); `dataScope` query param ignored. | GAP-003 |
| **QA-SEC-04** | Employee 360 Intra-Tenant IDOR | Auth as Employee A; call `GET /api/v1/hr/employees/<EmployeeB_Id>`. | HTTP `403 Forbidden`. | GAP-004 |
| **QA-SEC-05** | Salary Reveal FLS Guard | Auth as standard Employee; call `POST /api/v1/figma-suite/employees/<CEO_Id>/reveal-salary`. | HTTP `403 Forbidden`; no salary/bank data exposed. | GAP-005 |
| **QA-SEC-06** | Document Stream Category BOLA | Auth as Employee A; call `GET /api/documents/<EmployeeB_PAN_DocId>/stream`. | HTTP `403 Forbidden`. | GAP-006 |
| **QA-SEC-07** | POSH ICC Confidentiality | Auth as non-ICC HR Manager; call `GET /api/hr/posh-compliance/cases`. | HTTP `403 Forbidden`; only active `PoshIccMember` sees cases. | GAP-009 |
| **QA-SEC-08** | OTP Rate-Limit & Enumeration | Send 10 invalid OTP requests to `/api/auth/verify-email` and unknown email to `/api/auth/verify-reset-otp`. | HTTP `429` / lockout after 5 tries; uniform generic error (zero `404 USER_NOT_FOUND`). | GAP-018 |
| **QA-SEC-09** | Plaintext PII At-Rest Audit | Query PostgreSQL `SELECT aadhaar, pan, bank_account FROM "Employee" LIMIT 1`. | Stored ciphertext (AES-256-GCM envelope), never raw 12-digit Aadhaar or PAN string. | GAP-002 |
| **QA-SEC-10** | Expense & Trip IDOR | Auth as Employee A; submit `POST /api/expenses/claims` with `employeeId: EmployeeB_Id`. | HTTP `403` or coerced strictly to Employee A's session ID. | GAP-008 |

---

## Suite 2 — Company Onboarding & Organization Setup

| Test ID | Scenario | Steps / Test Data | Expected Outcome | Related Gap |
| --- | --- | --- | --- | --- |
| **QA-ORG-01** | Non-Destructive Company Settings Save | Create `CompanyProfile` with CIN, PAN, TAN, GSTIN, Website; update only Display Name via `PUT /api/workspace/system-settings/company`. | CIN, PAN, TAN, Website, City, State, PIN remain **100% preserved** (never reset to `null`). | GAP-020 |
| **QA-ORG-02** | Onboarding `businessType` & PAN Error | Submit `/onboarding/company-profile` with `businessType: "llc"` or invalid PAN `12345`. | Either saves valid mapped enum or returns explicit HTTP `400` inline error (no silent `.catch()`). | GAP-020 |
| **QA-ORG-03** | SVG Logo XSS Sanitization | Upload SVG containing `<script>alert(1)</script>` to `brand/upload`. | Rejected HTTP `400` or sanitized cleanly; >4 MB rejected uniformly on client & server. | GAP-020 |
| **QA-ORG-04** | Cascading Org Dropdowns & Manager Cycle | Create Branch -> Dept -> Designation; verify cascading select in `/hr/employees/new`; assign reportee as own manager. | Dependent dropdown updates immediately; circular reporting loop rejected HTTP `400`. | VAL-039 |
| **QA-ORG-05** | Multi-Entity Payroll Separation | Create 2 Establishments (TN & MH) with distinct PF/PT codes; run payroll independently for each. | Separate `PayrollRun` records scoped by `establishmentId` with state-specific PF/PT filings. | GAP-022 |

---

## Suite 3 — Employee Field Validation & Candidate-to-Employee Conversion

| Test ID | Scenario | Steps / Test Data | Expected Outcome | Related Gap |
| --- | --- | --- | --- | --- |
| **QA-EMP-01** | DOB Minimum Age Alignment | Enter age-16 DOB on `/hr/employees/new`. | Inline UI error on Step 1 matching backend 18+ requirement (never fails silently at final submit). | GAP-041 |
| **QA-EMP-02** | Indian Statutory Regex & Verhoeff | Submit invalid PAN (`12345ABCDE`), Aadhaar (`000011112222` or bad checksum), IFSC (`HDFC1234567`), PIN (`012345`) via UI **and** Bulk CSV Import. | All rejected cleanly with exact field-level error messages in both UI & Bulk Import preview. | GAP-041 |
| **QA-EMP-03** | Mass-Assignment Strictness | Inject `{ isSuperAdmin: true, unknownField: "x" }` into `POST /api/hr/employees`. | Rejected HTTP `400` (`.strict()`, no `.passthrough()`). | GAP-041 |
| **QA-EMP-04** | Preboarding & Careers Real File Upload | Upload 2 MB PDF resume on public careers & PAN PDF on preboarding token portal. | Real bytes persisted in R2/storage; downloadable via short-TTL signed URL (no base64 truncation, no `uploaded://` fake URI). | GAP-032 |
| **QA-EMP-05** | Atomic Candidate Conversion | Convert accepted Offer (CTC ₹12,00,000, Dept B, Branch C, Reporting Manager M1) into Employee. | Single `Employee` created with `managerId=M1`, `ctcAnnual=1200000`, `salary=100000` (monthly), `EmployeeSalaryAssignment`, `ProbationRecord`, Dept B/Branch C, and welcome email queued. | GAP-033, GAP-010 |
| **QA-EMP-06** | Searchable Employee Picker (500+ Staff) | Seed 600 employees; search employee #540 in Reporting Manager, Asset Assign, Attendance Adjust, and Goals dropdowns. | Async combobox finds & selects employee #540 reliably. | GAP-042 |

---

## Suite 4 — Attendance, Leave, Payroll & Indian Statutory Compliance

| Test ID | Scenario | Steps / Test Data | Expected Outcome | Related Gap |
| --- | --- | --- | --- | --- |
| **QA-PAY-01** | Annual CTC vs Monthly Salary Regression | Hire employee with ₹12,00,000 Annual CTC; run monthly payroll (30/30 present). | Gross pay equals **₹1,00,000/month**, **NOT** ₹12,00,000/month. | GAP-010 |
| **QA-PAY-02** | Payroll Run Delete & Reopen Lock | Attempt `DELETE /api/v1/hr/payroll/runs/:id` on `published`/`paid` run; attempt double-pay of reimbursed expense. | HTTP `409/403` blocking delete; expense with `payrollRunId` excluded from second run. | GAP-011 |
| **QA-PAY-03** | Maker-Checker Self-Approval Block | Log in as `hr_admin` who created Run #R1; attempt to approve Run #R1. | HTTP `403` (`approverId !== creatorId`). | GAP-028 |
| **QA-STAT-01** | TDS Surcharge, HRA & Unverified Proofs | Employee with ₹65L CTC, unverified ₹1.5L 80C proof, and ₹25k/mo rent. | Applies 10% surcharge (+ marginal relief if applicable); ignores unverified proof; computes HRA correctly (no 12× multiplier). | GAP-012 |
| **QA-STAT-02** | ESI 6-Month Contribution Lock | Employee at ₹20,000 gross in April gets increment to ₹24,000 in June. | ESI continues deducting through September (Apr–Sep contribution cycle); exits cleanly in October. | GAP-014 |
| **QA-STAT-03** | Form 24Q NSDL FVU Validation | Generate quarterly Form 24Q `.txt` + verify against NSDL FVU utility (incl. Feb leap/non-leap dates). | Zero `YYYY-02-30` dates, zero fake deductees/TAN/BSR, passes FVU schema validation. | GAP-013 |
| **QA-STAT-04** | Multi-State PT & MH Female Exemption | Run payroll for MH female earning ₹24,000, MH male earning ₹24,000 in Feb, KA ₹30,000, TN half-yearly. | MH female = ₹0 PT; MH male Feb = ₹300 PT; KA/TN match statutory slab schedule. | GAP-026 |
| **QA-ATT-01** | Night-Shift Biometric Cross-Midnight | Punch IN `22:00` Day 1, Punch OUT `06:30` Day 2 via `/iclock/cdata`. | Paired into ONE 8.5-hour night shift record on Day 1 (not split into 2 missed punches). | GAP-030 |
| **QA-ATT-02** | Locked Month Biometric & Matrix Guard | Lock Jan 2026 attendance; attempt biometric push, matrix cell edit & ESS regularization for Jan 15. | All 3 return HTTP `423 Locked` or route into next-month adjustment queue. | GAP-016 |
| **QA-EXIT-01** | Exit Clearance Gate & Alumni Access | Attempt `POST /offboarding/exits/:id/settle-fnf` with unreturned laptop; after valid exit, log into Alumni Portal. | Settlement blocked until IT/Asset clearance complete; ex-employee logs in cleanly to scoped `/me/lifecycle/alumni` (not `403`). | GAP-015 |
| **QA-CRON-01** | Leave Accrual & SLA Escalation Crons | Trigger `leave.periodic_accrual` twice for same period; breach a Helpdesk ticket SLA. | Exactly 1 idempotent `LeaveLedgerEntry` credit created; ticket auto-escalates and dispatches alert. | GAP-024 |
