# MasterHRMS × Open Core HR & Business Suite — Complete Reverse-Engineering, Deduplication & Gap Report

**Date:** 2026-12-11  
**Audited Sources:** `open_core_hr_backend/`, `open_core_bs/`, `CMS/src/`, `server/src/`, `server/prisma/schema.prisma`, `czappstudio.com/docs/`  
**Mode:** Read-only empirical audit (no code modified or deleted).

---

## 1. Executive Summary & Health Scorecard

| Codebase / Metric | Verified Count | Key Diagnostic Finding |
| --- | ---: | --- |
| **`open_core_hr_backend`** (Laravel 11) | 396 routes · 66 controllers · 75 models · 145 views | Core HR + Field Monitoring (Live GPS, Timeline, Card View, Visits, SOS) + `AiChat` + 29 add-on hooks |
| **`open_core_bs`** (Laravel 12) | 1,016 routes · 135 controllers · 89 models · 333 views | Dynamic Role/Addon Menu Engine + Core HR + **6 Core Suites** (`SystemCore`, `AccountingCore`, `CRMCore`, `PMCore`, `WMSInventoryCore`, `AICore`) + 50 add-on hooks |
| **MasterHRMS CMS (`CMS/src/app`)** | **820** `page.tsx` files | **219** redirect/re-export shims, **16** major duplicate clusters (**~150+** redundant pages), **112** unassigned full pages, **52** Tenant items dumped in `"Undefined"` |
| **MasterHRMS Backend (`server/src`)** | **188** route files · **317** mounts · **371** Prisma models | Strongest backend coverage overall, but **27** mounted routers have **0** frontend UI, **7** live frontend pages hit **404/stubbed** endpoints, and legacy vs `/hr/*` dual routers cause data drift |
| **Critical Live UI Defects** | **7** Static Mock Pages · **7** Broken 404 API Seams · **31** Read-Only Shells | 4 static mock dashboards (`/leads-dashboard`, `/deals-dashboard`, `/support-dashboard`, `/finance-dashboard`) are **live in the Tenant/Partner sidebars right now** |
| **True Open Core Functional Gaps** | **15** Missing / Partial Add-on Flows | Field Monitoring (Live GPS, Route Timeline, Card View, SOS), Attendance Verification Masters (Geofence/IP/QR/Site/Break), Field Tasks, Journey Plans, Field Collections, Sales Targets, Disciplinary Appeals, SystemCore Posting Queue |

---

## 2. Reverse-Engineered Open Core Canonical Architecture (`open_core_hr_backend` + `open_core_bs`)

1. **Dynamic Single-Source Menu Engine (`MenuRegistrarService` + `RegistersMenuItems`)**: Every core suite & add-on registers its own menu tree with `priority`, `addon` gate, and `roles`/`permission` list. Zero `"Undefined"` catch-all sections.
2. **4 Role-Scoped Navigation Modes**: Super Admin (`MultiTenancyCore`), Business Suite / Tenant Admin (`verticalMenu.json` across `SystemCore`, `AccountingCore`, `CRMCore`, `WMSInventoryCore`, `PMCore`, `HRCore`, `Field Ops`, `AICore`), HR Panel (`hrMenu.json`), and Employee Self-Service (`employeeMenu.json` strictly `/me/*`).
3. **Standard UI Grammar**: Server-side DataTables + Right-Side Drawers (Offcanvas/Sheet) for Create/Edit/Detail/Approval + Reusable Dashboard Widgets (`stat-card`, `chart-widget`, `list-widget`, `progress-widget`) across 11 module dashboards.
4. **Event-Driven End-to-End Lifecycles**:
   - `CRMCore` Lead -> atomic convert -> `SystemCore` Customer + `CRMCore` Deal -> `SystemCore` SalesOrder -> `AccountingCore` Transaction + `PostingLog` (with retry UI).
   - `HRCore` Employee -> Attendance + Break + Regularization -> Approved Overtime + Unpaid Leave + Loan EMI -> `Payroll` Run -> `Payslip`.
   - `PMCore` Project -> `TaskSystem` Kanban + Timers -> `Timesheet` (`draft -> submitted -> approved -> invoiced`) -> Reports.
   - `WMSInventoryCore` Warehouse/Zone/Bin -> Stock Adjustment (`pending -> approved`) & Inter-Warehouse Transfer (`draft -> approved -> shipped/in_transit -> received`).

