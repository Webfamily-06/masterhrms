# PHASE 3 — COMPANY ADMIN PORTAL GAP ANALYSIS REPORT

**Date:** 31 December 2026  
**Phase:** Phase 3 — Company Admin Portal (`CA-01` through `CA-22`)  
**Discovery Baseline:** Branch `main` (Commit `295a5181` + verified Phase 2 local working copy; zero Git/DB/env/deployment modifications)

---

## 1. Empirical Discovery Inventory Summary

| Platform Surface | Authoritative Discovered Count | Source Inventory |
|---|---:|---|
| **Company Admin Modules** | **`22`** (`CA-01`–`CA-22`) | `PHASE3_COMPANY_ADMIN_MODULE_INVENTORY.csv` |
| **Company-Admin Accessible Frontend Routes** | **`480`** (`20` `/tenant/*`, `232` `/hr/*`, `228` workspace routes out of `711` total CMS pages) | `PHASE3_FRONTEND_ROUTE_INVENTORY.csv` |
| **Backend Route Files & Mounted Handlers** | **`196` route files / `3,790` handler definitions / `278` mounts** | `PHASE3_BACKEND_API_MAPPING.csv` |
| **Prisma Database Models** | **`464` total (`398` directly tenant-scoped; `0` DDL required for Phase 3)** | `PHASE3_DATABASE_DEPENDENCY_MAPPING.csv` |
| **Discovered RBAC Permission Codes** | **`506`** | `PHASE3_RBAC_PERMISSION_MAPPING.csv` |
| **Mobile Screens & Shared API Calls** | **`124` screens / `15` service modules / `235` verified literal API calls (`0` unmounted)** | `PHASE3_MOBILE_INTEGRATION_MAPPING.csv` |

---

## 2. Deduplicated Findings Summary (`67` Tracked Items)

| Category | Total | P0 Critical | P1 High | P2 Medium | Notes |
|---|---:|---:|---:|---:|---|
| **Code-Executable Phase 3 Findings** | **`62`** | **`21`** | **`36`** | **`5`** | Zero production DDL required; all remediable via code + tests |
| **Carried-Forward Non-Code / DB / External Gates** | **`5`** | **`1`** | **`2`** | **`2`** | Preserved honestly in `PHASE3_PENDING_DEPENDENCIES.md` |
| **Total Tracked in `PHASE3_MASTER_FIX_TRACKING.csv`** | **`67`** | **`22`** | **`38`** | **`7`** | 100% unique IDs (`P3-CA01-001`..`P3-CA22-004`, `P3-DEP-001`..`005`) |

---

## 3. Headline P0 Critical Gaps Across `CA-01`–`CA-22`

1. **Secret & Credential Exposures:**
   - `P3-CA06-001`: Plaintext SMTP/Slack/Telegram/Twilio/Zoom/ClickUp/Asana/Wrike secrets persisted unencrypted in `Setting.valueJson` & leaked via `GET /api/workspace/system-settings` + SMTP/S3 SSRF.
   - `P3-CA07-001`: Plaintext WhatsApp `apiKey` readable by regular employees via `GET /api/cms/pages/system-whatsapp-alerts-*` + SMTP SSRF in `hr-mail-templates.routes.ts`.
   - `P3-CA21-001`: Plaintext Tenant AI API keys (`openaiKey`/`geminiKey`/`claudeKey`/`groqKey`) readable by regular employees via `CmsPage` + masked-key overwrite in `ai.routes.ts`.
2. **Broken Runtime / Payment / Webhook / Credential Workflows:**
   - `P3-CA03-001`: `invites-tab.tsx` Reset Credentials sends `{ password }` vs backend `{ newPassword }`, permanently locking users out with an unknown server-generated password.
   - `P3-CA05-001` & `P3-CA05-002`: Add-on cross-order `/subscribe` bypass, `/verify-payment` invoice mismatch bypass, unbounded free `/install`, infinite 14-day `/trial` reset, and synthetic local `order_*` Razorpay order IDs.
   - `P3-CA08-001`: Live `TENANT_CONTEXT_REQUIRED` runtime crash across ALL `webdav.routes.ts` & `tenant-productivity-oauth.routes.ts` routes and OAuth callbacks.
   - `P3-CA08-003`: Broken inbound connector webhook (`requireAuth` blocks external senders + masked `"••••••••••••••••"` HMAC verification bypass).
   - `P3-CA11-002`: `forms/page.tsx` sends `{ responses }` vs `forms.routes.ts` `{ answers }` (saving zero field answers) + employee spoofing + XSS.
