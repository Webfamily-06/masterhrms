# 03 — DATABASE SCHEMA & BACKEND API INVENTORY

> **Source of Truth:** `server/prisma/schema.prisma` (11,160 lines) and `server/src/index.ts` + `server/src/routes/*.ts` + `server/src/modules/**/*.routes.ts`.

---

## 1. Database Architecture Summary (PostgreSQL + Prisma 5.19.1)

| Database Metric | Verified Count | Architectural Assessment |
| --- | ---: | --- |
| **Total Prisma Models** | **448** | Unified multi-suite schema spanning Core SaaS/Tenancy, HRMS, Indian Payroll & Statutory, ATS/Preboarding, LMS, OKR/Performance, Assets, Helpdesk, Hybrid Mail, Chat/Calls, Calendar, Projects, CRM, POS/Inventory, Double-Entry Accounting, and Industry Verticals. |
| **Total Prisma Enums** | **9** | Very low enum usage (`AppRole`, `EmploymentType`, `EmployeeStatus`, `AttendanceStatus`, `LeaveStatus`, `PayrollStatus`, `CommerceOrderStatus`, `CommerceFulfillmentStatus`, `SettingScope`); most status/type columns across the remaining ~435 models use unconstrained `String` columns rather than DB-enforced enums. |
| **Persisted Database Columns** | **6,288** | Deduplicated scalar, enum, `Decimal`, `DateTime`, `Boolean`, and `Json` columns (excludes `1,570` virtual Prisma relation properties). |
| **Directly Tenant-Scoped Models** | **383** (85.5%) | Carry `tenantId` (or `organizationId`/`companyId`) for direct row-level tenant isolation via `getTenantDb(req)` / Prisma client extensions. |
| **Global or Child-Join Models (No `tenantId`)** | **65** (14.5%) | Includes platform tables (`User`, `Tenant`, `SubscriptionPlan`, `Addon`, `Permission`, `StateUTMaster`) **plus** sensitive child HR/Finance line-item tables (`EmployeeSalaryItem`, `SalaryStructureItem`, `TaxDeclarationProof`, `FbpDeclarationItem`, `AssetAssignment`, `ExitChecklistItem`, `BankDisbursementItem`, `HelpdeskComment`, `WorkflowStep`). |

### All 9 Prisma Enums

| Enum Name | Value Count | Allowed Values |
| --- | ---: | --- |
| `AppRole` | 4 | `super_admin`, `hr_admin`, `manager`, `employee` |
| `EmploymentType` | 5 | `full_time`, `part_time`, `contract`, `intern`, `fixed_term` |
| `EmployeeStatus` | 4 | `active`, `on_leave`, `terminated`, `inactive` |
| `AttendanceStatus` | 5 | `present`, `absent`, `half_day`, `late`, `on_leave` |
| `LeaveStatus` | 4 | `pending`, `approved`, `rejected`, `cancelled` |
| `PayrollStatus` | 4 | `draft`, `processing`, `completed`, `paid` |
| `CommerceOrderStatus` | 6 | `DRAFT`, `PENDING_PAYMENT`, `PAID`, `FAILED`, `CANCELLED`, `EXPIRED` |
| `CommerceFulfillmentStatus` | 4 | `UNFULFILLED`, `FULFILLED`, `FAILED`, `REVERSED` |
| `SettingScope` | 3 | `PLATFORM`, `TENANT`, `USER` |

---

## 2. Backend API Inventory Summary (Express 4.19.2 + Next.js Route Handlers)

| API Metric | Verified Count | Notes |
| --- | ---: | --- |
| **Express Route Module Files** | **192** | `183` in `server/src/routes/*.ts` + `9` in `server/src/modules/**/*.routes.ts`. |
| **Mounted Express Route Modules** | **191** | **1 orphaned module:** `server/src/routes/google-leads.routes.ts` (2 handlers) is never mounted in `server/src/index.ts`. |
| **Canonical Mounted Express Endpoints** | **3,656** | `GET: 1,422` · `POST: 1,404` · `PUT: 362` · `DELETE: 303` · `PATCH: 159` · `ALL: 6` (deduplicated across `/api/*` and `/api/v1/*` mount aliases; includes `16` direct OAuth/health handlers in `server/src/index.ts`). |
| **Auth-Protected Express Endpoints** | **3,415** (93.4% of module endpoints) | Protected via `requireAuth`, `requireSuperAdmin`, `authenticateApiKey`, `verifyScimAuth`, or portal session guards. |
| **Granular RBAC-Guarded Endpoints** | **1,165** (31.9%) | Explicitly enforce `requirePermission`, `requireHrOrAdmin`, `requireWorkspaceAdmin`, `resolveDataScope`, or domain RBAC guards; remaining authenticated routes rely on tenant-scoped self-service checks or basic `requireAuth`. |
| **Public / Webhook / Handshake Endpoints** | **213** | Health/readiness probes, PQC handshake, login/forgot-password/OAuth callbacks, public career postings, public preboarding token portal, Razorpay/WhatsApp/Zoom webhooks, and ZKTeco `/iclock` ADMS endpoints. |
| **Server-Side Zod Object Schemas** | **39** (`74` total `z.*` definitions) | Concentrated in `server/src/schemas/` and newer Phase 1–3 routes; many legacy CRUD routes validate `req.body` manually without Zod schemas. |

---

## 3. Complete Express Route Modules Inventory (192 Files)

