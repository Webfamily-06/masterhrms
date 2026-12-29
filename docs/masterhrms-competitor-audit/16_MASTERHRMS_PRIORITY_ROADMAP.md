# 16 — MASTERHRMS PRIORITY TRANSFORMATION ROADMAP

> **Strategic Goal:** Transform MasterHRMS from a feature-rich but partially unhardened HRMS+ERP monolith into a **production-hardened, statutory-compliant, enterprise-grade Indian & Global HRMS SaaS platform** competing head-to-head with Keka, greytHR, Darwinbox, Zoho People, Rippling, and HiBob.

---

## 1. Gap Distribution Overview (76 Deduplicated Findings in `MASTER_GAP_REGISTER.csv`)

| Priority | Definition | Finding Count | Target Horizon |
| :---: | --- | ---: | --- |
| **P0** | Critical security, multi-tenant isolation, financial/data integrity, or Indian statutory filing blocker | **16** | **Sprint 0–1 (Weeks 1–3)** — *Immediate Freeze/Fix* |
| **P1** | Major missing HRMS functionality, statutory accuracy gap, broken workflow, or core UX/A11y violation | **28** | **Phase 2 (Weeks 4–10)** — *Commercial Launch Ready* |
| **P2** | Important operational, automation, scalability, architecture cleanup, or enterprise differentiator | **22** | **Phase 3 (Weeks 11–18)** — *Enterprise Parity* |
| **P3** | Polish, minor contract bugs, DX cleanup, and secondary enhancements | **10** | **Phase 4 (Weeks 19–22)** — *Best-in-Class Craft* |
| **Total** | — | **76** | — |

---

## 2. Recommended Phased Execution Sequence

```mermaid
flowchart LR
    W0["Wave 0 (Wk 1): P0 Security Hotfixes (GAP-001, 003-009, 016)"] --> W1["Wave 1 (Wk 2-3): P0 Data/Payroll/Statutory Fixes (GAP-002, 010-015)"]
    W1 --> W2["Wave 2 (Wk 4-7): Pan-India Compliance, Onboarding & Crons (GAP-017-036)"]
    W2 --> W3["Wave 3 (Wk 8-10): UI/UX 44px/16px, i18n, Suite Switcher & Integrations (GAP-037-044)"]
    W3 --> W4["Wave 4 (Wk 11-18): Enterprise WFM, SCORM, Reports, DSAR & Cleanup (GAP-045-066)"]
    W4 --> W5["Wave 5 (Wk 19-22): Polish, Contract Hardening & P3 Backlog (GAP-067-076)"]
```

### Wave 0 — Immediate Security & Isolation Lockdown (Week 1)
- **Fix Today (Zero-Risk Hotfixes):** `GAP-001` (remove raw OTP/reset URL `console.log`), `GAP-005` (lock down `reveal-salary` FLS/RBAC), `GAP-006` (document stream ownership check), `GAP-007` (cross-tenant `offer/approve` `tenantId`), `GAP-008` (expense/trip IDOR), `GAP-009` (POSH ICC-only confidentiality).
- **Access Control Lockdown:** `GAP-003` & `GAP-004` (remove client-supplied `dataScope`, enforce `requirePermission` + `canAccessRecord` on `hr/employees`), `GAP-016` (add `assertMonthUnlocked` to biometric, matrix & ESS regularization), `GAP-018` & `GAP-019` (OTP TTL/purpose, Turnstile, rate limit, unified password policy).

### Wave 1 — Financial Integrity, Statutory Filing & Encryption (Weeks 2–3)
- **Stop Financial Corruption:** `GAP-010` (resolve **12× Annual CTC vs Monthly Salary** unit mismatch across DB/Create/Payroll/Conversion), `GAP-011` (block deleting/reopening paid payroll runs without reversal + fix expense double-pay).
- **Close Exit & Privacy Blockers:** `GAP-015` (enforce exit clearances + create `FnfSettlement` + fix Alumni Portal `403` deadlock), `GAP-002` (AES-256-GCM field encryption for Aadhaar/PAN/UAN/Bank Account + masking key expansion).
- **Fix Indian Statutory Filing:** `GAP-012` (TDS surcharge, verified proofs only, HRA 12× fix), `GAP-014` (ESI 6-month lock, real SHA-256 hash, remove 20-row truncation & leaked strings), `GAP-013` (real NSDL Form 24Q FVU formatter + TRACES Form 16 Part A merger — start in Wk 2, complete in Wk 5).