3. **Authorization, IDOR, SSRF, XSS & Sensitive HR PII Leaks:**
   - `P3-CA08-002`: Biometric raw TCP SSRF port scanner (`probe`/`ping`/`sync-now`), unauthenticated `?SN=` ADMS punch forgery & IP hijack, read-only `hrm.biometric.view` granting full writes.
   - `P3-CA09-001`: `GET /api/v1/shared/audit-trail` zero RBAC — dumps tenant `AuditLog` diffs to any employee.
   - `P3-CA11-001` & `P3-CA11-003`: Zero RBAC + cross-entity IDOR on `custom-fields.routes.ts`; `allowReads: true` leaking E-Signature envelopes, Form submissions, statutory records & workflow logs; fake SHA-256 verification.
   - `P3-CA12-001`: Stored XSS on inline HTML/SVG file streaming (`files.routes.ts`) + missing path-root containment.
   - `P3-CA17-001`, `P3-CA18-001`, `P3-CA19-001`, `P3-CA21-002`, `P3-CA21-003`: Unmasked Employee `salary`/`pan`/`aadhaar`/`bankAccount`/`bankIfsc` PII dumps and IDORs across `expenses.routes.ts` (OCR), `recruitment.routes.ts`, `training.routes.ts`, `documents.routes.ts` (signing + `uploadedById === null` stream bypass), and completely unguarded `ai-business-advisor.routes.ts`.
4. **Mobile Company Admin Security & Persistence (`CA-22`):**
   - `P3-CA22-001`: Unprotected mobile admin modal sheets (`/sheets/company-setup`, `/sheets/add-employee`, `/sheets/bank-top-up`, `/sheets/approval-confirm?kind=payroll`) & `/talento/attendance-status` bypassing root `_layout.tsx` guard + custom non-HR role escalation in `utils/roles.ts`.
   - `P3-CA22-002`: `company-setup.tsx` non-persisting Steps 1/3/5/6 & swallowed Step 2 error + broken `PUT /api/v1/company-profile` schema contract in `talento/[section].tsx`.

---

## 4. Recommended Module Execution Order (Zero-Overlap 5-Cluster Plan)

1. **Cluster A (`CA-01`–`CA-04` + `workspace.routes.ts`):** Tenant Dashboard, Shell/RBAC Parity, Onboarding, Company Profile, Users/Invites, Roles, Guardrails, Login History & System Settings Secret Encryption.
2. **Cluster B (`CA-05`–`CA-07` + `cms.routes.ts`):** Billing, Add-ons, Settings, Domains, SAML SSO, File Security, Ban IP, Backup/Restore, Comms, WhatsApp Alerts & SMS Gateway.
3. **Cluster C (`CA-08`–`CA-12` + `platform-foundation.routes.ts`):** WebDAV, Productivity OAuth, Biometrics, Integration Webhooks, Public API, Audit Trail, Support/KB/Helpdesk, Workflows/Forms/Custom Fields/E-Signature, Files & Collaboration.
4. **Cluster D (`CA-13`–`CA-21` + `paydesk-payroll.routes.ts`):** Organization, Certificate Studio, Employees/Offboarding, Attendance, Leave, Payroll, Expenses, Recruitment, Performance/OKR/LMS, Assets, Documents, Smart Dashboard/Reports & AI Config/Advisor.
5. **Cluster E (`CA-22`):** Mobile Company Admin RBAC Guards, Company Setup Persistence, Schema/Query Parity, Synthetic Metric Removal & Mobile Verification Suite.