| # | Route File | LOC | Total Handlers | GET | POST | PUT | PATCH | DELETE | Mounted Prefix(es) | Auth | Granular RBAC |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | :---: | :---: |
| 1 | `server/src/modules/activity-logs/activity-logs.routes.ts` | 102 | **4** | 4 | 0 | 0 | 0 | 0 | `/api/v1/activity-logs, /api/activity-logs` | Yes | Yes |
| 2 | `server/src/modules/backup-restore/backup-restore.routes.ts` | 779 | **14** | 4 | 8 | 1 | 0 | 1 | `/api/v1/backup-restore, /api/backup-restore` | Yes | Auth-Only/Public |
| 3 | `server/src/modules/internal-reminders/internal-reminders.routes.ts` | 228 | **9** | 1 | 3 | 2 | 2 | 1 | `/api/v1/reminders, /api/reminders, /api/v1/internal-reminders, /api/internal-reminders` | Yes | Auth-Only/Public |
| 4 | `server/src/modules/notice-board/notice-board.routes.ts` | 162 | **13** | 5 | 4 | 2 | 0 | 2 | `/api/v1/notice-board, /api/notice-board` | Yes | Yes |
| 5 | `server/src/modules/outbound-webhooks/outbound-webhooks.routes.ts` | 314 | **18** | 7 | 7 | 2 | 1 | 1 | `/api/v1/addons/webhook, /api/addons/webhook, /api/v1/webhook, /api/v1/outbound-webhooks, /api/outbound-webhooks` | Yes | Yes |
| 6 | `server/src/modules/public-api/public-api.routes.ts` | 390 | **17** | 7 | 7 | 2 | 0 | 1 | `/api/v1/public-api, /api/public-api` | Yes | Yes |
| 7 | `server/src/modules/sms-gateway/sms-gateway.routes.ts` | 446 | **15** | 4 | 8 | 2 | 1 | 0 | `/api/v1/sms-gateway, /api/sms-gateway` | Yes | Yes |
| 8 | `server/src/modules/two-factor-auth/two-factor.routes.ts` | 184 | **6** | 1 | 5 | 0 | 0 | 0 | `/api/v1/two-factor-auth, /api/two-factor-auth` | Yes | Auth-Only/Public |
| 9 | `server/src/routes/accounting.routes.ts` | 2515 | **40** | 18 | 19 | 2 | 0 | 1 | `/api/accounting` | Yes | Yes |
| 10 | `server/src/routes/addons.routes.ts` | 2210 | **18** | 5 | 11 | 1 | 1 | 0 | `/api/addons` | Yes | Auth-Only/Public |
| 11 | `server/src/routes/adjustments.routes.ts` | 370 | **4** | 2 | 1 | 0 | 0 | 1 | `/api/adjustments` | Yes | Yes |
| 12 | `server/src/routes/ai-assistant.routes.ts` | 181 | **12** | 8 | 2 | 2 | 0 | 0 | `/api/v1/addons/ai-assistant, /api/addons/ai-assistant` | Yes | Yes |
| 13 | `server/src/routes/ai-business-advisor.routes.ts` | 104 | **7** | 2 | 5 | 0 | 0 | 0 | `/api/ai-business-advisor` | Yes | Yes |
| 14 | `server/src/routes/ai-document.routes.ts` | 320 | **24** | 9 | 6 | 5 | 0 | 4 | `/api/v1/addons/ai-document, /api/addons/ai-document` | Yes | Yes |
| 15 | `server/src/routes/ai.routes.ts` | 1387 | **28** | 11 | 13 | 2 | 0 | 2 | `/api/ai` | Yes | Yes |
| 16 | `server/src/routes/alerts.routes.ts` | 539 | **13** | 4 | 9 | 0 | 0 | 0 | `/api/alerts` | Yes | Yes |
| 17 | `server/src/routes/alumni-lms.routes.ts` | 548 | **28** | 12 | 9 | 2 | 2 | 3 | `Sub-router mounted via parent foundation/ESS router` | Yes | Yes |
| 18 | `server/src/routes/announcements.routes.ts` | 1322 | **14** | 5 | 5 | 2 | 0 | 2 | `/api/announcements` | Yes | Yes |
| 19 | `server/src/routes/app-config.routes.ts` | 280 | **1** | 1 | 0 | 0 | 0 | 0 | `/api/v1/public, /api/public, /api` | Public/Webhook | Auth-Only/Public |
| 20 | `server/src/routes/appraisal-cycles.routes.ts` | 918 | **16** | 4 | 12 | 0 | 0 | 0 | `/api/hr/appraisals, /api/v1/hr/appraisals, /api/me/appraisals, /api/v1/me/appraisals` | Yes | Yes |
| 21 | `server/src/routes/assets.routes.ts` | 1280 | **24** | 10 | 9 | 2 | 0 | 3 | `/api/addons/assets, /api/assets` | Yes | Yes |
| 22 | `server/src/routes/attendance-verification.routes.ts` | 365 | **15** | 4 | 7 | 0 | 0 | 4 | `/api/attendance-verification, /api/v1/attendance-verification` | Yes | Yes |
| 23 | `server/src/routes/attendance.routes.ts` | 1147 | **11** | 4 | 7 | 0 | 0 | 0 | `/api/attendance` | Yes | Auth-Only/Public |
| 24 | `server/src/routes/auth.routes.ts` | 4710 | **47** | 12 | 30 | 2 | 0 | 3 | `/api/auth, /api/v1/auth` | Yes | Yes |
| 25 | `server/src/routes/awards.routes.ts` | 1113 | **22** | 9 | 10 | 2 | 0 | 1 | `/api/hr/awards, /api/v1/hr/awards, /api/awards, /api/v1/awards, /api/hr/lifecycle/awards, /api/v1/hr/lifecycle/awards` | Yes | Auth-Only/Public |
| 26 | `server/src/routes/bank-disbursement.routes.ts` | 419 | **12** | 5 | 7 | 0 | 0 | 0 | `/api/payroll/disbursement` | Yes | Yes |
| 27 | `server/src/routes/batches.routes.ts` | 315 | **5** | 2 | 1 | 1 | 0 | 1 | `/api/batches, /api/v1/batches` | Yes | Yes |
| 28 | `server/src/routes/benefits-admin.routes.ts` | 496 | **7** | 2 | 5 | 0 | 0 | 0 | `/api/hr/benefits, /api/v1/hr/benefits, /api/me/benefits, /api/v1/me/benefits` | Yes | Auth-Only/Public |
| 29 | `server/src/routes/billing.routes.ts` | 1895 | **17** | 6 | 11 | 0 | 0 | 0 | `/api/billing` | Yes | Yes |
| 30 | `server/src/routes/biometric.routes.ts` | 2784 | **31** | 9 | 15 | 2 | 0 | 2 | `/api/biometric, /api/public/biometric, /iclock` | Yes | Yes |
| 31 | `server/src/routes/budgets.routes.ts` | 219 | **5** | 2 | 1 | 1 | 0 | 1 | `/api/budgets` | Yes | Yes |
| 32 | `server/src/routes/calendar.routes.ts` | 5377 | **47** | 18 | 20 | 4 | 0 | 4 | `/api/calendar` | Yes | Yes |
| 33 | `server/src/routes/call.routes.ts` | 2094 | **16** | 4 | 12 | 0 | 0 | 0 | `/api/calls, /api/v1/calls` | Yes | Auth-Only/Public |
| 34 | `server/src/routes/campaigns.routes.ts` | 271 | **5** | 1 | 1 | 1 | 1 | 1 | `/api/campaigns` | Yes | Auth-Only/Public |
| 35 | `server/src/routes/certificate-studio.routes.ts` | 518 | **24** | 11 | 11 | 1 | 0 | 1 | `/api/certificate-studio, /api/v1/certificate-studio` | Yes | Yes |
| 36 | `server/src/routes/chat-extensions.routes.ts` | 1284 | **16** | 6 | 6 | 0 | 1 | 3 | `/api/chat` | Yes | Auth-Only/Public |
| 37 | `server/src/routes/chat.routes.ts` | 6428 | **74** | 27 | 36 | 0 | 5 | 6 | `/api/chat` | Yes | Auth-Only/Public |
| 38 | `server/src/routes/client.routes.ts` | 400 | **7** | 4 | 3 | 0 | 0 | 0 | `/api/client` | Yes | Auth-Only/Public |
| 39 | `server/src/routes/clra-management.routes.ts` | 278 | **4** | 1 | 3 | 0 | 0 | 0 | `/api/hr/clra, /api/v1/hr/clra` | Yes | Auth-Only/Public |
| 40 | `server/src/routes/cms.routes.ts` | 2522 | **40** | 13 | 7 | 7 | 6 | 7 | `/api/cms` | Yes | Auth-Only/Public |
| 41 | `server/src/routes/commerce.routes.ts` | 1059 | **20** | 6 | 14 | 0 | 0 | 0 | `/api/commerce` | Yes | Auth-Only/Public |
| 42 | `server/src/routes/common-flows.routes.ts` | 457 | **9** | 5 | 2 | 1 | 1 | 0 | `/api/v1/public, /api/public, /api/v1/common, /api/common, /api/v1/super/version-policy, /api/super/version-policy, /api/v1/super/bug-reports, /api/super/bug-reports` | Yes | Yes |
| 43 | `server/src/routes/company-profile.routes.ts` | 303 | **8** | 6 | 0 | 2 | 0 | 0 | `/api/v1/company-profile, /api/company-profile` | Yes | Auth-Only/Public |
| 44 | `server/src/routes/compensation-planning.routes.ts` | 911 | **12** | 4 | 7 | 1 | 0 | 0 | `/api/hr/compensation, /api/v1/hr/compensation, /api/me/compensation, /api/v1/me/compensation` | Yes | Yes |
| 45 | `server/src/routes/compliance-control.routes.ts` | 633 | **11** | 4 | 6 | 1 | 0 | 0 | `Sub-router mounted via parent foundation/ESS router` | Yes | Yes |
| 46 | `server/src/routes/compliance.routes.ts` | 765 | **9** | 9 | 0 | 0 | 0 | 0 | `/api/compliance` | Yes | Yes |
| 47 | `server/src/routes/contract-billing.routes.ts` | 525 | **11** | 6 | 3 | 1 | 1 | 0 | `/api/staffing, /api/payroll/billing` | Yes | Auth-Only/Public |
| 48 | `server/src/routes/crm.routes.ts` | 3216 | **50** | 18 | 17 | 6 | 2 | 7 | `/api/crm` | Yes | Yes |
| 49 | `server/src/routes/custom-fields.routes.ts` | 240 | **6** | 2 | 2 | 1 | 0 | 1 | `/api/custom-fields` | Yes | Auth-Only/Public |
| 50 | `server/src/routes/customers.routes.ts` | 435 | **8** | 4 | 2 | 1 | 0 | 1 | `/api/customers` | Yes | Yes |
| 51 | `server/src/routes/dashboard.routes.ts` | 2841 | **19** | 17 | 2 | 0 | 0 | 0 | `/api/dashboard, /api/v1/dashboard` | Yes | Yes |
| 52 | `server/src/routes/docs.routes.ts` | 952 | **2** | 1 | 1 | 0 | 0 | 0 | `/api/docs` | Yes | Yes |
| 53 | `server/src/routes/document-types.routes.ts` | 295 | **5** | 1 | 2 | 1 | 0 | 1 | `/api/document-types, /api/v1/document-types` | Yes | Yes |
| 54 | `server/src/routes/documents.routes.ts` | 1010 | **16** | 7 | 6 | 1 | 0 | 2 | `/api/documents` | Yes | Auth-Only/Public |
| 55 | `server/src/routes/ecommerce.routes.ts` | 272 | **7** | 1 | 6 | 0 | 0 | 0 | `/api/ecommerce` | Yes | Yes |
| 56 | `server/src/routes/email.routes.ts` | 173 | **2** | 1 | 1 | 0 | 0 | 0 | `/api/email` | Yes | Auth-Only/Public |
| 57 | `server/src/routes/employee-self-service.routes.ts` | 3862 | **64** | 38 | 22 | 3 | 0 | 1 | `/api/v1/me, /api/me` | Yes | Auth-Only/Public |
| 58 | `server/src/routes/employees.routes.ts` | 1371 | **15** | 5 | 5 | 2 | 1 | 2 | `/api/employees, /api/v1/employees, /api/hr/employees, /api/v1/hr/employees` | Yes | Yes |
| 59 | `server/src/routes/engagement-suite.routes.ts` | 1022 | **17** | 4 | 10 | 0 | 2 | 1 | `/api/hr/engagement, /api/v1/hr/engagement, /api/me/engagement, /api/v1/me/engagement` | Yes | Auth-Only/Public |
| 60 | `server/src/routes/esignature.routes.ts` | 302 | **9** | 3 | 6 | 0 | 0 | 0 | `/api/esignature, /api/v1/esignature` | Yes | Yes |
| 61 | `server/src/routes/exit-intelligence.routes.ts` | 231 | **3** | 1 | 1 | 0 | 1 | 0 | `/api/hr/exit-intelligence, /api/v1/hr/exit-intelligence` | Yes | Auth-Only/Public |
| 62 | `server/src/routes/expenses.routes.ts` | 1050 | **23** | 5 | 9 | 7 | 0 | 2 | `/api/expenses` | Yes | Yes |
| 63 | `server/src/routes/fbp.routes.ts` | 242 | **7** | 5 | 1 | 0 | 1 | 0 | `/api/fbp` | Yes | Yes |
| 64 | `server/src/routes/feedback.routes.ts` | 124 | **5** | 3 | 1 | 1 | 0 | 0 | `/api/feedback, /api/v1/feedback` | Yes | Auth-Only/Public |
| 65 | `server/src/routes/field-operations.routes.ts` | 688 | **24** | 8 | 8 | 0 | 5 | 3 | `/api/field-ops, /api/v1/field-ops` | Yes | Yes |
| 66 | `server/src/routes/figma-suite.routes.ts` | 2760 | **53** | 17 | 31 | 5 | 0 | 0 | `/api/figma-suite, /api/v1/figma-suite` | Yes | Yes |
| 67 | `server/src/routes/files.routes.ts` | 2504 | **84** | 29 | 36 | 1 | 5 | 13 | `/api/v1/files, /api/files` | Yes | Yes |
| 68 | `server/src/routes/financial-goals.routes.ts` | 143 | **6** | 2 | 2 | 1 | 0 | 1 | `/api/financial-goals, /api/v1/financial-goals` | Yes | Auth-Only/Public |
| 69 | `server/src/routes/forms.routes.ts` | 1923 | **18** | 9 | 6 | 2 | 0 | 1 | `/api/forms` | Yes | Yes |
| 70 | `server/src/routes/global-notifications.routes.ts` | 973 | **41** | 14 | 15 | 3 | 4 | 5 | `/api/v1/super/notifications, /api/super/notifications, /api/v1/platform/notifications, /api/platform/notifications` | Yes | Yes |
| 71 | `server/src/routes/google-leads.routes.ts` | 130 | **2** | 1 | 1 | 0 | 0 | 0 | `UNMOUNTED (ORPHANED)` | Yes | Auth-Only/Public |
| 72 | `server/src/routes/helpdesk.routes.ts` | 1395 | **19** | 6 | 6 | 4 | 1 | 2 | `/api/helpdesk` | Yes | Yes |
| 73 | `server/src/routes/hr-assets.routes.ts` | 1430 | **25** | 8 | 8 | 2 | 4 | 3 | `Sub-router mounted via parent foundation/ESS router` | Yes | Auth-Only/Public |
| 74 | `server/src/routes/hr-attendance.routes.ts` | 2992 | **51** | 21 | 15 | 6 | 3 | 6 | `Sub-router mounted via parent foundation/ESS router` | Yes | Auth-Only/Public |
| 75 | `server/src/routes/hr-collaboration.routes.ts` | 418 | **8** | 3 | 2 | 0 | 1 | 2 | `Sub-router mounted via parent foundation/ESS router` | Yes | Auth-Only/Public |
| 76 | `server/src/routes/hr-copilot-1on1.routes.ts` | 796 | **30** | 9 | 10 | 4 | 3 | 4 | `Sub-router mounted via parent foundation/ESS router` | Yes | Yes |
| 77 | `server/src/routes/hr-dashboard.routes.ts` | 491 | **5** | 2 | 3 | 0 | 0 | 0 | `/api/hr/dashboard, /api/v1/hr/dashboard` | Yes | Yes |
| 78 | `server/src/routes/hr-documents.routes.ts` | 2021 | **56** | 17 | 15 | 8 | 8 | 8 | `Sub-router mounted via parent foundation/ESS router` | Yes | Yes |
| 79 | `server/src/routes/hr-employees.routes.ts` | 568 | **15** | 4 | 9 | 2 | 0 | 0 | `/api/hr/employees, /api/v1/hr/employees` | Yes | Yes |
| 80 | `server/src/routes/hr-leave-encashment-compoff.routes.ts` | 1401 | **56** | 18 | 30 | 4 | 4 | 0 | `Sub-router mounted via parent foundation/ESS router` | Yes | Auth-Only/Public |
| 81 | `server/src/routes/hr-leave.routes.ts` | 1927 | **27** | 11 | 9 | 3 | 2 | 2 | `Sub-router mounted via parent foundation/ESS router` | Yes | Yes |
| 82 | `server/src/routes/hr-lifecycle.routes.ts` | 2738 | **68** | 16 | 15 | 15 | 12 | 10 | `Sub-router mounted via parent foundation/ESS router` | Yes | Yes |
| 83 | `server/src/routes/hr-mail-templates.routes.ts` | 817 | **7** | 1 | 3 | 1 | 1 | 1 | `Sub-router mounted via parent foundation/ESS router` | Yes | Yes |
| 84 | `server/src/routes/hr-meetings.routes.ts` | 1477 | **30** | 6 | 7 | 6 | 5 | 6 | `/api/hr-meetings, /api/v1/hr-meetings` | Yes | Auth-Only/Public |
| 85 | `server/src/routes/hr-payroll.routes.ts` | 6470 | **66** | 26 | 21 | 4 | 8 | 7 | `Sub-router mounted via parent foundation/ESS router` | Yes | Yes |
| 86 | `server/src/routes/hr-performance.routes.ts` | 1973 | **45** | 12 | 12 | 9 | 5 | 7 | `Sub-router mounted via parent foundation/ESS router` | Yes | Yes |
| 87 | `server/src/routes/hr-profile-changes.routes.ts` | 171 | **4** | 3 | 1 | 0 | 0 | 0 | `/api/v1/hr/requests/profile-changes, /api/hr/requests/profile-changes, /api/v1/hr/profile-changes, /api/hr/profile-changes` | Yes | Yes |
| 88 | `server/src/routes/hr-recruitment.routes.ts` | 3286 | **91** | 28 | 29 | 18 | 0 | 16 | `Sub-router mounted via parent foundation/ESS router` | Yes | Yes |
| 89 | `server/src/routes/hr-training.routes.ts` | 1929 | **44** | 14 | 12 | 7 | 4 | 7 | `Sub-router mounted via parent foundation/ESS router` | Yes | Yes |
| 90 | `server/src/routes/hr-zoom-meetings.routes.ts` | 355 | **6** | 2 | 1 | 1 | 1 | 1 | `Sub-router mounted via parent foundation/ESS router` | Yes | Yes |
| 91 | `server/src/routes/hrm-extensions.routes.ts` | 1549 | **37** | 11 | 13 | 6 | 0 | 7 | `/api/overtime, /api/wfh, /api/promotions, /api/probation, /api/provident-funds, /api/banned-ips, /api/system` | Yes | Yes |
| 92 | `server/src/routes/integration.routes.ts` | 296 | **8** | 3 | 5 | 0 | 0 | 0 | `/api/integrations` | Yes | Yes |
| 93 | `server/src/routes/invoices.routes.ts` | 3258 | **32** | 13 | 13 | 3 | 1 | 2 | `/api/invoices` | Yes | Yes |
| 94 | `server/src/routes/knowledge-base.routes.ts` | 371 | **9** | 4 | 4 | 1 | 0 | 0 | `/api/knowledge-base, /api/v1/knowledge-base` | Yes | Auth-Only/Public |
| 95 | `server/src/routes/leave.routes.ts` | 510 | **20** | 4 | 7 | 6 | 2 | 1 | `/api/leave, /api/leaves` | Yes | Auth-Only/Public |
| 96 | `server/src/routes/lms.routes.ts` | 301 | **10** | 5 | 4 | 1 | 0 | 0 | `/api/lms, /api/v1/lms` | Yes | Auth-Only/Public |
| 97 | `server/src/routes/mail.routes.ts` | 969 | **13** | 6 | 3 | 4 | 0 | 0 | `/api/mail, /api/v1/mail` | Yes | Auth-Only/Public |
| 98 | `server/src/routes/managed-scheduler.routes.ts` | 382 | **6** | 2 | 4 | 0 | 0 | 0 | `/api/scheduler, /api/v1/scheduler` | Yes | Yes |
| 99 | `server/src/routes/masterhrms-suite-bridges.routes.ts` | 764 | **13** | 5 | 6 | 0 | 1 | 1 | `/api/masterhrms-suite, /api/v1/masterhrms-suite` | Yes | Yes |
| 100 | `server/src/routes/me-assets.routes.ts` | 121 | **6** | 4 | 2 | 0 | 0 | 0 | `Sub-router mounted via parent foundation/ESS router` | Yes | Auth-Only/Public |
| 101 | `server/src/routes/me-attendance.routes.ts` | 669 | **16** | 8 | 7 | 0 | 0 | 1 | `Sub-router mounted via parent foundation/ESS router` | Yes | Auth-Only/Public |
| 102 | `server/src/routes/me-collaboration.routes.ts` | 342 | **8** | 3 | 2 | 0 | 1 | 2 | `Sub-router mounted via parent foundation/ESS router` | Yes | Auth-Only/Public |
| 103 | `server/src/routes/me-documents.routes.ts` | 369 | **10** | 7 | 3 | 0 | 0 | 0 | `Sub-router mounted via parent foundation/ESS router` | Yes | Auth-Only/Public |
| 104 | `server/src/routes/me-leave.routes.ts` | 1117 | **34** | 14 | 15 | 2 | 3 | 0 | `Sub-router mounted via parent foundation/ESS router` | Yes | Auth-Only/Public |
| 105 | `server/src/routes/me-lifecycle.routes.ts` | 709 | **19** | 10 | 7 | 2 | 0 | 0 | `Sub-router mounted via parent foundation/ESS router` | Yes | Auth-Only/Public |
| 106 | `server/src/routes/me-meetings.routes.ts` | 93 | **4** | 2 | 1 | 0 | 1 | 0 | `Sub-router mounted via parent foundation/ESS router` | Yes | Auth-Only/Public |
| 107 | `server/src/routes/me-payroll.routes.ts` | 733 | **14** | 9 | 4 | 0 | 0 | 1 | `Sub-router mounted via parent foundation/ESS router` | Yes | Auth-Only/Public |
| 108 | `server/src/routes/me-performance.routes.ts` | 210 | **7** | 4 | 2 | 1 | 0 | 0 | `Sub-router mounted via parent foundation/ESS router` | Yes | Auth-Only/Public |
| 109 | `server/src/routes/me-recruitment.routes.ts` | 263 | **6** | 5 | 1 | 0 | 0 | 0 | `Sub-router mounted via parent foundation/ESS router` | Yes | Auth-Only/Public |
| 110 | `server/src/routes/me-training.routes.ts` | 154 | **6** | 4 | 1 | 0 | 1 | 0 | `Sub-router mounted via parent foundation/ESS router` | Yes | Auth-Only/Public |
| 111 | `server/src/routes/media.routes.ts` | 218 | **4** | 2 | 1 | 0 | 0 | 1 | `/api/v1/media, /api/media` | Yes | Auth-Only/Public |
| 112 | `server/src/routes/mobile-superapp.routes.ts` | 295 | **7** | 3 | 3 | 0 | 0 | 1 | `/api/mobile, /api/v1/mobile` | Yes | Yes |
| 113 | `server/src/routes/notes.routes.ts` | 194 | **4** | 1 | 1 | 1 | 0 | 1 | `/api/notes` | Yes | Auth-Only/Public |
| 114 | `server/src/routes/offboarding.routes.ts` | 509 | **11** | 4 | 3 | 3 | 0 | 1 | `/api/offboarding` | Yes | Yes |
| 115 | `server/src/routes/okr.routes.ts` | 614 | **12** | 8 | 4 | 0 | 0 | 0 | `/api/addons/okr, /api/okr` | Yes | Yes |
| 116 | `server/src/routes/organization.routes.ts` | 1042 | **16** | 11 | 4 | 1 | 0 | 0 | `/api/organization, /api/v1/organization, /api/hr/organization, /api/v1/hr/organization` | Yes | Yes |
| 117 | `server/src/routes/paydesk-payroll.routes.ts` | 717 | **89** | 42 | 32 | 12 | 1 | 2 | `/api/v1/me/notifications/preferences, /api/me/notifications/preferences, /api/v1/payroll/suite, /api/payroll/suite, /api/v1/search, /api/search` | Yes | Yes |
| 118 | `server/src/routes/payments.routes.ts` | 1425 | **14** | 6 | 7 | 1 | 0 | 0 | `/api/payments` | Yes | Yes |
| 119 | `server/src/routes/payroll-cycles.routes.ts` | 591 | **13** | 5 | 5 | 0 | 3 | 0 | `/api/payroll/cycles, /api/payroll-cycles` | Yes | Auth-Only/Public |
| 120 | `server/src/routes/payroll-phase1.routes.ts` | 791 | **23** | 11 | 8 | 2 | 0 | 2 | `/api/payroll` | Yes | Yes |
| 121 | `server/src/routes/payroll-phase3.routes.ts` | 450 | **18** | 8 | 5 | 4 | 1 | 0 | `Sub-router mounted via parent foundation/ESS router` | Public/Webhook | Auth-Only/Public |
| 122 | `server/src/routes/payroll.routes.ts` | 2971 | **36** | 15 | 13 | 3 | 3 | 2 | `/api/payroll` | Yes | Yes |
| 123 | `server/src/routes/planning-strategy.routes.ts` | 397 | **31** | 9 | 8 | 8 | 1 | 5 | `/api/v1/addons/planning, /api/addons/planning` | Yes | Yes |
| 124 | `server/src/routes/platform-foundation.routes.ts` | 654 | **21** | 6 | 8 | 3 | 1 | 3 | `/api/v1, /api` | Yes | Auth-Only/Public |
| 125 | `server/src/routes/platform-support.routes.ts` | 491 | **8** | 3 | 3 | 1 | 0 | 1 | `/api/support/platform` | Yes | Yes |
| 126 | `server/src/routes/posh-compliance.routes.ts` | 325 | **7** | 2 | 4 | 0 | 1 | 0 | `/api/hr/posh-compliance, /api/v1/hr/posh-compliance, /api/me/posh, /api/v1/me/posh` | Yes | Auth-Only/Public |
| 127 | `server/src/routes/preboarding-bgv.routes.ts` | 920 | **13** | 3 | 9 | 1 | 0 | 0 | `/api/hr/preboarding, /api/v1/hr/preboarding, /api/public/preboarding, /api/v1/public/preboarding` | Yes | Auth-Only/Public |
| 128 | `server/src/routes/products.routes.ts` | 1727 | **46** | 14 | 15 | 8 | 0 | 9 | `/api/products` | Yes | Yes |
| 129 | `server/src/routes/projects-expansion.routes.ts` | 1959 | **30** | 10 | 13 | 1 | 3 | 3 | `/api/projects` | Yes | Yes |
| 130 | `server/src/routes/projects-workspace.routes.ts` | 2501 | **33** | 11 | 9 | 3 | 4 | 6 | `/api/projects` | Yes | Yes |
| 131 | `server/src/routes/projects.routes.ts` | 2144 | **32** | 9 | 13 | 4 | 3 | 3 | `/api/projects` | Yes | Yes |
| 132 | `server/src/routes/promotions.routes.ts` | 490 | **17** | 4 | 5 | 4 | 0 | 4 | `/api/retail-promotions, /api/v1/retail-promotions` | Yes | Yes |
| 133 | `server/src/routes/public-files.routes.ts` | 203 | **4** | 2 | 2 | 0 | 0 | 0 | `/api/v1/public/files, /api/public/files` | Public/Webhook | Auth-Only/Public |
| 134 | `server/src/routes/purchases.routes.ts` | 828 | **10** | 5 | 3 | 0 | 1 | 1 | `/api/purchases` | Yes | Yes |
| 135 | `server/src/routes/push.routes.ts` | 383 | **11** | 3 | 6 | 0 | 0 | 2 | `/api/notifications/push, /api/push` | Yes | Yes |
| 136 | `server/src/routes/pusher.routes.ts` | 124 | **3** | 1 | 2 | 0 | 0 | 0 | `/api/pusher` | Yes | Auth-Only/Public |
| 137 | `server/src/routes/quotations.routes.ts` | 388 | **7** | 1 | 4 | 1 | 0 | 1 | `/api/quotations, /api/v1/quotations` | Yes | Yes |
| 138 | `server/src/routes/qz.routes.ts` | 77 | **2** | 1 | 1 | 0 | 0 | 0 | `/api/qz` | Yes | Auth-Only/Public |
| 139 | `server/src/routes/recruitment.routes.ts` | 1595 | **26** | 9 | 7 | 6 | 0 | 4 | `/api/recruitment, /api/addons/recruitment, /api/public/jobs` | Yes | Yes |
| 140 | `server/src/routes/returns.routes.ts` | 802 | **16** | 6 | 6 | 0 | 4 | 0 | `/api/returns` | Yes | Yes |
| 141 | `server/src/routes/sales.routes.ts` | 2264 | **29** | 13 | 11 | 3 | 0 | 2 | `/api/sales` | Yes | Auth-Only/Public |
| 142 | `server/src/routes/settings.routes.ts` | 1551 | **11** | 6 | 3 | 1 | 0 | 1 | `/api/v1/settings` | Yes | Yes |
| 143 | `server/src/routes/shifts.routes.ts` | 901 | **17** | 3 | 7 | 5 | 0 | 2 | `/api/shifts` | Yes | Yes |
| 144 | `server/src/routes/shopify.routes.ts` | 442 | **14** | 5 | 8 | 0 | 0 | 1 | `/api/shopify` | Yes | Yes |
| 145 | `server/src/routes/smart-attendance.routes.ts` | 781 | **12** | 2 | 9 | 0 | 1 | 0 | `/api/hr/smart-attendance, /api/v1/hr/smart-attendance, /api/me/smart-attendance, /api/v1/me/smart-attendance` | Yes | Auth-Only/Public |
| 146 | `server/src/routes/smart-dashboard.routes.ts` | 165 | **6** | 6 | 0 | 0 | 0 | 0 | `/api/smart-dashboard` | Yes | Yes |
| 147 | `server/src/routes/smart-reports.routes.ts` | 348 | **14** | 14 | 0 | 0 | 0 | 0 | `/api/smart-reports` | Yes | Yes |
| 148 | `server/src/routes/statutory-registers.routes.ts` | 374 | **12** | 9 | 3 | 0 | 0 | 0 | `/api/payroll/statutory-forms, /api/payroll/statutory-registers` | Yes | Auth-Only/Public |
| 149 | `server/src/routes/statutory-returns.routes.ts` | 316 | **8** | 2 | 6 | 0 | 0 | 0 | `/api/payroll/statutory` | Yes | Auth-Only/Public |
| 150 | `server/src/routes/stock-takes.routes.ts` | 312 | **6** | 2 | 3 | 1 | 0 | 0 | `/api/stock-takes, /api/v1/stock-takes` | Yes | Yes |
| 151 | `server/src/routes/stores.routes.ts` | 309 | **8** | 3 | 1 | 3 | 0 | 1 | `/api/stores, /api/v1/stores` | Yes | Yes |
| 152 | `server/src/routes/strategy-studio.routes.ts` | 304 | **12** | 6 | 3 | 0 | 1 | 2 | `/api/strategy-studio` | Yes | Auth-Only/Public |
| 153 | `server/src/routes/suggestion-box.routes.ts` | 288 | **14** | 6 | 4 | 2 | 0 | 2 | `/api/v1/suggestion-box, /api/suggestion-box` | Yes | Yes |
| 154 | `server/src/routes/super-api-keys.routes.ts` | 338 | **5** | 1 | 3 | 0 | 0 | 1 | `/api/v1/super/api-keys, /api/super/api-keys` | Yes | Yes |
| 155 | `server/src/routes/super-broadcasts.routes.ts` | 826 | **7** | 2 | 3 | 1 | 0 | 1 | `/api/v1/super/broadcasts, /api/super/broadcasts, /api/v1/platform/broadcasts, /api/platform/broadcasts` | Yes | Yes |
| 156 | `server/src/routes/super-insights.routes.ts` | 737 | **2** | 1 | 1 | 0 | 0 | 0 | `/api/v1/super/insights, /api/super/insights` | Yes | Yes |
| 157 | `server/src/routes/super-integrations.routes.ts` | 757 | **11** | 3 | 4 | 3 | 1 | 0 | `/api/v1/super/integrations, /api/super/integrations` | Yes | Yes |
| 158 | `server/src/routes/super-storage.routes.ts` | 685 | **27** | 16 | 9 | 2 | 0 | 0 | `/api/v1/super/storage, /api/super/storage` | Yes | Yes |
| 159 | `server/src/routes/super-tenant-lifecycle.routes.ts` | 662 | **4** | 2 | 2 | 0 | 0 | 0 | `/api/v1/super/lifecycle, /api/super/lifecycle` | Yes | Yes |
| 160 | `server/src/routes/super-whatsapp-templates.routes.ts` | 153 | **7** | 1 | 5 | 1 | 0 | 0 | `/api/super/whatsapp-templates, /api/v1/super/whatsapp-templates` | Yes | Yes |
| 161 | `server/src/routes/super.routes.ts` | 7239 | **112** | 38 | 35 | 23 | 3 | 13 | `/api/v1/super, /api/super` | Yes | Yes |
| 162 | `server/src/routes/supergroups-scim.routes.ts` | 714 | **28** | 13 | 7 | 3 | 1 | 4 | `/api/v1/supergroups, /api/supergroups, /api/scim/v2, /api/v1/scim/v2` | Yes | Yes |
| 163 | `server/src/routes/suppliers.routes.ts` | 379 | **7** | 3 | 2 | 1 | 0 | 1 | `/api/suppliers` | Yes | Yes |
| 164 | `server/src/routes/team-workload.routes.ts` | 161 | **4** | 4 | 0 | 0 | 0 | 0 | `/api/team-workload, /api/v1/team-workload` | Yes | Auth-Only/Public |
| 165 | `server/src/routes/tenant-domain.routes.ts` | 397 | **5** | 1 | 2 | 1 | 0 | 1 | `/api/workspace/custom-domain` | Yes | Yes |
| 166 | `server/src/routes/tenant-onboarding.routes.ts` | 1294 | **11** | 3 | 5 | 3 | 0 | 0 | `/api/onboarding, /api/v1/onboarding` | Yes | Auth-Only/Public |
| 167 | `server/src/routes/tenant-productivity-oauth.routes.ts` | 2761 | **12** | 4 | 6 | 2 | 0 | 0 | `/api/integrations/productivity` | Yes | Yes |
| 168 | `server/src/routes/tenant-storage.routes.ts` | 1474 | **41** | 20 | 16 | 5 | 0 | 0 | `/api/v1/tenant/storage, /api/tenant/storage` | Yes | Yes |
| 169 | `server/src/routes/timesheets.routes.ts` | 1002 | **8** | 2 | 2 | 3 | 0 | 1 | `/api/timesheets, /api/workspace/timesheets` | Yes | Auth-Only/Public |
| 170 | `server/src/routes/todos.routes.ts` | 1646 | **14** | 3 | 5 | 2 | 1 | 3 | `/api/todos` | Yes | Auth-Only/Public |
| 171 | `server/src/routes/training.routes.ts` | 559 | **12** | 5 | 3 | 2 | 0 | 2 | `/api/training` | Yes | Yes |
| 172 | `server/src/routes/transfers.routes.ts` | 491 | **8** | 4 | 3 | 0 | 1 | 0 | `/api/transfers` | Yes | Yes |
| 173 | `server/src/routes/user-email-accounts.routes.ts` | 1924 | **20** | 8 | 10 | 1 | 0 | 1 | `/api/user/email-accounts` | Yes | Yes |
| 174 | `server/src/routes/user-email-features.routes.ts` | 1779 | **46** | 15 | 16 | 0 | 7 | 8 | `Sub-router mounted via parent foundation/ESS router` | Public/Webhook | Auth-Only/Public |
| 175 | `server/src/routes/vendor-portal.routes.ts` | 138 | **2** | 2 | 0 | 0 | 0 | 0 | `/api/vendor-portal` | Yes | Auth-Only/Public |
| 176 | `server/src/routes/verticals-education.routes.ts` | 592 | **26** | 14 | 12 | 0 | 0 | 0 | `/api/verticals/education, /api/v1/verticals/education` | Yes | Yes |
| 177 | `server/src/routes/verticals-healthcare.routes.ts` | 574 | **24** | 11 | 12 | 0 | 1 | 0 | `/api/verticals/healthcare, /api/v1/verticals/healthcare` | Yes | Auth-Only/Public |
| 178 | `server/src/routes/verticals-operations.routes.ts` | 693 | **50** | 23 | 27 | 0 | 0 | 0 | `/api/verticals/operations, /api/v1/verticals/operations` | Yes | Auth-Only/Public |
| 179 | `server/src/routes/verticals-packs.routes.ts` | 407 | **12** | 6 | 5 | 0 | 0 | 1 | `/api/verticals/packs, /api/v1/verticals/packs` | Yes | Auth-Only/Public |
| 180 | `server/src/routes/video-conferencing.routes.ts` | 454 | **19** | 8 | 9 | 0 | 1 | 1 | `/api/video-conferencing, /api/v1/video-conferencing` | Yes | Auth-Only/Public |
| 181 | `server/src/routes/warnings.routes.ts` | 353 | **8** | 2 | 4 | 1 | 0 | 1 | `/api/warnings` | Yes | Yes |
| 182 | `server/src/routes/wave3-talent-ewa-ai.routes.ts` | 893 | **13** | 5 | 7 | 1 | 0 | 0 | `/api/hr/succession-skills, /api/v1/hr/succession-skills, /api/me/career-skills, /api/v1/me/career-skills, /api/hr/ewa, /api/v1/hr/ewa, /api/me/ewa, /api/v1/me/ewa, /api/hr/people-analytics-ai, /api/v1/hr/people-analytics-ai` | Yes | Yes |
| 183 | `server/src/routes/wave3-vernacular-integrations-plant.routes.ts` | 385 | **8** | 2 | 5 | 1 | 0 | 0 | `/api/hr/enterprise-integrations, /api/v1/hr/enterprise-integrations, /api/hr/plant-ops, /api/v1/hr/plant-ops` | Yes | Yes |
| 184 | `server/src/routes/webdav.routes.ts` | 298 | **3** | 1 | 0 | 0 | 0 | 0 | `/webdav` | Public/Webhook | Auth-Only/Public |
| 185 | `server/src/routes/whatsapp-embedded-signup.routes.ts` | 262 | **6** | 1 | 5 | 0 | 0 | 0 | `/api/whatsapp/embedded-signup, /api/v1/whatsapp/embedded-signup` | Yes | Auth-Only/Public |
| 186 | `server/src/routes/whatsapp-ess.routes.ts` | 544 | **8** | 4 | 3 | 1 | 0 | 0 | `/api/hr/whatsapp-bot, /api/v1/hr/whatsapp-bot, /api/me/whatsapp-bot, /api/v1/me/whatsapp-bot, /api/public/whatsapp-ess, /api/v1/public/whatsapp-ess` | Yes | Auth-Only/Public |
| 187 | `server/src/routes/woocommerce.routes.ts` | 485 | **16** | 7 | 8 | 0 | 0 | 1 | `/api/woocommerce` | Yes | Yes |
| 188 | `server/src/routes/workflows.routes.ts` | 550 | **17** | 6 | 6 | 3 | 0 | 2 | `/api/workflows` | Yes | Yes |
| 189 | `server/src/routes/workspace-bootstrap.routes.ts` | 861 | **1** | 1 | 0 | 0 | 0 | 0 | `/api/v1/workspace/bootstrap, /api/workspace/bootstrap` | Yes | Auth-Only/Public |
| 190 | `server/src/routes/workspace-routing.routes.ts` | 466 | **6** | 4 | 2 | 0 | 0 | 0 | `/api/workspace, /api` | Yes | Auth-Only/Public |
| 191 | `server/src/routes/workspace.routes.ts` | 5193 | **63** | 28 | 22 | 9 | 0 | 4 | `/api/workspace` | Yes | Yes |
| 192 | `server/src/routes/zoom-webhook.routes.ts` | 229 | **5** | 2 | 3 | 0 | 0 | 0 | `/api/webhooks/zoom, /api/v1/webhooks/zoom` | Yes | Auth-Only/Public |