---

## 3. Complete Duplicate Pages Removal & Consolidation Matrix (16 Clusters)

| # | Domain Cluster | KEEP (Canonical Route) | REMOVE / REPLACE WITH REDIRECT | Root Cause / Empirical Evidence |
| --- | --- | --- | --- | --- |
| 1 | Employees | `/hr/employees` (+ `/new`, `/import`, `/[id]`), `/me/dashboard` | `/employees` (3,514L), `/employee-details` (1,259L), `/employee-dashboard` (1,587L MOCK), `/employee`, `/employee/dashboard` | `/employees` writes to legacy CMS passports; `/employee-dashboard` is static; `/me/employees` wraps HR Admin page! |
| 2 | Attendance, Shifts & Biometric | `/hr/attendance/*`, `/me/attendance/*`, `/tenant/biometric-sync` | `/attendance` (1,575L), `/attendance-employee` (611L), `/attendance-report` (405L), `/shifts` (1,318L), `/overtime` (509L), `/timesheets` (796L), `/biometric` (2,776L), `/biometric-sync`, `/shift-swap-requests`, `/work-from-home` | Dual legacy vs `/hr/attendance/*` implementations |
| 3 | Leave & Holidays | `/hr/leave/*`, `/hr/organization/holidays`, `/me/leave/*` | `/leave`, `/leave-types` (211L), `/leave-report`, `/holidays` (786L BROKEN 404), `/hr/leave/calendar` | Flat `/holidays` hits non-existent `POST/DELETE /workspace/holidays` |
| 4 | Payroll & Statutory | `/hr/payroll/*` (19 pages), `/me/payroll/*` | `/payroll` (2,248L), `/payroll-dashboard`, `/employee-payslips` (850L), `/payslip-report` (621L); fold `/provident-fund` under `/hr/payroll/statutory` | Legacy `/payroll` vs canonical `/api/v1/hr/payroll/*` |
| 5 | Employee Lifecycle & Exits | `/hr/lifecycle/*` (14 pages), `/hr/awards` | `/offboarding` (1,351L), `/resignation` (780L), `/termination` (649L), `/probation` (471L), `/promotions` (454L), `/warnings` (1,078L), `/awards` (redirects to `/login`!), `/notice-period-tracker`, `/hr/lifecycle/awards`, `/hr/employees/{exits,onboarding,transfers}` | Duplicate flat HR lifecycle pages |
| 6 | Recruitment (ATS) | `/hr/recruitment/*` (+ merge `/sourcing-campaigns`) | `/recruitment` (1,665L), `/recruitment-dashboard`, `/recruitment-analytics`, `/candidate-pipeline`, `/interview-scheduler`, `/offer-management`, `/referrals` (840L), `/campus-hiring`, `/hr/recruitment/{locations,rounds}` | 10 legacy flat ATS shells |
| 7 | Organization Masters | `/hr/organization/*` | `/departments` (677L), `/designations` (781L BROKEN 404), `/announcements` (1,179L), `/hr/organization/tree`; fix/merge `/notice-board` (BROKEN 404) | Flat `/designations` calls non-existent `/workspace/designations` |
| 8 | Performance & Training | `/hr/performance/*`, `/okr` (OKRs only), `/hr/training/*` | `/performance-appraisal` (BROKEN), `/performance-review` (BROKEN), `/performance-indicator` (BROKEN), `/certification-tracking`; merge `/training` (3,650L) into `/hr/training/*` | Flat performance pages hit stubbed/404 `/addons/okr/*` endpoints |
| 9 | Assets | `/hr/assets/*` (merge `/disposal` + `/asset-dashboard`) | `/assets` (2,161L), `/asset-register`, `/asset-analytics`, `/assignments`, `/hr/assets/depreciations` | `/assets` vs `/hr/assets` split |
| 10 | Documents, Files & Media | `/hr/documents/*`, scoped `/{hr,me,tenant,super}/files`, `/tenant/files/storage` | `/documents` (1,183L), `/hr/documents/document-templates`, `/hr/documents/{employee,requests}`, 7 `/media` & `/apps/file-manager/*` shims, `/tenant/files/storage/retention` | 11 redundant redirect shims + duplicate `/documents` |
| 11 | CRM, Sales, Inventory & Accounting | `/crm`, `/crm-dashboard`, `/contacts`, `/companies`, `/customers`, `/proposals`, `/invoices`, `/recurring-invoices`, `/pos`, `/products`, `/adjustments` (873L), `/transfers` (834L), `/purchases`, `/returns`, `/suppliers`, `/accounting`, `/expenses`, `/budgets` | `/leads` (RO), `/deals` (RO), `/leads-dashboard` (MOCK), `/deals-dashboard` (MOCK), `/clients` (dup), `/sales-quotes` (dup), `/stock-adjustment` (125L RO), `/stock-transfer` (125L RO), `/purchase-orders` (RO), `/purchase-return` (RO), `/credit-notes` (RO), `/vendors` (dup), `/pos-orders` (RO), `/cash-sales` (RO), `/delivery-notes` (RO), `/finance-dashboard` (rebuild live) | Sidebar points to read-only `/stock-adjustment` & `/stock-transfer` instead of full `/adjustments` & `/transfers` |
| 12 | Projects, Todo, Calendar, Chat, Email, Notes | `/projects`, scoped `/{hr,me,tenant}/{todo,calendar,chat}`, `/email`, `/apps/notes` | `/addons/projects`, `/tasks`, `/task-board`, `/apps/taskboard/*`, `/todo`, `/apps/todo/*`, `/calendar`, `/apps/calendar`, `/chat`, `/apps/chat/*`, `/apps/email`, `/notes` shim | 20+ legacy wrappers/shims |
| 13 | Tenant Admin, Settings, Webhooks & Typos | `/tenant/settings`, `/hr/settings`, `/tenant/users`, `/tenant/roles`, `/tenant/addon`, `/tenant/subscription`, `/tenant/domain`, `/tenant/integrations`, `/addons/webhook/*` | `/users`, `/tenant/addons`, `/addons`, `/marketplace`, `/settings` shim, `/settings/custom-domain`, `/settings/webhook`, `/outbound-webhooks`, `/tenet/*` (TYPO) | Literal `/tenet` typo + legacy `/integrations` (WooCommerce-only) |
| 14 | Reports, Analytics & AI | `/hr/reports/*`, `/smart-reports/*`, `/hr/analytics/people-ai`, `/addons/ai-assistant/*`, `/addons/ai-document/*` | `/ai-assistant`, 4 `/ai-*-insights`/`forecast` shims, `/hr-analytics`, `/daily-report`, `/leave-report`, duplicate flat `/*-report` pages, consolidate `/ai-settings` + `/ai-configuration` | Fragmented across 3 prefixes |
| 15 | Support, Helpdesk & Workflows | `/me/helpdesk`, `/support`, `/workflows`, `/workflow-approvals`, `/hr/approvals`, `/me/approvals` | `/helpdesk`, `/support-dashboard` (MOCK), `/tickets`, `/workflow-requests`, `/workflow-actions`, `/workflow-approval-levels` (MOCK), `/request-management` | `/support-dashboard` is static mock live in Tenant, Customer & Vendor sidebars |
| 16 | Portals, Super Admin & Auth | Canonical `/super/*`, `/login`, `/register`, `/super-login`, 34 Root UI pages | `/super/{api-docs,doc,docs,media,tenant-support-tickets}`, `/auth`, `/signup`, `/super06`, `/client`, `/client/dashboard`; replace `/customer/*` & `/vendor/*` raw re-exports | `/vendor/payments` re-exports internal `/expenses-report` |

