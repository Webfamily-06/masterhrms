# PHASE 4 — HR DOCUMENTS, POLICIES & REPORTS QA REPORT (HR-06 & HR-08)

**Date:** 31 December 2026  
**Modules Covered:** `HR-06` HR Policy & Document Management, `HR-08` HR Reports & Operational Analytics  
**Test Suites Executed:**
- `server/src/tests/phase4-hr06-hr08-docs-reports.test.ts` — **17 / 17 PASS**
- `CMS/src/tests/phase4-hr06-hr08-docs-reports.test.ts` — **16 / 16 PASS**
- `tests/e2e/phase4-hr-core.spec.ts` (Tests 5, 6 on Desktop Chromium & Mobile iPhone SE) — **PASS**

## Findings Verified (14 / 14)

| Finding ID | Module | Severity | Description | Verification Status | Test Evidence |
|---|---|---|---|---|---|
| `P4-HR06-001` | HR-06 | **P0** | Employees blocked 403 downloading own Relieving Letters & HR-uploaded StoredDocuments; exited employees blocked from historical docs; renewed docs vanish from Vault | `VERIFIED` | PASS (Server: phase4-hr06-hr08 17/17 + phase4-hr01-hr07-hr09 37/37 + cross-module 12/12; CMS: 16/16; E2E: 14/14) |
| `P4-HR06-002` | HR-06 | **P1** | Employees can self-verify uploaded documents & vandalize shared company-wide policies via e-sign / re-sign audit overwrite | `VERIFIED` | PASS (Server: phase4-hr06-hr08 17/17 + cross-module 12/12; CMS: 16/16; E2E: phase4-hr-core 14/14) |
| `P4-HR06-003` | HR-06 | **P1** | Stored HTML/XSS injection, field spoofing, regex crash/ReDoS & inactive template bypass in HR Letter Generation | `VERIFIED` | PASS (Server: phase4-hr06-hr08 17/17 + cross-module 12/12; CMS: 16/16; E2E: phase4-hr-core 14/14) |
| `P4-HR06-004` | HR-06 | **P1** | Document rejection destroys [Private]/[Owner]/[SharedWith] access tags in notes & sends zero employee notification | `VERIFIED` | PASS (Server: phase4-hr06-hr08 17/17 + cross-module 12/12; CMS: 16/16; E2E: phase4-hr-core 14/14) |
| `P4-HR06-005` | HR-06 | **P1** | HR Document Vault coerces pending_verification/rejected/superseded to 'published' & skips fileUrl scheme validation | `VERIFIED` | PASS (Server: phase4-hr06-hr08 17/17 + cross-module 12/12; CMS: 16/16; E2E: phase4-hr-core 14/14) |
| `P4-HR06-006` | HR-06 | **P1** | Document Acknowledgement governance gaps: missing cross-tenant FK checks, re-ack timestamp tampering & policy version drift | `VERIFIED` | PASS (Server: phase4-hr06-hr08 17/17 + cross-module 12/12; CMS: 16/16; E2E: phase4-hr-core 14/14) |
| `P4-HR06-007` | HR-06 | **P1** | Document Expiry cron infinite duplicate alerts on company-wide docs + local-TZ + ComplianceService marking draft/pending_signature as COMPLIANT | `VERIFIED` | PASS (Server: phase4-hr06-hr08 17/17 + cross-module 12/12; CMS: 16/16; E2E: phase4-hr-core 14/14) |
| `P4-HR08-001` | HR-08 | **P0** | Smart Reports CSV/JSON export missing credentials:'include' -> 401 + CustomReportBuilderPanel auth headers + scheduled dispatch ignores :id | `VERIFIED` | PASS (Server: phase4-hr06-hr08 17/17 + cross-module 12/12; CMS: 16/16; E2E: phase4-hr-core 14/14) |
| `P4-HR08-002` | HR-08 | **P1** | Attendance Report hardcoded fake KPIs ('25 Days','+20.01%','8.0 hrs'), broken uppercase status filter & 100-row truncation | `VERIFIED` | PASS (Server: phase4-hr06-hr08 17/17 + cross-module 12/12; CMS: 16/16; E2E: phase4-hr-core 14/14) |
| `P4-HR08-003` | HR-08 | **P1** | Headcount Report dead /employee-details 404 link, broken 'internship' filter & 200-row truncation | `VERIFIED` | PASS (Server: phase4-hr06-hr08 17/17 + cross-module 12/12; CMS: 16/16; E2E: phase4-hr-core 14/14) |
| `P4-HR08-004` | HR-08 | **P1** | Payroll Report fake budget cap, synthetic earnings split, ₹0 Payslip Passport breakdown & unmasked PII on GET /api/payroll/payslips | `VERIFIED` | PASS (Server: phase4-hr06-hr08 17/17 + cross-module 12/12; CMS: 16/16; E2E: phase4-hr-core 14/14) |
| `P4-HR08-005` | HR-08 | **P1** | Smart Reports backend data corruption (basicSalary=net, [object Object] designation), silent 50/200/500 truncation & manager scope leak | `VERIFIED` | PASS (Server: phase4-hr06-hr08 17/17 + cross-module 12/12; CMS: 16/16; E2E: phase4-hr-core 14/14) |
| `P4-HR08-006` | HR-08 | **P1** | HR Dashboard wrong PayrollRun period columns (month/year vs periodMonth/periodYear), 100-row leave truncation & published payroll reopen | `VERIFIED` | PASS (Server: phase4-hr06-hr08 17/17 + cross-module 12/12; CMS: 16/16; E2E: phase4-hr-core 14/14) |
| `P4-HR08-007` | HR-08 | **P2** | Leave & Attrition report silent truncation, cancelled KPI omission & unsanitized client CSV formula injection across all HR report exports | `VERIFIED` | PASS (Server: phase4-hr06-hr08 17/17 + cross-module 12/12; CMS: 16/16; E2E: phase4-hr-core 14/14) |

## Key Behavioral Proof Points
- **Relieving Letter & Exited Employee Doc Access (`P4-HR06-001`):** `GET /api/documents/:id/stream` authorizes owning employees via linked `CompanyDocument.employeeId`; `me-documents.routes.ts` permits read-only `GET` historical access for `terminated` employees (mutations stay `403`) and exposes `pending_verification` renewed documents in the Vault.
- **XSS, Policy Vandalism & Tag Integrity (`P4-HR06-002..007`):** Letter generation HTML-escapes all tokens, stops `customData` spoofing, eliminates dynamic regex ReDoS, and blocks inactive templates (`409`); employee uploads default to `pending_verification`; shared policies reject e-sign overwrite; document rejection preserves `[Private]`/`[Owner]` tags and sends employee notifications; expiry cron uses UTC + idempotency keys; `draft`/`pending_signature` docs never score `COMPLIANT`.
- **Authenticated, Honest & Safe HR Reports (`P4-HR08-001..007`):** Smart Reports & Custom Report exports send `credentials: "include"` + auth headers; scheduled dispatch filters strictly by `:id`; Attendance/Headcount/Payroll/Leave/Attrition reports eliminate fabricated KPIs/budget caps/404 links/truncation; `GET /api/payroll/payslips` masks PII; HR Dashboard uses `periodMonth`/`periodYear` & blocks reopening published runs (`409`); all 7 CSV exporters neutralize formula injection (`^[=+\-@\t\r]`).