---

## 4. Complete Prisma Database Models Inventory (448 Models / 6,288 Columns)

| # | Model Name | Mapped Table | Schema Lines | Persisted Columns | ORM Relations | Tenant Isolation Column | `@@` Indexes / Uniques |
| ---: | --- | --- | --- | ---: | ---: | --- | ---: |
| 1 | `User` | `users` | L12–L52 | 10 | 27 | **NONE (Global / Child Join)** | 1 |
| 2 | `UserOAuthAccount` | `user_oauth_accounts` | L54–L73 | 11 | 1 | **NONE (Global / Child Join)** | 5 |
| 3 | `Tenant` | `tenants` | L75–L402 | 12 | 312 | **NONE (Global / Child Join)** | 1 |
| 4 | `Profile` | `profiles` | L404–L418 | 9 | 2 | `tenantId` | 1 |
| 5 | `UserRole` | `user_roles` | L420–L431 | 5 | 2 | `tenantId` | 2 |
| 6 | `Department` | `departments` | L433–L463 | 7 | 20 | `tenantId` | 1 |
| 7 | `Employee` | `employees` | L465–L652 | 63 | 115 | `tenantId` | 7 |
| 8 | `Attendance` | `attendance` | L654–L680 | 18 | 2 | `tenantId` | 4 |
| 9 | `LeaveType` | `leave_types` | L682–L706 | 13 | 6 | `tenantId` | 3 |
| 10 | `LeaveRequest` | `leave_requests` | L708–L738 | 17 | 4 | `tenantId` | 7 |
| 11 | `AttendancePolicy` | `attendance_policies` | L740–L770 | 24 | 1 | `tenantId` | 3 |
| 12 | `LeavePolicy` | `leave_policies` | L772–L805 | 24 | 2 | `tenantId` | 5 |
| 13 | `AttendanceMonthLock` | `attendance_month_locks` | L807–L825 | 12 | 1 | `tenantId` | 3 |
| 14 | `LeaveEncashmentRequest` | `leave_encashment_requests` | L827–L920 | 75 | 10 | `tenantId` | 6 |
| 15 | `PayrollRun` | `payroll_runs` | L922–L958 | 24 | 7 | `tenantId` | 3 |
| 16 | `Payslip` | `payslips` | L960–L995 | 25 | 4 | `tenantId` | 4 |
| 17 | `EmployeeLoan` | `employee_loans` | L997–L1022 | 18 | 3 | `tenantId` | 2 |
| 18 | `LoanInstallment` | `loan_installments` | L1024–L1045 | 14 | 2 | `tenantId` | 3 |
| 19 | `SalaryComponent` | `salary_components` | L1047–L1076 | 19 | 5 | `tenantId` | 3 |
| 20 | `SalaryStructure` | `salary_structures` | L1078–L1094 | 9 | 3 | `tenantId` | 2 |
| 21 | `SalaryStructureItem` | `salary_structure_items` | L1096–L1109 | 7 | 2 | **NONE (Global / Child Join)** | 2 |
| 22 | `EmployeeSalaryAssignment` | `employee_salary_assignments` | L1111–L1132 | 13 | 4 | `tenantId` | 2 |
| 23 | `EmployeeSalaryItem` | `employee_salary_items` | L1134–L1145 | 5 | 2 | **NONE (Global / Child Join)** | 2 |
| 24 | `StatutoryRule` | `statutory_rules` | L1147–L1187 | 32 | 2 | `tenantId` | 4 |
| 25 | `StatutoryRuleAuditLog` | `statutory_rule_audit_logs` | L1189–L1204 | 10 | 1 | **NONE (Global / Child Join)** | 2 |
| 26 | `PasswordResetToken` | `password_reset_tokens` | L1206–L1217 | 6 | 1 | **NONE (Global / Child Join)** | 2 |
| 27 | `EmployeeTaxDeclaration` | `employee_tax_declarations` | L1219–L1252 | 25 | 3 | `tenantId` | 3 |
| 28 | `TaxDeclarationProof` | `tax_declaration_proofs` | L1254–L1272 | 13 | 1 | **NONE (Global / Child Join)** | 2 |
| 29 | `FbpDeclaration` | `fbp_declarations` | L1274–L1294 | 11 | 3 | `tenantId` | 4 |
| 30 | `FbpDeclarationItem` | `fbp_declaration_items` | L1296–L1310 | 8 | 1 | **NONE (Global / Child Join)** | 3 |
| 31 | `PayrollSnapshot` | `payroll_snapshots` | L1312–L1336 | 16 | 3 | `tenantId` | 3 |
| 32 | `GenericFormTemplate` | `generic_form_templates` | L1338–L1359 | 15 | 1 | `tenantId` | 3 |
| 33 | `CmsPage` | `cms_pages` | L1361–L1373 | 9 | 0 | **NONE (Global / Child Join)** | 1 |
| 34 | `SubscriptionPlan` | `subscription_plans` | L1375–L1411 | 32 | 1 | **NONE (Global / Child Join)** | 1 |
| 35 | `TenantSubscription` | `tenant_subscriptions` | L1413–L1452 | 30 | 5 | `tenantId` | 2 |
| 36 | `BillingInvoice` | `billing_invoices` | L1454–L1486 | 26 | 2 | `tenantId` | 2 |
| 37 | `CommerceOrder` | `commerce_orders` | L1488–L1523 | 26 | 2 | `tenantId` | 5 |
| 38 | `Coupon` | `coupons` | L1525–L1546 | 17 | 1 | **NONE (Global / Child Join)** | 1 |
| 39 | `CouponRedemption` | `coupon_redemptions` | L1548–L1561 | 7 | 2 | `tenantId` | 2 |
| 40 | `SubscriptionPolicyAudit` | `subscription_policy_audits` | L1563–L1576 | 7 | 2 | `tenantId` | 2 |
| 41 | `CommercialPriceSchedule` | `commercial_price_schedules` | L1578–L1599 | 17 | 0 | **NONE (Global / Child Join)** | 2 |
| 42 | `Addon` | `addons` | L1601–L1626 | 20 | 0 | **NONE (Global / Child Join)** | 3 |
| 43 | `TenantAddon` | `tenant_addons` | L1628–L1648 | 14 | 1 | `tenantId` | 3 |
| 44 | `OkrCycle` | `okr_cycles` | L1650–L1666 | 10 | 3 | `tenantId` | 1 |
| 45 | `OkrObjective` | `okr_objectives` | L1668–L1700 | 18 | 7 | `tenantId` | 5 |
| 46 | `OkrKeyResult` | `okr_key_results` | L1702–L1718 | 11 | 2 | **NONE (Global / Child Join)** | 1 |
| 47 | `OkrCheckin` | `okr_checkins` | L1720–L1733 | 8 | 2 | **NONE (Global / Child Join)** | 1 |
| 48 | `OkrReview` | `okr_reviews` | L1735–L1753 | 12 | 3 | **NONE (Global / Child Join)** | 1 |
| 49 | `AssetCategory` | `asset_categories` | L1755–L1770 | 9 | 2 | `tenantId` | 2 |
| 50 | `Asset` | `assets` | L1772–L1816 | 30 | 8 | `tenantId` | 4 |
| 51 | `AssetAssignment` | `asset_assignments` | L1818–L1840 | 17 | 2 | **NONE (Global / Child Join)** | 1 |
| 52 | `AssetRequest` | `asset_requests` | L1842–L1861 | 14 | 2 | `tenantId` | 1 |
| 53 | `AssetDisposalBatch` | `asset_disposal_batches` | L1863–L1882 | 14 | 2 | `tenantId` | 1 |
| 54 | `AssetDisposalItem` | `asset_disposal_items` | L1884–L1897 | 8 | 2 | **NONE (Global / Child Join)** | 1 |
| 55 | `AssetMaintenance` | `asset_maintenance` | L1899–L1915 | 12 | 1 | **NONE (Global / Child Join)** | 1 |
| 56 | `AssetActivityLog` | `asset_activity_logs` | L1917–L1930 | 8 | 2 | `tenantId` | 1 |
| 57 | `JobPosting` | `job_postings` | L1932–L1980 | 32 | 12 | `tenantId` | 2 |
| 58 | `JobCategory` | `job_categories` | L1982–L1997 | 8 | 2 | `tenantId` | 3 |
| 59 | `JobType` | `job_types` | L1999–L2014 | 8 | 2 | `tenantId` | 3 |
| 60 | `JobLocation` | `job_locations` | L2016–L2035 | 12 | 2 | `tenantId` | 3 |
| 61 | `CandidateSource` | `candidate_sources` | L2037–L2052 | 8 | 2 | `tenantId` | 3 |
| 62 | `InterviewTypeMaster` | `interview_type_masters` | L2054–L2070 | 9 | 2 | `tenantId` | 3 |
| 63 | `InterviewRoundMaster` | `interview_round_masters` | L2072–L2087 | 9 | 2 | `tenantId` | 2 |
| 64 | `OfferTemplate` | `offer_templates` | L2089–L2105 | 9 | 2 | `tenantId` | 3 |
| 65 | `OnboardingChecklistTemplate` | `onboarding_checklist_templates` | L2107–L2126 | 10 | 4 | `tenantId` | 3 |
| 66 | `OnboardingCheckItem` | `onboarding_check_items` | L2128–L2147 | 13 | 2 | `tenantId` | 2 |
| 67 | `AssessmentTemplate` | `assessment_templates` | L2149–L2167 | 11 | 2 | `tenantId` | 3 |
| 68 | `CandidateAssessment` | `candidate_assessments` | L2169–L2195 | 16 | 5 | `tenantId` | 3 |
| 69 | `CandidateOffer` | `candidate_offers` | L2197–L2234 | 24 | 8 | `tenantId` | 3 |
| 70 | `CandidateOnboarding` | `candidate_onboardings` | L2236–L2261 | 14 | 7 | `tenantId` | 2 |
| 71 | `CandidateOnboardingTask` | `candidate_onboarding_tasks` | L2263–L2285 | 16 | 2 | `tenantId` | 2 |
| 72 | `JobCandidate` | `job_candidates` | L2287–L2331 | 29 | 9 | `tenantId` | 4 |
| 73 | `JobCandidateInterview` | `job_candidate_interviews` | L2333–L2358 | 18 | 2 | `tenantId` | 3 |
| 74 | `CampusCandidate` | `campus_candidates` | L2360–L2381 | 15 | 2 | `tenantId` | 2 |
| 75 | `EmployeeReferral` | `employee_referrals` | L2383–L2404 | 14 | 2 | `tenantId` | 3 |
| 76 | `ShiftDefinition` | `shift_definitions` | L2406–L2424 | 12 | 2 | `tenantId` | 2 |
| 77 | `ShiftRoster` | `shift_rosters` | L2426–L2443 | 9 | 3 | `tenantId` | 3 |
| 78 | `ShiftSwapRequest` | `shift_swap_requests` | L2445–L2463 | 11 | 3 | `tenantId` | 2 |
| 79 | `ExpenseCategory` | `expense_categories` | L2465–L2480 | 9 | 2 | `tenantId` | 2 |
| 80 | `ExpenseClaim` | `expense_claims` | L2482–L2526 | 35 | 3 | `tenantId` | 4 |
| 81 | `StoredDocument` | `stored_documents` | L2528–L2548 | 14 | 1 | `tenantId` | 3 |
| 82 | `TrainingCourse` | `training_courses` | L2550–L2581 | 21 | 5 | `tenantId` | 3 |
| 83 | `CourseModule` | `course_modules` | L2583–L2597 | 9 | 1 | **NONE (Global / Child Join)** | 2 |
| 84 | `CourseEnrollment` | `course_enrollments` | L2599–L2628 | 21 | 3 | `tenantId` | 3 |
| 85 | `EmployeeExit` | `employee_exits` | L2630–L2673 | 35 | 3 | `tenantId` | 3 |
| 86 | `ExitChecklistItem` | `exit_checklist_items` | L2675–L2689 | 9 | 1 | **NONE (Global / Child Join)** | 2 |
| 87 | `CompanyDocument` | `company_documents` | L2691–L2732 | 30 | 4 | `tenantId` | 5 |
| 88 | `HelpdeskTicket` | `helpdesk_tickets` | L2734–L2758 | 15 | 3 | `tenantId` | 4 |
| 89 | `HelpdeskComment` | `helpdesk_comments` | L2760–L2771 | 6 | 1 | **NONE (Global / Child Join)** | 2 |
| 90 | `PlatformSupportTicket` | `platform_support_tickets` | L2773–L2793 | 13 | 2 | `tenantId` | 3 |
| 91 | `PlatformTicketMessage` | `platform_ticket_messages` | L2795–L2807 | 7 | 1 | **NONE (Global / Child Join)** | 2 |
| 92 | `Announcement` | `announcements` | L2809–L2845 | 22 | 7 | `tenantId` | 5 |
| 93 | `AnnouncementCategory` | `announcement_categories` | L2847–L2866 | 11 | 2 | `tenantId` | 4 |
| 94 | `AnnouncementView` | `announcement_views` | L2868–L2884 | 7 | 3 | `tenantId` | 4 |
| 95 | `AnnouncementAcknowledgement` | `announcement_acknowledgements` | L2886–L2900 | 6 | 2 | `tenantId` | 4 |
| 96 | `CustomForm` | `custom_forms` | L2902–L2928 | 16 | 5 | `tenantId` | 3 |
| 97 | `FormField` | `form_fields` | L2930–L2948 | 12 | 2 | **NONE (Global / Child Join)** | 2 |
| 98 | `FormSubmission` | `form_submissions` | L2950–L2970 | 10 | 4 | `tenantId` | 4 |
| 99 | `FormResponseValue` | `form_response_values` | L2972–L2985 | 6 | 2 | **NONE (Global / Child Join)** | 3 |
| 100 | `BiometricDevice` | `biometric_devices` | L2987–L3013 | 18 | 3 | `tenantId` | 3 |
| 101 | `BiometricPunchLog` | `biometric_punch_logs` | L3015–L3036 | 11 | 3 | `tenantId` | 5 |
| 102 | `BiometricEmployeeMapping` | `biometric_employee_mappings` | L3038–L3058 | 10 | 3 | `tenantId` | 5 |
| 103 | `BiometricOfflineBuffer` | `biometric_offline_buffer` | L3060–L3081 | 14 | 1 | `tenantId` | 4 |
| 104 | `ChartOfAccount` | `chart_of_accounts` | L3083–L3108 | 14 | 5 | `tenantId` | 4 |
| 105 | `FiscalYear` | `fiscal_years` | L3110–L3129 | 11 | 2 | `tenantId` | 4 |
| 106 | `AccountingPeriod` | `accounting_periods` | L3131–L3150 | 11 | 2 | `tenantId` | 4 |
| 107 | `JournalEntry` | `journal_entries` | L3152–L3171 | 12 | 2 | `tenantId` | 3 |
| 108 | `JournalItem` | `journal_items` | L3173–L3188 | 8 | 2 | **NONE (Global / Child Join)** | 3 |
| 109 | `Contract` | `contracts` | L3190–L3217 | 21 | 1 | `tenantId` | 3 |
| 110 | `BudgetPlan` | `budget_plans` | L3219–L3237 | 12 | 2 | `tenantId` | 2 |
| 111 | `FinancialGoal` | `financial_goals` | L3239–L3256 | 12 | 1 | `tenantId` | 2 |
| 112 | `ProductCategory` | `product_categories` | L3258–L3271 | 7 | 3 | `tenantId` | 1 |
| 113 | `Brand` | `brands` | L3273–L3285 | 7 | 2 | `tenantId` | 1 |
| 114 | `Unit` | `units` | L3287–L3298 | 6 | 2 | `tenantId` | 1 |
| 115 | `TaxRate` | `tax_rates` | L3300–L3312 | 7 | 2 | `tenantId` | 1 |
| 116 | `Warehouse` | `warehouses` | L3314–L3343 | 10 | 16 | `tenantId` | 1 |
| 117 | `Product` | `products` | L3345–L3390 | 21 | 18 | `tenantId` | 4 |
| 118 | `ProductWarehouse` | `product_warehouses` | L3392–L3404 | 6 | 2 | **NONE (Global / Child Join)** | 2 |
| 119 | `Customer` | `customers` | L3406–L3439 | 20 | 8 | `tenantId` | 3 |
| 120 | `Supplier` | `suppliers` | L3441–L3467 | 16 | 6 | `tenantId` | 2 |
| 121 | `Sale` | `sales` | L3469–L3511 | 27 | 9 | `tenantId` | 4 |
| 122 | `SaleDetail` | `sale_details` | L3513–L3533 | 14 | 3 | **NONE (Global / Child Join)** | 1 |
| 123 | `SalePayment` | `sale_payments` | L3535–L3549 | 9 | 1 | **NONE (Global / Child Join)** | 2 |
| 124 | `PaymentGatewayTransaction` | `payment_gateway_transactions` | L3551–L3572 | 14 | 2 | `tenantId` | 3 |
| 125 | `PaymentWebhookEvent` | `payment_webhook_events` | L3574–L3587 | 8 | 1 | `tenantId` | 2 |
| 126 | `HeldOrder` | `held_orders` | L3589–L3599 | 6 | 1 | `tenantId` | 1 |
| 127 | `Purchase` | `purchases` | L3601–L3628 | 13 | 7 | `tenantId` | 5 |
| 128 | `PurchaseDetail` | `purchase_details` | L3630–L3645 | 9 | 3 | **NONE (Global / Child Join)** | 1 |
| 129 | `PurchasePayment` | `purchase_payments` | L3647–L3664 | 10 | 2 | `tenantId` | 3 |
| 130 | `StockTransfer` | `stock_transfers` | L3666–L3685 | 10 | 5 | `tenantId` | 2 |
| 131 | `StockTransferDetail` | `stock_transfer_details` | L3687–L3698 | 5 | 3 | **NONE (Global / Child Join)** | 1 |
| 132 | `StockAdjustment` | `stock_adjustments` | L3700–L3714 | 8 | 3 | `tenantId` | 1 |
| 133 | `StockAdjustmentDetail` | `stock_adjustment_details` | L3716–L3726 | 5 | 2 | **NONE (Global / Child Join)** | 1 |
| 134 | `StockMovement` | `stock_movements` | L3728–L3750 | 13 | 3 | `tenantId` | 4 |
| 135 | `ChatMessage` | `chat_messages` | L3752–L3797 | 35 | 1 | `tenantId` | 7 |
| 136 | `ChatGroup` | `chat_groups` | L3799–L3823 | 16 | 2 | `tenantId` | 4 |
| 137 | `ChatGroupMember` | `chat_group_members` | L3825–L3840 | 8 | 2 | `tenantId` | 3 |
| 138 | `ChatReadReceipt` | `chat_read_receipts` | L3842–L3853 | 5 | 1 | `tenantId` | 3 |
| 139 | `ChatConversationPin` | `chat_conversation_pins` | L3855–L3866 | 5 | 1 | `tenantId` | 3 |
| 140 | `ChatConversationPreference` | `chat_conversation_preferences` | L3868–L3887 | 12 | 1 | `tenantId` | 4 |
| 141 | `ChatUserPresence` | `chat_user_presences` | L3889–L3903 | 8 | 1 | `tenantId` | 3 |
| 142 | `WorkspaceRole` | `workspace_roles` | L3905–L3922 | 10 | 3 | `tenantId` | 2 |
| 143 | `Permission` | `permissions` | L3924–L3938 | 8 | 2 | **NONE (Global / Child Join)** | 2 |
| 144 | `UserPermissionOverride` | `user_permission_overrides` | L3940–L3959 | 11 | 3 | `tenantId` | 3 |
| 145 | `RolePermission` | `role_permissions` | L3961–L3971 | 4 | 2 | **NONE (Global / Child Join)** | 2 |
| 146 | `UserRoleAssignment` | `user_role_assignments` | L3973–L3985 | 5 | 3 | `tenantId` | 2 |
| 147 | `TenantModule` | `tenant_modules` | L3987–L4003 | 11 | 1 | `tenantId` | 2 |
| 148 | `TwoFactorOtp` | `two_factor_otps` | L4005–L4018 | 8 | 1 | **NONE (Global / Child Join)** | 2 |
| 149 | `CrmLead` | `crm_leads` | L4020–L4041 | 15 | 1 | `tenantId` | 3 |
| 150 | `CrmProposal` | `crm_proposals` | L4043–L4063 | 15 | 1 | `tenantId` | 2 |
| 151 | `CrmContact` | `crm_contacts` | L4065–L4088 | 17 | 1 | `tenantId` | 3 |
| 152 | `CrmDeal` | `crm_deals` | L4090–L4112 | 16 | 1 | `tenantId` | 3 |
| 153 | `TenantDomain` | `tenant_domains` | L4114–L4142 | 21 | 1 | `tenantId` | 4 |
| 154 | `WorkspaceSlugHistory` | `workspace_slug_history` | L4145–L4158 | 7 | 1 | `tenantId` | 3 |
| 155 | `WorkspaceSlugRedirect` | `workspace_slug_redirects` | L4161–L4173 | 6 | 1 | `tenantId` | 3 |
| 156 | `Project` | `projects` | L4175–L4229 | 33 | 14 | `tenantId` | 5 |
| 157 | `ProjectTask` | `project_tasks` | L4231–L4278 | 36 | 3 | `tenantId` | 6 |
| 158 | `ProjectMember` | `project_members` | L4280–L4300 | 12 | 2 | `tenantId` | 4 |
| 159 | `ProjectDiscussion` | `project_discussions` | L4302–L4319 | 11 | 2 | `tenantId` | 2 |
| 160 | `ProjectNotification` | `project_notifications` | L4321–L4336 | 9 | 2 | `tenantId` | 2 |
| 161 | `ProjectNotificationPreference` | `project_notification_preferences` | L4338–L4354 | 11 | 1 | `tenantId` | 2 |
| 162 | `ProjectFileRecord` | `project_file_records` | L4356–L4373 | 11 | 2 | `tenantId` | 2 |
| 163 | `ProjectIntegrationConnection` | `project_integration_connections` | L4375–L4392 | 10 | 2 | `tenantId` | 3 |
| 164 | `ProjectMilestone` | `project_milestones` | L4394–L4416 | 16 | 2 | `tenantId` | 2 |
| 165 | `ProjectSprint` | `project_sprints` | L4418–L4436 | 11 | 3 | `tenantId` | 2 |
| 166 | `ProjectActiveTimer` | `project_active_timers` | L4438–L4453 | 8 | 2 | `tenantId` | 3 |
| 167 | `ProjectAutomationRule` | `project_automation_rules` | L4455–L4474 | 13 | 2 | `tenantId` | 2 |
| 168 | `ProjectIntakeForm` | `project_intake_forms` | L4476–L4496 | 14 | 2 | `tenantId` | 2 |
| 169 | `ProjectRisk` | `project_risks` | L4498–L4520 | 16 | 2 | `tenantId` | 2 |
| 170 | `Timesheet` | `timesheets` | L4522–L4551 | 19 | 3 | `tenantId` | 5 |
| 171 | `CashRegister` | `cash_registers` | L4553–L4567 | 7 | 4 | `tenantId` | 1 |
| 172 | `RegisterShift` | `register_shifts` | L4569–L4593 | 18 | 3 | `tenantId` | 1 |
| 173 | `SalesReturn` | `sales_returns` | L4595–L4623 | 16 | 6 | `tenantId` | 4 |
| 174 | `SalesReturnDetail` | `sales_return_details` | L4625–L4645 | 13 | 3 | **NONE (Global / Child Join)** | 2 |
| 175 | `CreditNote` | `credit_notes` | L4647–L4672 | 16 | 4 | `tenantId` | 3 |
| 176 | `PurchaseReturn` | `purchase_returns` | L4674–L4702 | 16 | 6 | `tenantId` | 4 |
| 177 | `PurchaseReturnDetail` | `purchase_return_details` | L4704–L4723 | 12 | 3 | **NONE (Global / Child Join)** | 2 |
| 178 | `DebitNote` | `debit_notes` | L4725–L4750 | 16 | 4 | `tenantId` | 3 |
| 179 | `AwardType` | `award_types` | L4752–L4780 | 16 | 5 | `tenantId` | 5 |
| 180 | `Award` | `employee_awards` | L4782–L4808 | 15 | 5 | `tenantId` | 4 |
| 181 | `AwardNomination` | `award_nominations` | L4810–L4843 | 20 | 5 | `tenantId` | 5 |
| 182 | `EmployeeAwardCertificate` | `employee_award_certificates` | L4845–L4882 | 24 | 5 | `tenantId` | 5 |
| 183 | `OrganizationBrandingAsset` | `organization_branding_assets` | L4885–L4910 | 15 | 4 | `tenantId` | 3 |
| 184 | `OrganizationSignatory` | `organization_signatories` | L4912–L4934 | 15 | 2 | `tenantId` | 2 |
| 185 | `CertificateTemplate` | `certificate_templates` | L4936–L4962 | 17 | 3 | `tenantId` | 3 |
| 186 | `CertificateTemplateVersion` | `certificate_template_versions` | L4964–L4984 | 12 | 3 | **NONE (Global / Child Join)** | 2 |
| 187 | `CertificateTemplateAssignment` | `certificate_template_assignments` | L4986–L5005 | 9 | 4 | `tenantId` | 3 |
| 188 | `CertificateAuditLog` | `certificate_audit_logs` | L5007–L5021 | 8 | 1 | `tenantId` | 2 |
| 189 | `WarningType` | `warning_types` | L5023–L5037 | 7 | 2 | `tenantId` | 3 |
| 190 | `DisciplinaryWarning` | `disciplinary_warnings` | L5039–L5072 | 24 | 3 | `tenantId` | 4 |
| 191 | `CrmCompany` | `crm_companies` | L5074–L5092 | 12 | 1 | `tenantId` | 3 |
| 192 | `AutomationRule` | `automation_rules` | L5094–L5113 | 12 | 2 | `tenantId` | 3 |
| 193 | `AutomationLog` | `automation_logs` | L5115–L5130 | 8 | 2 | `tenantId` | 3 |
| 194 | `OvertimeRequest` | `overtime_requests` | L5132–L5154 | 13 | 2 | `tenantId` | 5 |
| 195 | `WfhRequest` | `wfh_requests` | L5156–L5176 | 12 | 2 | `tenantId` | 4 |
| 196 | `PromotionRecord` | `promotion_records` | L5178–L5205 | 18 | 2 | `tenantId` | 5 |
| 197 | `ProbationRecord` | `probation_records` | L5207–L5228 | 13 | 2 | `tenantId` | 4 |
| 198 | `ProvidentFundRecord` | `provident_fund_records` | L5230–L5250 | 12 | 2 | `tenantId` | 4 |
| 199 | `BannedIp` | `banned_ips` | L5252–L5265 | 7 | 1 | `tenantId` | 3 |
| 200 | `SystemCronJob` | `system_cron_jobs` | L5267–L5283 | 13 | 0 | **NONE (Global / Child Join)** | 1 |
| 201 | `Call` | `calls` | L5286–L5313 | 17 | 3 | `tenantId` | 4 |
| 202 | `CallParticipant` | `call_participants` | L5317–L5334 | 9 | 1 | **NONE (Global / Child Join)** | 4 |
| 203 | `CallEvent` | `call_events` | L5337–L5349 | 6 | 1 | **NONE (Global / Child Join)** | 2 |
| 204 | `CallHistoryRecord` | `call_history_records` | L5351–L5391 | 28 | 1 | `tenantId` | 9 |
| 205 | `RecurringInvoice` | `recurring_invoices` | L5393–L5429 | 27 | 3 | `tenantId` | 4 |
| 206 | `RecurringInvoiceItem` | `recurring_invoice_items` | L5431–L5444 | 8 | 1 | **NONE (Global / Child Join)** | 2 |
| 207 | `CustomField` | `custom_fields` | L5446–L5464 | 12 | 2 | `tenantId` | 2 |
| 208 | `CustomFieldValue` | `custom_field_values` | L5466–L5480 | 7 | 2 | `tenantId` | 3 |
| 209 | `MarketingCampaign` | `marketing_campaigns` | L5482–L5505 | 18 | 1 | `tenantId` | 2 |
| 210 | `LoginHistory` | `login_histories` | L5507–L5521 | 8 | 1 | **NONE (Global / Child Join)** | 3 |
| 211 | `DeviceSession` | `device_sessions` | L5523–L5550 | 18 | 2 | `tenantId` | 5 |
| 212 | `Branch` | `branches` | L5552–L5586 | 13 | 17 | `tenantId` | 2 |
| 213 | `Designation` | `designations` | L5588–L5608 | 8 | 8 | `tenantId` | 2 |
| 214 | `ContractType` | `contract_types` | L5610–L5627 | 11 | 2 | `tenantId` | 2 |
| 215 | `EmployeeContract` | `employee_contracts` | L5629–L5664 | 25 | 4 | `tenantId` | 4 |
| 216 | `StateUTMaster` | `state_ut_masters` | L5666–L5679 | 10 | 0 | **NONE (Global / Child Join)** | 1 |
| 217 | `Establishment` | `establishments` | L5681–L5705 | 14 | 6 | `tenantId` | 2 |
| 218 | `StaffingClient` | `staffing_clients` | L5707–L5725 | 12 | 2 | `tenantId` | 2 |
| 219 | `PayrollFormula` | `payroll_formulas` | L5727–L5751 | 19 | 1 | `tenantId` | 2 |
| 220 | `PayrollExportTemplate` | `payroll_export_templates` | L5753–L5767 | 9 | 1 | `tenantId` | 2 |
| 221 | `PayrollExecutionTrace` | `payroll_execution_traces` | L5769–L5786 | 12 | 1 | `tenantId` | 2 |
| 222 | `BankDisbursementBatch` | `bank_disbursement_batches` | L5788–L5821 | 24 | 3 | `tenantId` | 4 |
| 223 | `BankDisbursementItem` | `bank_disbursement_items` | L5823–L5847 | 17 | 2 | **NONE (Global / Child Join)** | 3 |
| 224 | `StatutoryReturnFiling` | `statutory_return_filings` | L5849–L5878 | 21 | 3 | `tenantId` | 3 |
| 225 | `WorkspaceTodo` | `workspace_todos` | L5880–L5898 | 11 | 2 | `tenantId` | 3 |
| 226 | `WorkspaceNote` | `workspace_notes` | L5900–L5925 | 17 | 2 | `tenantId` | 4 |
| 227 | `CalendarEvent` | `calendar_events` | L5927–L5976 | 28 | 8 | `tenantId` | 11 |
| 228 | `CalendarEventShare` | `calendar_event_shares` | L5978–L5996 | 9 | 1 | **NONE (Global / Child Join)** | 6 |
| 229 | `CalendarEventReminder` | `calendar_event_reminders` | L5998–L6020 | 15 | 1 | **NONE (Global / Child Join)** | 4 |
| 230 | `BookingType` | `booking_types` | L6022–L6049 | 19 | 2 | `tenantId` | 4 |
| 231 | `BookingAppointment` | `booking_appointments` | L6051–L6091 | 29 | 3 | `tenantId` | 6 |
| 232 | `SubscriptionNotificationEvent` | `subscription_notification_events` | L6093–L6112 | 12 | 1 | `tenantId` | 4 |
| 233 | `Setting` | `settings` | L6114–L6132 | 12 | 1 | **NONE (Global / Child Join)** | 3 |
| 234 | `SettingSecret` | `setting_secrets` | L6134–L6145 | 7 | 1 | **NONE (Global / Child Join)** | 1 |
| 235 | `SettingAudit` | `setting_audits` | L6147–L6162 | 10 | 0 | **NONE (Global / Child Join)** | 3 |
| 236 | `MediaFile` | `media_files` | L6164–L6242 | 46 | 17 | `tenantId` | 7 |
| 237 | `FileStar` | `file_stars` | L6244–L6255 | 5 | 1 | `tenantId` | 3 |
| 238 | `FileShare` | `file_shares` | L6257–L6273 | 10 | 1 | `tenantId` | 3 |
| 239 | `MediaUsage` | `media_usages` | L6275–L6286 | 6 | 1 | **NONE (Global / Child Join)** | 2 |
| 240 | `FileVersion` | `file_versions` | L6292–L6307 | 9 | 1 | **NONE (Global / Child Join)** | 3 |
| 241 | `FileAcl` | `file_acls` | L6309–L6326 | 12 | 1 | **NONE (Global / Child Join)** | 2 |
| 242 | `FileTeam` | `file_teams` | L6328–L6341 | 8 | 1 | `tenantId` | 2 |
| 243 | `FileTeamMember` | `file_team_members` | L6343–L6352 | 4 | 1 | **NONE (Global / Child Join)** | 2 |
| 244 | `FileLink` | `file_links` | L6354–L6369 | 9 | 1 | **NONE (Global / Child Join)** | 3 |
| 245 | `FileUploadSession` | `file_upload_sessions` | L6371–L6391 | 16 | 0 | `tenantId` | 2 |
| 246 | `StorageQuota` | `storage_quotas` | L6393–L6404 | 7 | 0 | `tenantId` | 2 |
| 247 | `StorageUsage` | `storage_usages` | L6406–L6418 | 8 | 0 | `tenantId` | 2 |
| 248 | `TenantUsage` | `tenant_usages` | L6420–L6433 | 8 | 1 | `tenantId` | 2 |
| 249 | `StorageSnapshot` | `storage_snapshots` | L6435–L6451 | 11 | 0 | `tenantId` | 3 |
| 250 | `StorageAlertState` | `storage_alert_states` | L6453–L6464 | 7 | 0 | `tenantId` | 2 |
| 251 | `StorageRetentionPolicy` | `storage_retention_policies` | L6466–L6485 | 15 | 0 | `tenantId` | 2 |
| 252 | `StorageLegalHold` | `storage_legal_holds` | L6487–L6504 | 11 | 1 | `tenantId` | 2 |
| 253 | `StorageRetentionJob` | `storage_retention_jobs` | L6506–L6530 | 20 | 0 | `tenantId` | 2 |
| 254 | `FileRecent` | `file_recents` | L6533–L6544 | 5 | 1 | `tenantId` | 3 |
| 255 | `FileActivity` | `file_activities` | L6546–L6561 | 9 | 1 | `tenantId` | 3 |
| 256 | `EmployeeChangeRequest` | `employee_change_requests` | L6563–L6582 | 13 | 2 | `tenantId` | 2 |
| 257 | `ApprovalDelegation` | `approval_delegations` | L6584–L6600 | 9 | 3 | `tenantId` | 2 |
| 258 | `DocumentRequest` | `document_requests` | L6602–L6618 | 10 | 2 | `tenantId` | 2 |
| 259 | `CompanyProfile` | `company_profiles` | L6620–L6651 | 26 | 2 | `tenantId` | 1 |
| 260 | `GSTRegistration` | `gst_registrations` | L6653–L6675 | 14 | 2 | `tenantId` | 4 |
| 261 | `AttendanceRegularization` | `attendance_regularizations` | L6677–L6697 | 13 | 2 | `tenantId` | 3 |
| 262 | `LeaveLedgerEntry` | `leave_ledger_entries` | L6699–L6719 | 11 | 2 | `tenantId` | 5 |
| 263 | `OutboxEvent` | `outbox_events` | L6721–L6741 | 14 | 1 | `tenantId` | 3 |
| 264 | `WorkflowDefinition` | `workflow_definitions` | L6743–L6763 | 11 | 4 | `tenantId` | 3 |
| 265 | `WorkflowStep` | `workflow_steps` | L6765–L6782 | 12 | 1 | **NONE (Global / Child Join)** | 2 |
| 266 | `ApprovalRequest` | `approval_requests` | L6784–L6806 | 13 | 3 | `tenantId` | 4 |
| 267 | `ApprovalAction` | `approval_actions` | L6808–L6824 | 10 | 2 | `tenantId` | 2 |
| 268 | `Notification` | `notifications` | L6826–L6844 | 11 | 2 | `tenantId` | 3 |
| 269 | `NotificationTemplate` | `notification_templates` | L6846–L6861 | 10 | 1 | `tenantId` | 2 |
| 270 | `AuditLog` | `audit_logs` | L6863–L6882 | 12 | 1 | `tenantId` | 4 |
| 271 | `EmployeeTransfer` | `employee_transfers` | L6884–L6912 | 22 | 2 | `tenantId` | 2 |
| 272 | `Holiday` | `holidays` | L6914–L6935 | 14 | 1 | `tenantId` | 4 |
| 273 | `HolidayType` | `holiday_types` | L6937–L6953 | 10 | 1 | `tenantId` | 3 |
| 274 | `EmployeeEvent` | `employee_events` | L6955–L6976 | 14 | 2 | `tenantId` | 3 |
| 275 | `EmployeeTrip` | `employee_trips` | L6978–L7012 | 26 | 3 | `tenantId` | 3 |
| 276 | `TripExpenseItem` | `trip_expense_items` | L7014–L7035 | 15 | 2 | `tenantId` | 2 |
| 277 | `EmployeeComplaint` | `employee_complaints` | L7037–L7069 | 25 | 2 | `tenantId` | 3 |
| 278 | `ComplaintCaseNote` | `complaint_case_notes` | L7071–L7084 | 7 | 2 | `tenantId` | 2 |
| 279 | `GoalTypeMaster` | `goal_type_masters` | L7086–L7103 | 10 | 2 | `tenantId` | 3 |
| 280 | `IndicatorCategory` | `indicator_categories` | L7105–L7121 | 9 | 2 | `tenantId` | 3 |
| 281 | `PerformanceIndicator` | `performance_indicators` | L7123–L7150 | 19 | 3 | `tenantId` | 3 |
| 282 | `ReviewIndicatorRating` | `review_indicator_ratings` | L7152–L7169 | 10 | 2 | `tenantId` | 3 |
| 283 | `PerformanceImprovementPlan` | `performance_improvement_plans` | L7171–L7192 | 14 | 2 | `tenantId` | 3 |
| 284 | `TrainingTypeMaster` | `training_type_masters` | L7194–L7214 | 10 | 5 | `tenantId` | 3 |
| 285 | `Trainer` | `trainers` | L7216–L7239 | 14 | 4 | `tenantId` | 3 |
| 286 | `TrainingSession` | `training_sessions` | L7241–L7282 | 28 | 8 | `tenantId` | 3 |
| 287 | `TrainingTask` | `training_tasks` | L7284–L7304 | 11 | 4 | `tenantId` | 3 |
| 288 | `TrainingTaskFeedback` | `training_task_feedbacks` | L7306–L7321 | 9 | 2 | `tenantId` | 2 |
| 289 | `SessionAttendance` | `session_attendances` | L7323–L7341 | 9 | 3 | `tenantId` | 4 |
| 290 | `AssetDepreciationSchedule` | `asset_depreciation_schedules` | L7343–L7359 | 9 | 2 | `tenantId` | 3 |
| 291 | `MeetingRoom` | `meeting_rooms` | L7361–L7381 | 12 | 3 | `tenantId` | 3 |
| 292 | `MeetingTypeMaster` | `meeting_types` | L7383–L7399 | 9 | 2 | `tenantId` | 3 |
| 293 | `Meeting` | `meetings` | L7401–L7431 | 17 | 7 | `tenantId` | 4 |
| 294 | `MeetingAttendee` | `meeting_attendees` | L7433–L7449 | 8 | 2 | **NONE (Global / Child Join)** | 4 |
| 295 | `MeetingMinute` | `meeting_minutes` | L7451–L7468 | 12 | 1 | `tenantId` | 2 |
| 296 | `MeetingActionItem` | `meeting_action_items` | L7470–L7493 | 15 | 3 | `tenantId` | 3 |
| 297 | `DocumentCategory` | `document_categories` | L7495–L7512 | 11 | 1 | `tenantId` | 3 |
| 298 | `DocumentType` | `document_types` | L7514–L7531 | 9 | 2 | `tenantId` | 4 |
| 299 | `DocumentTemplate` | `document_templates` | L7533–L7557 | 17 | 2 | `tenantId` | 3 |
| 300 | `DocumentAcknowledgement` | `document_acknowledgements` | L7559–L7581 | 13 | 3 | `tenantId` | 4 |
| 301 | `GeneratedLetter` | `generated_letters` | L7583–L7600 | 9 | 3 | `tenantId` | 3 |
| 302 | `AppraisalCycle` | `appraisal_cycles` | L7605–L7632 | 19 | 3 | `tenantId` | 3 |
| 303 | `AppraisalParticipant` | `appraisal_participants` | L7634–L7676 | 29 | 7 | `tenantId` | 4 |
| 304 | `AppraisalPeerFeedback` | `appraisal_peer_feedback` | L7678–L7700 | 14 | 3 | `tenantId` | 3 |
| 305 | `ContinuousFeedback` | `continuous_feedback` | L7702–L7719 | 9 | 3 | `tenantId` | 3 |
| 306 | `CompensationCycle` | `compensation_cycles` | L7724–L7751 | 18 | 4 | `tenantId` | 3 |
| 307 | `DepartmentCompBudget` | `department_comp_budgets` | L7753–L7778 | 16 | 5 | `tenantId` | 2 |
| 308 | `CompensationProposal` | `compensation_proposals` | L7780–L7825 | 33 | 6 | `tenantId` | 4 |
| 309 | `PayrollArrearEntry` | `payroll_arrear_entries` | L7827–L7852 | 16 | 4 | `tenantId` | 3 |
| 310 | `UserEmailAccount` | `user_email_accounts` | L7920–L7996 | 52 | 9 | `tenantId` | 3 |
| 311 | `UserEmailFolder` | `user_email_folders` | L7998–L8026 | 17 | 4 | `tenantId` | 4 |
| 312 | `UserEmailMessage` | `user_email_messages` | L8028–L8079 | 38 | 4 | `tenantId` | 6 |
| 313 | `UserEmailLabel` | `user_email_labels` | L8081–L8097 | 8 | 3 | `tenantId` | 2 |
| 314 | `UserEmailRule` | `user_email_rules` | L8099–L8120 | 13 | 3 | `tenantId` | 2 |
| 315 | `UserEmailSignature` | `user_email_signatures` | L8122–L8140 | 10 | 3 | `tenantId` | 2 |
| 316 | `UserEmailTemplate` | `user_email_templates` | L8142–L8158 | 9 | 2 | `tenantId` | 2 |
| 317 | `UserEmailContact` | `user_email_contacts` | L8160–L8181 | 13 | 2 | `tenantId` | 3 |
| 318 | `UserEmailScheduledSend` | `user_email_scheduled_sends` | L8183–L8204 | 12 | 3 | `tenantId` | 3 |
| 319 | `UserEmailEntityLink` | `user_email_entity_links` | L8206–L8225 | 11 | 3 | `tenantId` | 2 |
| 320 | `DocumentAnnotation` | `document_annotations` | L8232–L8252 | 12 | 2 | `tenantId` | 3 |
| 321 | `DocumentAnnotationReply` | `document_annotation_replies` | L8254–L8268 | 7 | 1 | `tenantId` | 3 |
| 322 | `FileScanJob` | `file_scan_jobs` | L8270–L8288 | 11 | 1 | `tenantId` | 3 |
| 323 | `DlpPolicy` | `dlp_policies` | L8290–L8308 | 12 | 1 | `tenantId` | 2 |
| 324 | `DlpFinding` | `dlp_findings` | L8310–L8333 | 14 | 2 | `tenantId` | 4 |
| 325 | `ExternalStorageConnection` | `external_storage_connections` | L8335–L8359 | 17 | 1 | `tenantId` | 3 |
| 326 | `ExternalSyncConflict` | `external_sync_conflicts` | L8361–L8380 | 11 | 2 | `tenantId` | 3 |
| 327 | `ArchiveJob` | `archive_jobs` | L8382–L8398 | 11 | 0 | `tenantId` | 3 |
| 328 | `WebdavToken` | `webdav_tokens` | L8400–L8415 | 10 | 0 | `tenantId` | 3 |
| 329 | `LeaveEncashmentConfig` | `leave_encashment_configs` | L8418–L8464 | 36 | 4 | `tenantId` | 4 |
| 330 | `CompOffConfig` | `comp_off_configs` | L8466–L8514 | 39 | 3 | `tenantId` | 4 |
| 331 | `CompOffUsageAllocation` | `comp_off_usage_allocations` | L8516–L8537 | 11 | 4 | `tenantId` | 4 |
| 332 | `LeaveEncashmentCompOffEvent` | `leave_encashment_compoff_events` | L8539–L8566 | 18 | 3 | `tenantId` | 4 |
| 333 | `ChatMediaBlob` | `chat_media_blobs` | L8568–L8579 | 7 | 0 | `tenantId` | 2 |
| 334 | `ZoomMeeting` | `zoom_meetings` | L8581–L8604 | 18 | 0 | `tenantId` | 3 |
| 335 | `ChatPushSubscription` | `chat_push_subscriptions` | L8606–L8621 | 11 | 0 | `tenantId` | 2 |
| 336 | `TenantMailTemplate` | `tenant_mail_templates` | L8623–L8639 | 11 | 0 | `tenantId` | 3 |
| 337 | `PreboardingCase` | `preboarding_cases` | L8645–L8691 | 34 | 5 | `tenantId` | 5 |
| 338 | `CandidateVerificationCheck` | `candidate_verification_checks` | L8693–L8715 | 15 | 2 | `tenantId` | 3 |
| 339 | `PreboardingDocument` | `preboarding_documents` | L8717–L8738 | 15 | 2 | `tenantId` | 2 |
| 340 | `EmployeeFaceProfile` | `employee_face_profiles` | L8744–L8761 | 11 | 2 | `tenantId` | 2 |
| 341 | `AttendanceKioskDevice` | `attendance_kiosk_devices` | L8763–L8784 | 13 | 3 | `tenantId` | 3 |
| 342 | `SmartAttendancePunch` | `smart_attendance_punches` | L8786–L8823 | 26 | 4 | `tenantId` | 5 |
| 343 | `FieldVisitLog` | `field_visit_logs` | L8825–L8850 | 18 | 2 | `tenantId` | 3 |
| 344 | `WhatsAppBotConfig` | `whatsapp_bot_configs` | L8856–L8872 | 12 | 1 | `tenantId` | 1 |
| 345 | `WhatsAppBotMessageLog` | `whatsapp_bot_message_logs` | L8874–L8895 | 13 | 2 | `tenantId` | 4 |
| 346 | `EngagementSurvey` | `engagement_surveys` | L8901–L8921 | 14 | 2 | `tenantId` | 2 |
| 347 | `EngagementSurveyResponse` | `engagement_survey_responses` | L8923–L8943 | 10 | 4 | `tenantId` | 4 |
| 348 | `EngagementPoll` | `engagement_polls` | L8945–L8961 | 10 | 2 | `tenantId` | 2 |
| 349 | `EngagementPollVote` | `engagement_poll_votes` | L8963–L8977 | 6 | 3 | `tenantId` | 3 |
| 350 | `SocialWallPost` | `social_wall_posts` | L8979–L8996 | 11 | 2 | `tenantId` | 2 |
| 351 | `PeerKudosTransaction` | `peer_kudos_transactions` | L8998–L9015 | 9 | 3 | `tenantId` | 3 |
| 352 | `RewardCatalogItem` | `reward_catalog_items` | L9017–L9033 | 10 | 2 | `tenantId` | 2 |
| 353 | `RewardRedemption` | `reward_redemptions` | L9035–L9054 | 11 | 3 | `tenantId` | 3 |
| 354 | `BenefitPlan` | `benefit_plans` | L9060–L9080 | 14 | 2 | `tenantId` | 2 |
| 355 | `EmployeeBenefitEnrollment` | `employee_benefit_enrollments` | L9082–L9106 | 15 | 4 | `tenantId` | 3 |
| 356 | `BenefitClaim` | `benefit_claims` | L9108–L9130 | 14 | 3 | `tenantId` | 3 |
| 357 | `EsopGrant` | `esop_grants` | L9132–L9153 | 15 | 2 | `tenantId` | 2 |
| 358 | `PoshIccMember` | `posh_icc_members` | L9159–L9177 | 12 | 2 | `tenantId` | 2 |
| 359 | `PoshComplaintCase` | `posh_complaint_cases` | L9179–L9204 | 18 | 2 | `tenantId` | 3 |
| 360 | `StatutoryCalendarTask` | `statutory_calendar_tasks` | L9206–L9227 | 14 | 2 | `tenantId` | 3 |
| 361 | `WorkforcePosition` | `workforce_positions` | L9233–L9258 | 15 | 5 | `tenantId` | 3 |
| 362 | `ManpowerRequisition` | `manpower_requisitions` | L9260–L9288 | 19 | 5 | `tenantId` | 2 |
| 363 | `ExitIntelligenceRecord` | `exit_intelligence_records` | L9294–L9328 | 27 | 2 | `tenantId` | 3 |
| 364 | `ContractorAgency` | `contractor_agencies` | L9334–L9357 | 16 | 3 | `tenantId` | 2 |
| 365 | `ContractWorker` | `contract_workers` | L9359–L9387 | 19 | 3 | `tenantId` | 4 |
| 366 | `CompetencySkill` | `competency_skills` | L9393–L9406 | 7 | 2 | `tenantId` | 2 |
| 367 | `EmployeeSkillAssessment` | `employee_skill_assessments` | L9408–L9425 | 9 | 3 | `tenantId` | 3 |
| 368 | `SuccessionCriticalRole` | `succession_critical_roles` | L9427–L9444 | 9 | 4 | `tenantId` | 2 |
| 369 | `SuccessionNomination` | `succession_nominations` | L9446–L9462 | 9 | 3 | `tenantId` | 2 |
| 370 | `EwaPolicyConfig` | `ewa_policy_configs` | L9468–L9481 | 9 | 1 | `tenantId` | 1 |
| 371 | `EwaDrawdownRequest` | `ewa_drawdown_requests` | L9483–L9507 | 17 | 2 | `tenantId` | 3 |
| 372 | `VernacularPreference` | `vernacular_preferences` | L9513–L9526 | 7 | 2 | `tenantId` | 2 |
| 373 | `EnterpriseIntegrationConfig` | `enterprise_integration_configs` | L9532–L9546 | 9 | 1 | `tenantId` | 2 |
| 374 | `IntegrationExportJob` | `integration_export_jobs` | L9548–L9564 | 11 | 1 | `tenantId` | 2 |
| 375 | `PlantVisitorPass` | `plant_visitor_passes` | L9570–L9591 | 14 | 3 | `tenantId` | 2 |
| 376 | `CanteenMealLog` | `canteen_meal_logs` | L9593–L9612 | 11 | 3 | `tenantId` | 3 |
| 377 | `PpeUniformIssue` | `ppe_uniform_issues` | L9614–L9632 | 11 | 2 | `tenantId` | 3 |
| 378 | `ScheduledJobRun` | `scheduled_job_runs` | L9638–L9657 | 13 | 0 | `tenantId` | 4 |
| 379 | `GlobalNotification` | `global_notifications` | L9663–L9712 | 37 | 3 | **NONE (Global / Child Join)** | 7 |
| 380 | `GlobalNotificationAudience` | `global_notification_audiences` | L9714–L9728 | 8 | 1 | **NONE (Global / Child Join)** | 3 |
| 381 | `GlobalNotificationRecipient` | `global_notification_recipients` | L9730–L9758 | 17 | 2 | `tenantId` | 7 |
| 382 | `GlobalNotificationDelivery` | `global_notification_deliveries` | L9760–L9788 | 19 | 2 | `tenantId` | 5 |
| 383 | `GlobalNotificationTemplate` | `global_notification_templates` | L9790–L9813 | 18 | 0 | **NONE (Global / Child Join)** | 3 |
| 384 | `TenantWishesSetting` | `tenant_wishes_settings` | L9815–L9837 | 18 | 0 | `tenantId` | 2 |
| 385 | `AttendanceBreak` | `attendance_breaks` | L9841–L9858 | 12 | 0 | `tenantId` | 3 |
| 386 | `GeofenceGroup` | `geofence_groups` | L9860–L9880 | 16 | 0 | `tenantId` | 2 |
| 387 | `AttendanceIpGroup` | `attendance_ip_groups` | L9882–L9896 | 10 | 0 | `tenantId` | 2 |
| 388 | `QrCodeGroup` | `qr_code_groups` | L9898–L9915 | 12 | 0 | `tenantId` | 3 |
| 389 | `WorkSite` | `work_sites` | L9917–L9937 | 16 | 0 | `tenantId` | 2 |
| 390 | `EmployeeDeviceBinding` | `employee_device_bindings` | L9939–L9959 | 15 | 0 | `tenantId` | 3 |
| 391 | `FieldTelemetryLog` | `field_telemetry_logs` | L9961–L9979 | 14 | 0 | `tenantId` | 2 |
| 392 | `SosAlert` | `sos_alerts` | L9981–L9999 | 14 | 0 | `tenantId` | 2 |
| 393 | `FieldTask` | `field_tasks` | L10001–L10025 | 19 | 0 | `tenantId` | 3 |
| 394 | `JourneyPlan` | `journey_plans` | L10027–L10043 | 12 | 0 | `tenantId` | 2 |
| 395 | `FieldPaymentCollection` | `field_payment_collections` | L10045–L10067 | 17 | 0 | `tenantId` | 3 |
| 396 | `SalesTarget` | `sales_targets` | L10069–L10087 | 14 | 0 | `tenantId` | 2 |
| 397 | `DisciplinaryAppeal` | `disciplinary_appeals` | L10089–L10106 | 12 | 0 | `tenantId` | 3 |
| 398 | `AccountingPostingLog` | `accounting_posting_logs` | L10108–L10126 | 13 | 0 | `tenantId` | 3 |
| 399 | `PayCalendar` | `pay_calendars` | L10132–L10151 | 14 | 0 | `tenantId` | 3 |
| 400 | `PayrollAutopilotConfig` | `payroll_autopilot_configs` | L10153–L10171 | 14 | 0 | `tenantId` | 2 |
| 401 | `PayrollAutopilotRunLog` | `payroll_autopilot_run_logs` | L10173–L10189 | 11 | 0 | `tenantId` | 3 |
| 402 | `PayrollVariableInput` | `payroll_variable_inputs` | L10191–L10214 | 17 | 0 | `tenantId` | 4 |
| 403 | `ShiftAllowanceRule` | `shift_allowance_rules` | L10216–L10241 | 20 | 0 | `tenantId` | 3 |
| 404 | `CompanyBankAccount` | `company_bank_accounts` | L10243–L10265 | 17 | 0 | `tenantId` | 3 |
| 405 | `BankTopUpTransfer` | `bank_top_up_transfers` | L10267–L10286 | 14 | 0 | `tenantId` | 3 |
| 406 | `PayoutRoutingRule` | `payout_routing_rules` | L10288–L10304 | 12 | 0 | `tenantId` | 2 |
| 407 | `BankDisbursementEvent` | `bank_disbursement_events` | L10306–L10322 | 11 | 0 | `tenantId` | 3 |
| 408 | `PayslipTemplate` | `payslip_templates` | L10324–L10348 | 20 | 0 | `tenantId` | 2 |
| 409 | `PayslipDeliveryLog` | `payslip_delivery_logs` | L10350–L10369 | 13 | 0 | `tenantId` | 4 |
| 410 | `ContractorProfile` | `contractor_profiles` | L10371–L10392 | 16 | 0 | `tenantId` | 3 |
| 411 | `ContractorPaymentBatch` | `contractor_payment_batches` | L10394–L10413 | 13 | 1 | `tenantId` | 3 |
| 412 | `ContractorPaymentItem` | `contractor_payment_items` | L10415–L10435 | 14 | 1 | `tenantId` | 3 |
| 413 | `FnfSettlement` | `fnf_settlements` | L10437–L10469 | 26 | 0 | `tenantId` | 4 |
| 414 | `CostCenter` | `cost_centers` | L10471–L10487 | 10 | 1 | `tenantId` | 3 |
| 415 | `EmployeeCostAllocation` | `employee_cost_allocations` | L10489–L10503 | 7 | 1 | `tenantId` | 4 |
| 416 | `PayrollGlMapping` | `payroll_gl_mappings` | L10505–L10521 | 11 | 0 | `tenantId` | 3 |
| 417 | `PayrollRunComment` | `payroll_run_comments` | L10523–L10539 | 11 | 0 | `tenantId` | 3 |
| 418 | `PayrollApprovalGuardrail` | `payroll_approval_guardrails` | L10541–L10559 | 14 | 0 | `tenantId` | 2 |
| 419 | `Store` | `stores` | L10566–L10597 | 14 | 12 | `tenantId` | 3 |
| 420 | `UserStoreAccess` | `user_store_access` | L10599–L10613 | 6 | 3 | `tenantId` | 3 |
| 421 | `StoreRegisterLink` | `store_register_links` | L10615–L10632 | 9 | 3 | `tenantId` | 3 |
| 422 | `ShiftRetailMeta` | `shift_retail_meta` | L10634–L10650 | 9 | 3 | `tenantId` | 2 |
| 423 | `SaleRetailMeta` | `sale_retail_meta` | L10652–L10679 | 19 | 3 | `tenantId` | 3 |
| 424 | `ProductWarranty` | `product_warranties` | L10681–L10696 | 9 | 2 | `tenantId` | 2 |
| 425 | `ProductRetailMeta` | `product_retail_meta` | L10698–L10717 | 12 | 3 | `tenantId` | 2 |
| 426 | `ProductCategoryMeta` | `product_category_meta` | L10719–L10733 | 8 | 2 | `tenantId` | 2 |
| 427 | `StockTransferLineProgress` | `stock_transfer_line_progress` | L10735–L10755 | 13 | 3 | `tenantId` | 2 |
| 428 | `ProductBatch` | `product_batches` | L10757–L10784 | 16 | 5 | `tenantId` | 4 |
| 429 | `StockTake` | `stock_takes` | L10786–L10808 | 13 | 4 | `tenantId` | 3 |
| 430 | `StockTakeLine` | `stock_take_lines` | L10810–L10827 | 10 | 3 | **NONE (Global / Child Join)** | 2 |
| 431 | `VariantAttribute` | `variant_attributes` | L10829–L10841 | 6 | 2 | `tenantId` | 2 |
| 432 | `VariantOption` | `variant_options` | L10843–L10853 | 5 | 1 | **NONE (Global / Child Join)** | 2 |
| 433 | `ProductVariant` | `product_variants` | L10855–L10875 | 12 | 3 | `tenantId` | 3 |
| 434 | `ProductVariantStock` | `product_variant_stocks` | L10877–L10888 | 5 | 2 | **NONE (Global / Child Join)** | 2 |
| 435 | `DiscountPlan` | `discount_plans` | L10890–L10904 | 7 | 3 | `tenantId` | 2 |
| 436 | `CustomerDiscountPlan` | `customer_discount_plans` | L10906–L10919 | 5 | 3 | `tenantId` | 3 |
| 437 | `RetailPromotion` | `retail_promotions` | L10921–L10943 | 16 | 2 | `tenantId` | 2 |
| 438 | `RetailCoupon` | `retail_coupons` | L10945–L10967 | 15 | 2 | `tenantId` | 3 |
| 439 | `RetailCouponRedemption` | `retail_coupon_redemptions` | L10969–L10982 | 7 | 2 | `tenantId` | 2 |
| 440 | `GiftCard` | `gift_cards` | L10984–L11003 | 11 | 3 | `tenantId` | 3 |
| 441 | `GiftCardTransaction` | `gift_card_transactions` | L11005–L11020 | 9 | 2 | `tenantId` | 2 |
| 442 | `SalesQuotation` | `sales_quotations` | L11022–L11052 | 20 | 5 | `tenantId` | 3 |
| 443 | `SalesQuotationDetail` | `sales_quotation_details` | L11054–L11071 | 11 | 2 | **NONE (Global / Child Join)** | 2 |
| 444 | `PosApprovalOverride` | `pos_approval_overrides` | L11073–L11091 | 12 | 2 | `tenantId` | 2 |
| 445 | `UserPosPin` | `user_pos_pins` | L11093–L11105 | 6 | 2 | `tenantId` | 2 |
| 446 | `PosAccountMapping` | `pos_account_mappings` | L11107–L11122 | 7 | 3 | `tenantId` | 3 |
| 447 | `IdempotencyKey` | `idempotency_keys` | L11128–L11148 | 13 | 0 | `tenantId` | 5 |
| 448 | `TenantSequence` | `tenant_sequences` | L11150–L11160 | 5 | 0 | `tenantId` | 3 |