---

## 4. Unassigned Pages Reassignment

- **Eliminate `TENANT_UNDEFINED_GROUPS` (52 items)** in `CMS/src/nav/tenant-sidebar.ts` by moving Sales/Purchase/Inventory extras into Sections 1 & 2, CRM/Projects/Assets extras into Sections 1/3/5, Finance/Tax extras into Section 4, AI Center into new Section 7 (`AI Hub`), and Workspace Control/System extras into Section 8 (`System & Administration`).
- **Wire Legitimate Orphaned Full Pages**:
  - **HR Sidebar**: `/hr/attendance/live`, `/hr/attendance/daily-reports`, `/hr/payroll/setup`, `/hr/lifecycle/notice-period`, `/hr/organization/certificate-branding`, `/hr/organization/career-page-seo`, `/hr/documents/categories`, `/hr/meetings/rooms`, `/hr/meetings/types`, `/hr/performance/indicator-categories`, `/hr/performance/reviews/schedule`, `/hr/recruitment/pipeline`, `/hr/recruitment/offer-templates`, `/hr/recruitment/candidate-onboarding`, `/hr/recruitment/check-items`, `/hr/recruitment/job-categories`, `/hr/recruitment/job-types`, `/hr/recruitment/candidate-sources`, `/hr/recruitment/interview-types`, `/sourcing-campaigns`, `/hr/training/types`, `/hr/training/employee-trainings/dashboard`, `/hr/employees/import`.
  - **ESS Sidebar**: `/me/approvals`, `/me/team/hub` (for managers), `/me/attendance/requests`, `/me/assets/dashboard`, `/me/permissions`, `/me/report-bug`.
  - **Tenant Admin Sidebar**: `/adjustments`, `/transfers`, `/tenant/files/storage`, `/tenant/files/security`, `/tenant/files/connectors`, `/tenant/files/webdav`, `/settings/invoice-templates`, `/settings/email-accounts`, `/ban-ip-address`, `/clear-cache`, `/cronjob`, `/workflows`.
  - **Super Admin Sidebar**: `/system-states`.