### Wave 2 — Core HRMS Workflows, Automation Crons & Pan-India Compliance (Weeks 4–7)
- **Multi-Tenant & Org Foundation:** `GAP-021` (replace `rawPrisma || proxiedPrisma` with `getTenantDb(req)`), `GAP-020` (stop `CompanyProfile` field nulling + SVG sanitize), `GAP-022` (Legal Entities/Positions/CostCentres UI + `PayrollRun.establishmentId`).
- **Automated Engines:** `GAP-023` (unify `WorkflowDefinition` approval engine), `GAP-024` (register 6 missing crons: Leave Accrual, Year-End Carry-Forward, Attendance Automation, LMS Cert Expiry, Helpdesk SLA, Scheduled Reports).
- **Statutory & Payroll Depth:** `GAP-025` (effective-dated rule lookups), `GAP-026` (all Indian State PT/LWF + Bonus Act 1965), `GAP-027` (CLRA Forms XII–XXV), `GAP-028` & `GAP-029` (F&F live tables + maker-checker + Orchestrator auto-loaders).
- **Talent & Attendance Accuracy:** `GAP-030` (biometric cross-midnight shift pairing), `GAP-031` (fix `SmartAttendancePunch.attendanceId` + real face recognition), `GAP-032` & `GAP-033` (real preboarding/resume uploads + single atomic candidate conversion), `GAP-034` & `GAP-035` (ESS change-request queue + Education/Experience models), `GAP-036` (fix PIP HTTP 400).
- **Growth Funnel:** `GAP-017` (configurable Self-Service Trial Signup with OTP + Turnstile + sample data toggle).

### Wave 3 — UI/UX Standards, Vernacular i18n & Live Integrations (Weeks 8–10)
- **Design System & IA:** `GAP-042` (enforce 44px/16px primitives, `FormField`, async `SearchableCombobox`), `GAP-044` (Top-Bar Suite Switcher + promoted HR Expenses/Roster/Onboarding/Exit menus), `GAP-043` (fix OCR UI, Dashboard charts, Notification drawer, Activity Log, Attendance Report).
- **India Localization:** `GAP-037` (full English / Tamil / Hindi `i18next` across Web ESS, Mobile & Payslips).
- **Live Integrations:** `GAP-038` (real MSG91/Twilio/Fast2SMS DLT carrier HTTP), `GAP-039` (Aadhaar eSign / ESP integration into Offer/Contract/Exit letters), `GAP-040` (live `mhr_live_*` Public API resource routes, SAML 2.0 ACS, Naukri/LinkedIn feeds, Tally/Zoho Books push).
- **Validation Hardening:** `GAP-041` (shared Zod version, UIDAI Verhoeff check, DOB 18+ alignment, bulk-import validation).

### Wave 4 — Enterprise Differentiators & Architecture Cleanup (Weeks 11–18)
- **Workforce & Talent Depth:** `GAP-045`–`GAP-056` (Shift rotation + 2nd/4th Sat, geo/IP enforcement, Leave clubbing + RH quotas, Subdepartments/JobGrade bands, Resume Parsing, KRA module, SCORM zip hosting, Asset Transfer/Recovery/WDV, Helpdesk SLA/CSAT, Exit Manager approval & rehire alert, Dynamic Custom Report Builder, Backdated Arrears).
- **Security, Governance & Cleanup:** `GAP-057`–`GAP-066` (`/super/roles` DB templates, multi-role users, JSON-LD XSS & DSAR privacy, Redis distributed security state & serverless worker runner, API pagination enforcement, Dialog/Drawer split, consolidate duplicate engines & delete 27 dead pages, expand Playwright E2E + statutory tax tests).

### Wave 5 — Polish & Craft (Weeks 19–22)
- Execute `GAP-067`–`GAP-076` (DatePicker wrapper, 150ms button transitions, LeaveType switches, onboarding draft autosave, remove hardcoded demo/mock text, mobile TZ fixes, unified certificate verify, RBAC naming cleanup).