---

## 5. Critical Broken APIs, Static Mocks & Incomplete Flows

### Broken Frontend -> Backend API Seams (7 Confirmed 404 / Stubs)
1. `/hr/settings` 2FA (`POST /auth/2fa/generate`, `/auth/2fa/enable` -> 404; backend uses `/auth/2fa/totp/initiate`, `/auth/2fa/totp/confirm`).
2. `/notice-board` (`PUT/DELETE/POST /notice-board/notices/:id(/acknowledge)` -> 404; backend uses `/:id` without `/notices`, no `PUT`).
3. `/invoice/[id]` (`GET /settings/system` -> 404; backend is `/api/v1/settings/:scope/:group`).
4. `/expenses` Provident Fund tab (`/hrm-extensions/provident-funds` -> 404; backend is `/api/provident-funds`).
5. `/designations` (`/workspace/designations` -> 404).
6. `/holidays` (`POST/DELETE /workspace/holidays` -> 404).
7. `/performance-appraisal`, `/performance-indicator`, `/performance-review` (stubbed empty arrays & 404s on `/addons/okr/*`).

### 7 Static Mock Pages
Live in sidebars: `/leads-dashboard`, `/deals-dashboard`, `/support-dashboard`, `/finance-dashboard`.  
Orphaned: `/employee-dashboard`, `/it-admin-dashboard`, `/workflow-approval-levels`.

### 27 Unwired Backend Routers
15 feature routers with zero CMS UI (`diagrams`, `ebook`, `financial-goals`, `google-leads`, `job-board`, `newsletter`, `portfolio`, `request-management`, `restaurant-menu`, `resume-builder`, `retainer`, `roadmap-central`, `spreadsheet`, `time-tracker`, `contract-billing`) + 12 duplicate/infra routers (`two-factor-auth`, `document-types`, `hr-meetings`, `email`, `ecommerce`, `external-gateways`, `sidebar-menu`, `qz`, `docs`, `public-files`, `webdav`, `mobile-superapp`).

---

## 6. Missing Open Core Add-ons — Reverse-Engineered Blueprints

1. **`BreakSystem`**: `AttendanceBreak` model + start/stop break endpoints + auto-deduction in daily attendance calculation + Web Check-in & Mobile Attendance break timer.
2. **`GeofenceSystem`**: `GeofenceGroup` + `GeofenceZone` (radius 20–10,000m, max GPS accuracy, mock-location block) + map radius UI + punch validation.
3. **`IpAddressAttendance`**: `AttendanceIpGroup` + CIDR IPv4/IPv6 rules + server IP check on web/mobile check-in.
4. **`QRAttendance` & `DynamicQrAttendance`**: Static site `QrCodeGroup` checkpoints + rotating HMAC-TOTP `AttendanceKioskDevice` wall display.
5. **`SiteAttendance` & `LocationManagement`**: Client/project `WorkSite` + `EmployeeSiteAssignment` separate from company `Branch`.
6. **`FieldManager` Suite**: `UserDevice` (UID binding), `DeviceTelemetryLog` (GPS, battery, Wi-Fi, activity state), `SosAlert` (realtime Socket.IO alert + resolution), Live Location Map, Route Timeline replay, Card View telemetry, Client Map View, Visits & Compliance Reports.
7. **`FieldTask` & `JourneyPlans`**: GPS-tagged field tasks (List + Calendar + Map View) & daily/weekly customer beat plans.
8. **`PaymentCollection` & `SalesTarget`**: Field payment collection with receipt verification -> AccountingCore sync, plus employee/department Sales Targets & auto-calculated achievement.
9. **Core Suite Workflow Bridges**: Monthly Attendance Matrix Calendar, Web Check-in Station, Unified 9-Tab Employee Profile + 38-Event Lifecycle Timeline, Disciplinary Appeals, SystemCore Order-to-Accounting Posting History & Retry Queue, WMS Warehouse Zones/Bins & 4-Stage Transfers, PMCore Resource Capacity Planning + Timesheet-to-Invoice bridge, Mobile Offline Batch Sync (`clientEventId` idempotency), and Unified Data Import/Export Center.

---

## 7. Phased Execution Roadmap

1. **Phase 1**: Fix 7 broken 404 API seams + replace 4 live static mock dashboards + fix `/me/employees` & `/customer/*`/`/vendor/*` isolation bugs.
2. **Phase 2**: Remove ~150+ duplicate/legacy/typo pages with Next.js redirects so 1 canonical route owns each module.
3. **Phase 3**: Eliminate `"Undefined"` in `tenant-sidebar.ts`, wire all legitimate orphaned pages into `hr-sidebar.ts`, `employee-sidebar.ts`, `tenant-sidebar.ts`, `SuperShell.tsx`, and unify nav registries.
4. **Phase 4**: Complete partial end-to-end flows (CRM Kanban + Lead Conversion, WMS Zones + 4-Stage Transfers, PM Capacity + Timesheet Billing, SystemCore Posting Sync Queue, Attendance Matrix + Web Check-in, Employee 9-Tab Timeline, Disciplinary Appeals) & consolidate legacy duplicate backend routers.
5. **Phase 5**: Build the missing Open Core Add-on flows (`BreakSystem`, `GeofenceSystem`, `IpAddressAttendance`, `QRAttendance`/`DynamicQrAttendance`, `SiteAttendance`, `FieldManager` + SOS + Telemetry, `FieldTask`, `JourneyPlans`, `PaymentCollection`, `SalesTarget`) across Backend, Web CMS, and Mobile App.
