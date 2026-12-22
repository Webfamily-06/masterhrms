# MasterHRMS Information Architecture, Page Consolidation & Touchpoint Simplification Blueprint

**Audit Date:** 2026-12-22  
**Author:** `ia-optimizer` (Information Architecture & Touchpoint Simplification Architect)  
**Scope Audited (Read-Only):**  
- All `625` workspace `page.tsx` routes under `CMS/src/app/(workspace)/` (`745` total App Router pages in `CMS/src/app/`)
- Navigation manifests: `CMS/src/nav/hr-sidebar.ts` (`176` path items), `CMS/src/nav/employee-sidebar.ts` (`87` path items), `CMS/src/nav/tenant-sidebar.ts` (`375` path items), `CMS/src/nav/common-apps.ts`
- Redirect & rewrite layer: `CMS/next.config.ts` (`140` existing redirects)

---

## Executive Summary & Consolidation Scorecard

Today MasterHRMS ships **625 workspace `page.tsx` files**, of which **358** belong to core HRMS, Employee Self-Service, Tenant Administration, and Settings (`221` HR `/hr/*` · `102` Employee `/me/*` · `33` Tenant `/tenant/*` · `2` `/settings/*`) and **267** span ERP/CRM/POS/Finance, loose legacy HRM pages, and **36 unlinked UI-kit template demo pages** (`6,704` LOC).

The root cause of user fatigue ("too many pages, too many clicks, one dedicated page per setting/master type") is **five compounding IA anti-patterns** verified directly in source code:
1. **The "Launcher-Card Hub" Anti-Pattern:** Domain overview pages (`/hr/leave`, `/hr/payroll`, `/hr/recruitment`, `/hr/lifecycle`, `/hr/performance`, `/hr/training`) render summary cards that still bounce HR admins out to 5–34 separate single-purpose pages instead of hosting those views as lazy-loaded `?tab=` panels.
2. **Orphaned Already-Built ESS Hubs:** Seven tabbed Employee Portal hubs (`/me/attendance`, `/me/leave`, `/me/payroll`, `/me/lifecycle`, `/me/performance`, `/me/recruitment`, `/me/training`) **already exist in the codebase** (ranging from `219` to `869` LOC), yet **none of the 7 are linked in `employee-sidebar.ts`** — the sidebar instead exposes 87 fragmented leaf links.
3. **One `page.tsx` Per Lookup Master / Setting:** `60+` dedicated routes exist solely for small CRUD tables (`*-types`, `*-categories`, `*-templates`, `*-policies`, `*-sources`, `*-locations`, `*-rounds`, `*-rooms`, `*-check-items`) — several are literally 28-line wrappers around `SplitMasterCrud`.
4. **Triple-Duplicated Portal Wrappers & 4-Way Settings Split:** Shared Common Apps (Chat, Calendar, To-do, Files, Notifications) are cloned into **28 portal-specific wrapper pages** across `/hr/*`, `/me/*`, and `/tenant/*`, while Tenant/HR settings are fractured across **4 overlapping engines** (`/tenant/settings`, `/tenant/hrm-setup`, `/hr/settings/hr-policies`, and the 3,073-LOC `/hr/settings` monolith).
5. **Split-Brain Payroll Architecture:** Payroll spans **40 `page.tsx` files (`34,589` LOC)** and **34 sidebar items**, with **3 competing entry dashboards** (`/hr/payroll/dashboard`, `/hr/payroll`, `/hr/payroll/command-hub`) and **2 parallel execution engines** (`/api/payroll/cycles` 16-stage machine vs `/api/v1/hr/payroll/runs` Paydesk).

### Headline Before → After Targets (100% Route-Accounted)

| Portal / Scope | Before (`page.tsx`) | After: Tabbed Hubs | After: Kept `[id]` Detail/Canvas | After Total (`page.tsx`) | Page Reduction | Sidebar Links Before → After | `next.config.ts` Redirects Added |
| :--- | ---: | ---: | ---: | ---: | ---: | :---: | ---: |
| **HR Portal (`/hr/*`)** | **221** | **41** | **9** | **50** | **-77.4%** (-171) | `176 → 41` (-76.7%) | 161 (+10 shared apps) |
| **Employee Portal (`/me/*`)** | **102** | **22** | **0** | **22** | **-78.4%** (-80) | `87 → 22` (-74.7%) | 70 (+10 shared apps) |
| **Tenant Portal (`/tenant/*`)** | **33** | **10** | **0** | **10** | **-69.7%** (-23) | `44 → 10`* (-77.3%) | 15 (+8 shared apps) |
| **Shared `/settings/*`** | **2** | **0** | **0** | **0** | **-100.0%** (-2) | Merged into Hubs | 2 |
| **Subtotal (Core HRMS + Tenant)** | **358** | **73** | **9** | **82** | **-77.1%** (-276) | **-76%+ nav items** | **276 zero-break redirects** |
| **Shared Common Apps (Canonical)** | *(28 portal clones above)* | **6** (`/chat`, `/calendar`, `/todo`, `/email`, `/files`, `/notifications`) | **0** | **6** | Replaces 33 portal wrappers (incl. Customer/Vendor) | 6 shared apps (already patterned by `/email`) | Covered above |
| **Bonus: Loose HRM/Admin Duplicates** | **41** (in other 267) | **0** (absorbed into Hubs above) | **0** | **0** | **-100.0%** (-41) | Removes ~35 duplicate links from `tenant-sidebar.ts` | 41 redirects |
| **Bonus: Dead UI-Kit Demo Pages** | **36** (in other 267) | **0** (deleted; `0` nav links) | **0** | **0** | **-100.0%** (-36) | `0` (already unlinked) | 0 (delete demo routes) |
| **Grand Total Workspace Impact** | **625** | — | — | **~276** *(entire ERP+HRMS)* | **-349 pages (-55.8% workspace-wide)** | **2-level clean sidebar** | **317 total redirects** |

*\*Tenant Admin Administration + Apps + Setup links in `tenant-sidebar.ts`; combined with HR consolidation, `tenant-sidebar.ts` drops from `375` leaf links to `~155` (HR + Workspace Admin sections cut from `~195 → 51` hubs, `-73.8%`).*

```mermaid
flowchart LR
    subgraph Before["Current Fragmented IA (625 Workspace Pages)"]
        B1["221 HR Pages<br/>(40 Payroll, 34 Recruitment,<br/>17 Attendance, 15 Org, 15 Docs)"]
        B2["102 Employee Pages<br/>(7 Orphaned Hubs +<br/>22 HR Re-exports)"]
        B3["33 Tenant + 2 Settings<br/>(4-way Settings Split +<br/>6 File Admin Subpages)"]
        B4["28 Portal App Clones<br/>(Chat/Todo/Cal/Files x3)"]
        B5["77 Loose HRM &<br/>Dead UI-Kit Pages"]
    end

    subgraph Layer["Zero-Breakage Routing Layer"]
        R1["next.config.ts 301/308 Redirects<br/>Old Route -> /hub?tab=slug"]
        R2["Shared useUrlTab() Hook +<br/>next/dynamic Lazy Tab Panels"]
    end

    subgraph After["Target Hub-Based IA (82 Core + 6 Shared Apps)"]
        A1["41 HR Tabbed Hubs<br/>+ 9 Deep-Link [id] Details"]
        A2["22 Employee Tabbed Hubs<br/>(Zero Admin Leaks)"]
        A3["10 Tenant Admin Hubs<br/>(1 Master Settings Hub)"]
        A4["6 Canonical Shared Apps<br/>(/chat /calendar /todo<br/>/email /files /notifications)"]
    end

    B1 --> R1 --> A1
    B2 --> R1 --> A2
    B3 --> R1 --> A3
    B4 --> R1 --> A4
    B5 --> R1
    R1 --- R2
```

---

## 1. Forensic Audit of Fragmented Single-Setting & Single-Master Pages

Every route below was verified directly from `CMS/src/app/(workspace)/**/page.tsx`, `CMS/src/nav/*-sidebar.ts`, and `CMS/next.config.ts`.

### 1A. `*-types` & `*-categories` Dedicated Master Pages (14 Pages)

Creating an independent Next.js route and top-level sidebar entry for every 2-field master table violates Miller's Law and Hick's Law. Three recruitment masters (`candidate-sources`, `interview-types`, `job-types`) are literally identical **28-line wrappers** around `../_components/split-master-crud`.

| Current Route (`CMS/src/app/(workspace)...`) | LOC | Portal | In Sidebar? | Problem / Redundancy | Target Consolidated Location |
| :--- | ---: | :---: | :---: | :--- | :--- |
| `/hr/assets/types` | 417 | HR | HR, Tenant | Simple asset category master separated from `/hr/assets` | `/hr/assets?tab=types` |
| `/hr/documents/categories` | 585 | HR | HR, Tenant | Separated from Document Templates & Document Types | `/hr/documents/templates?tab=categories` |
| `/hr/documents/contract-types` | 754 | HR | Tenant only | Orphaned from `hr-sidebar.ts`; linked under Tenant Sales > Contracts! | `/hr/documents/templates?tab=contract-types` |
| `/hr/leave/types` | 939 | HR | HR, Tenant | Separated from Leave Policies & duplicated inside `/hr/settings?tab=leave-types` | `/hr/leave/setup?tab=types` |
| `/hr/meetings/types` | 515 | HR | HR, Tenant | Minor lookup table separated from `/hr/meetings` (3,123L) | `/hr/meetings?tab=types` |
| `/hr/organization/award-types` | 491 | HR | HR, Tenant | Placed under Organization instead of Engagement & Awards | `/hr/engagement?tab=award-types` |
| `/hr/organization/document-types` | 456 | HR | HR, Tenant | Placed under Organization instead of HR Documents | `/hr/documents/templates?tab=document-types` |
| `/hr/performance/goal-types` | 411 | HR | Tenant only | Linked under Tenant **Finance > Financial Goals > Category** (`af_category`)! | `/hr/performance/setup?tab=goal-types` |
| `/hr/performance/indicator-categories` | 607 | HR | HR, Tenant | Micro-master separated from `/hr/performance/indicators` | `/hr/performance/setup?tab=indicator-categories` |
| `/hr/recruitment/interview-types` | 28 | HR | HR, Tenant | 28-line `SplitMasterCrud` stub | `/hr/recruitment/setup?tab=interview-types` |
| `/hr/recruitment/job-types` | 28 | HR | HR, Tenant | 28-line `SplitMasterCrud` stub | `/hr/recruitment/setup?tab=job-types` |
| `/hr/recruitment/job-categories` | 408 | HR | HR, Tenant | Simple ATS taxonomy master | `/hr/recruitment/setup?tab=job-categories` |
| `/hr/training/types` | 772 | HR | HR, Tenant | Lookup table separated from `/hr/training` | `/hr/training?tab=types` |
| `/me/assets/types` | 74 | Employee | Employee | Read-only HR equipment catalog exposed as a full ESS page | Fold into "New Request" drawer on `/me/assets?tab=requests` |

### 1B. `*-templates`, `*-branding` & CRUD Editor Sub-Page Sprawl (17 Pages)

Template CRUDs routinely explode into **4 pages per template family** (`list`, `create/new`, `[id]`, `[id]/edit`) when a single tabbed **Templates Studio** with a slide-over/modal editor handles all of them cleanly (keeping only the 2,824-LOC full-canvas Certificate Designer as a dedicated route).

| Current Route | LOC | Portal | Consolidation Action | Target Location |
| :--- | ---: | :---: | :--- | :--- |
| `/hr/documents/templates` | 770 | HR | Canonical Templates Studio root | `/hr/documents/templates?tab=doc-templates` |
| `/hr/documents/templates/create` | 269 | HR | Convert to modal/drawer editor (`?action=new`) | `/hr/documents/templates?tab=doc-templates&action=new` |
| `/hr/documents/templates/[id]` | 197 | HR | Convert to slide-over preview (`?id=`) | `/hr/documents/templates?tab=doc-templates&id=:id` |
| `/hr/documents/templates/[id]/edit` | 298 | HR | Convert to drawer edit mode (`&mode=edit`) | `/hr/documents/templates?tab=doc-templates&id=:id&mode=edit` |
| `/hr/documents/contract-templates` | 730 | HR | Merge as tab in Documents Templates Studio | `/hr/documents/templates?tab=contract-templates` |
| `/hr/documents/contract-templates/create` | 227 | HR | Convert to modal/drawer editor | `/hr/documents/templates?tab=contract-templates&action=new` |
| `/hr/documents/contract-templates/[id]` | 192 | HR | Convert to slide-over preview | `/hr/documents/templates?tab=contract-templates&id=:id` |
| `/hr/documents/contract-templates/[id]/edit` | 251 | HR | Convert to drawer edit mode | `/hr/documents/templates?tab=contract-templates&id=:id&mode=edit` |
| `/hr/organization/certificate-templates` | 647 | HR | Move out of Org into Documents Templates Studio | `/hr/documents/templates?tab=certificate-templates` |
| `/hr/organization/certificate-branding` | 799 | HR | Merge beside Certificate Templates | `/hr/documents/templates?tab=certificate-branding` |
| `/hr/recruitment/offer-templates` | 871 | HR | Merge into Recruitment Setup Hub | `/hr/recruitment/setup?tab=offer-templates` |
| `/hr/recruitment/offer-templates/new` | 8 | HR | 8-line wrapper -> drawer action | `/hr/recruitment/setup?tab=offer-templates&action=new` |
| `/hr/recruitment/offer-templates/[id]` | 153 | HR | Preview drawer | `/hr/recruitment/setup?tab=offer-templates&id=:id` |
| `/hr/recruitment/offer-templates/[id]/edit` | 11 | HR | 11-line wrapper -> drawer edit mode | `/hr/recruitment/setup?tab=offer-templates&id=:id&mode=edit` |
| `/hr/payroll/payslips/template` | 1,091 | HR | Merge into Payslips Hub | `/hr/payroll/payslips?tab=template` |
| `/tenant/mail-templates` | 706 | Tenant | Merge into Master Workspace Settings | `/tenant/settings?tab=mail-templates` |
| `/settings/invoice-templates` | 796 | Shared | Merge into Master Workspace Settings | `/tenant/settings?tab=invoice-templates` |

### 1C. `*-policies`, `*-setup`, `*-settings` & Configuration Fragmentation (35+ Pages)

Settings are the single worst UX pain point across Tenant Admin and HR:
- **`/tenant/settings` (41L)** renders `HzSettingsOverview` ("18 Categories") + `TenantSystemSettingsConsole mode="tenant"` (`2,582` LOC with 11 sections: `system`, `company`, `brand`, `currency`, `email`, `email_notifications`, `working_days`, `ip_restriction`, `noc`, `experience_certificate`, `joining_letter`).
- **`/tenant/hrm-setup` (8L)** renders `<TenantSystemSettingsConsole mode="hrm-setup" />` — the exact same component!
- **`/hr/settings/hr-policies` (8L)** is labeled **"HR Policies"** in the sidebar yet renders `<TenantSystemSettingsConsole mode="hr" />` — the exact same component again!
- **`/hr/settings` (3,073L)** is a completely separate 15-section monolith (`organization`, `company-profile`, `workspace-branding`, `workspace`, `system-settings`, `leave-types`, `departments`, `approvals`, `salary-settings`, `invoice-settings`, `custom-fields`, `config-hub`, `ai-settings`, `security`, `email`) that **duplicates 10 settings already owned by `/tenant/settings`, `/hr/leave/types`, `/hr/organization/departments`, `/hr/payroll/settings`, and `/settings/invoice-templates`**!
- **`/hr/payroll/setup` (299L)** duplicates `/hr/payroll/settings` (1,204L), links directly to `/hr/payroll/settings` in its own header (`"Open Full All-India Settings Center"`), and **silently drops its EPF/ESI rate fields on save** (`saveSettingsMutation` lines 51–57 only posts `{ cutoffDay, bankFormat, statutoryAutoDeduction: true }`).

Other scattered setup/policy pages that belong inside parent module Setup Hubs:
- **Attendance Setup (4 pages):** `/hr/attendance/shifts` (882L), `/hr/attendance/policies` (870L), `/hr/attendance/verification` (678L), `/hr/attendance/devices` (286L) → **`/hr/attendance/setup`**
- **Leave Setup (2 pages):** `/hr/leave/types` (939L), `/hr/leave/policies` (1,381L) → **`/hr/leave/setup`**
- **Recruitment Setup (10 pages):** `offer-templates*` (4), `job-categories`, `job-types`, `job-locations` (751L), `candidate-sources` (28L), `interview-types` (28L), `interview-rounds` (667L), `career-site` (188L), `career` (8L), plus `/hr/organization/career-page-seo` (383L) → **`/hr/recruitment/setup`**
- **Onboarding Setup (2 pages):** `/hr/recruitment/onboarding-checklists` (641L), `/hr/recruitment/check-items` (713L) → tabs inside **`/hr/recruitment/onboarding`**
- **Performance Setup (4 pages):** `/hr/performance/cycles` (497L), `indicators` (791L), `indicator-categories` (607L), `goal-types` (411L) → **`/hr/performance/setup`**
- **Meetings Setup (2 pages):** `/hr/meetings/rooms` (980L), `types` (515L) → tabs inside **`/hr/meetings`**
- **Payroll Setup & GL (4 pages):** `/hr/payroll/setup` (299L), `settings` (1,204L), `accounting-sync` (793L), `cost-allocation` (650L) → **`/hr/payroll/settings`**
- **Tenant Storage Admin (5 pages):** `/tenant/files/storage` (1,677L), `storage/retention` (20L client redirect), `security` (537L), `connectors` (377L), `webdav` (294L) → **`/tenant/storage`**
- **Tenant Workspace Settings (6 pages):** `/tenant/settings`, `domain` (20L), `hrm-setup` (8L), `mail-settings` (44L), `mail-templates` (706L), `/settings/invoice-templates` (796L) → **`/tenant/settings`**

### 1D. Mega-Domain Subpage Explosion Summary

| Domain (`CMS/src/app/(workspace)/...`) | Current `page.tsx` | Total LOC | Sidebar Links | Target Hubs (+ Details) | Reduction |
| :--- | ---: | ---: | ---: | :---: | ---: |
| `hr/payroll/*` | **40** | 34,589 | 34 (HR) / 35 (Ten) | **7 Hubs + 1 Detail** (`8`) | **-80.0%** |
| `hr/recruitment/*` | **34** | 14,997 | 23 | **4 Hubs + 2 Details** (`6`) | **-82.4%** |
| `hr/attendance/*` | **17** | 10,775 | 16 | **4 Hubs** (`4`) | **-76.5%** |
| `hr/organization/*` | **15** | 11,430 | 13 | **2 Hubs + 1 Canvas** (`3`) | **-80.0%** |
| `hr/documents/*` | **15** | 9,544 | 9 | **2 Hubs** (`2`) | **-86.7%** |
| `hr/lifecycle/*` | **14** | 11,269 | 13 | **3 Hubs** (`3`) | **-78.6%** |
| `hr/performance/*` + `hr/talent/*` | **14** | 7,285 | 11 | **3 Hubs + 1 Detail** (`4`) | **-71.4%** |
| `hr/training/*` | **11** | 6,397* | 7 | **1 Hub + 1 Detail** (`2`) | **-81.8%** |
| `hr/reports/*` | **10** | 895 | 10 | **1 Hub** (`1`) | **-90.0%** |
| `hr/leave/*` | **6** | 9,949 | 6 | **2 Hubs** (`2`) | **-66.7%** |
| `me/attendance/*` | **11** | 3,571 | 10 | **1 Hub** (`1`) | **-90.9%** |
| `me/lifecycle/*` + `me/awards` | **11** | 1,401 | 9 | **2 Hubs** (`2`) | **-81.8%** |
| `me/payroll/*` + `me/benefits` | **9** | 3,710 | 8 | **2 Hubs** (`2`) | **-77.8%** |
| `me/recruitment/*` | **8** | 1,100 | 5 | **2 Hubs** (`2`) | **-75.0%** |
| `me/leave/*` | **6** | 3,642 | 5 | **1 Hub** (`1`) | **-83.3%** |
| `me/performance/*` + `career-skills` | **7** | 1,653 | 6 | **1 Hub** (`1`) | **-85.7%** |
| `tenant/files/*` | **6** | 2,914 | 6 | **1 Hub** (+ shared `/files`) | **-83.3%** |

*\*Excludes the orphaned `3,650`-LOC `/training/page.tsx` sitting at workspace root.*

### 1E. Employee Portal (`/me/*`) Structural Defects: 7 Orphaned Hubs + 22 HR Re-Exports

1. **7 Already-Built Tabbed Hubs Completely Unlinked in `employee-sidebar.ts`:**
   - `/me/attendance` (`869L`, tabs: `log | calendar | requests | tools`, inline Check-In/Out + Break + Regularize modal)
   - `/me/leave` (`422L`, tabs: `requests | balances | modules`, inline Apply Leave modal)
   - `/me/payroll` (`772L`, tabs: `slip | history | statutory | modules`, inline Ask Payroll modal)
   - `/me/lifecycle` (`305L`, tabs: career timeline & lifecycle modules)
   - `/me/performance` (`282L`, tabs: overview, reviews, goals)
   - `/me/recruitment` (`296L`, tabs: internal jobs, referrals, interviews)
   - `/me/training` (`219L`, tabs: enrollments & learning catalog)
   - **Immediate Quick Win:** Wiring these 7 existing hubs into `employee-sidebar.ts` and embedding the remaining leaf components as `?tab=` panels eliminates **50+ employee routes** with minimal new UI code.
2. **22 `/me/*` Pages Are 6-Line Raw Re-Exports of `/hr/*` Admin Pages:**
   - `/me/assets`, `/me/attendance/policies`, `/me/attendance/shifts`, `/me/documents`, `/me/documents/acknowledgements`, `/me/documents/contracts`, `/me/leave/policies`, `/me/lifecycle/complaints`, `/me/lifecycle/promotions`, `/me/lifecycle/resignation`, `/me/lifecycle/transfers`, `/me/lifecycle/trips`, `/me/lifecycle/warnings`, `/me/organization/announcements`, `/me/organization/holidays`, `/me/performance/goals`, `/me/performance/reviews`, `/me/recruitment/job-postings`, `/me/training/programs`, `/me/training/sessions`, `/me/training/trainings`, `/me/zoom-meetings`.
   - Many leak admin-oriented language or unnecessary columns; converting them into scoped ESS tab components inside the 22 Employee Hubs cleans up both UX and RBAC safety.
3. **5 Leaked HR Master / Accounting Pages in ESS:**
   - `/me/assets/depreciations` (`86L` — employees do not manage corporate asset depreciation!)
   - `/me/assets/types` (`74L` — equipment taxonomy table)
   - `/me/performance/indicators` (`80L` — HR rubric master)
   - `/me/recruitment/interview-rounds` (`75L`, orphaned — HR stage config)
   - `/me/recruitment/job-locations` (`73L`, orphaned — branch list)

### 1F. Cross-Portal Common App Triplication (28 Wrapper Pages in HR/ME/Tenant + 5 in Customer/Vendor)

`CMS/src/nav/common-apps.ts` **already solved this pattern for Mail** by pointing all 4 portals (`tenant`, `hr`, `me`, `manager`) to a single canonical `/email` page. Yet Chat, Calendar, To-do, Files, and Notifications were duplicated across portal prefixes:
- **Chat (`14` identical 9-line `UnifiedChatApp` wrappers):** `/hr/chat{,/groups,/contacts,/calls}`, `/me/chat{,/groups,/contacts,/calls}`, `/tenant/chat{,/groups,/contacts,/calls}`, `/customer/messenger`, `/vendor/chat` (+ 3 legacy stubs at `/apps/chat/*`).
- **To-do (`6` identical 8–9 line `UnifiedTodoApp` wrappers):** `/hr/todo{,/gantt}`, `/me/todo{,/gantt}`, `/tenant/todo{,/gantt}`.
- **Calendar (`4` identical 8-line `UnifiedCalendarApp` wrappers):** `/calendar`, `/hr/calendar`, `/me/calendar`, `/tenant/calendar`.
- **Files (`3` identical 9-line `UnifiedFileManager` wrappers + `/vendor/files`):** `/hr/files`, `/me/files`, `/tenant/files`.
- **Notifications (`2` identical 14-line `WorkspaceNotificationCenter` wrappers):** `/hr/notifications`, `/me/notifications`.
- **Profile (`2` duplicates):** `/hr/profile` (6L -> `/profile`), `/profile` (696L).

**Fix:** Follow `/email`'s proven pattern — host **6 canonical shared workspace pages** (`/chat`, `/calendar`, `/todo`, `/email`, `/files`, `/notifications`) that derive portal scope from the active user session context, deleting **28 redundant `page.tsx` wrappers** across HR/ME/Tenant (`33` including Customer/Vendor/Apps).

### 1G. Dead UI-Kit & Template Demo Pages Shipped in Production (36 Pages, 6,704 LOC)

Zero sidebar links reference any of these 36 legacy Dreams/template showcase pages residing directly under `CMS/src/app/(workspace)/` — they bloat build time, route manifests, and bundle analysis and should be **deleted outright**:
- **24 `/ui-*` pages:** `/ui-accordion`, `/ui-alerts`, `/ui-avatar`, `/ui-badges`, `/ui-breadcrumb`, `/ui-buttons`, `/ui-buttons-group`, `/ui-cards`, `/ui-clipboard`, `/ui-collapse`, `/ui-colors`, `/ui-dragula`, `/ui-dropdowns`, `/ui-grid`, `/ui-images`, `/ui-lightbox`, `/ui-modals`, `/ui-nav-tabs`, `/ui-offcanvas`, `/ui-pagination`, `/ui-popovers`, `/ui-progress`, `/ui-rangeslider`, `/ui-typography`
- **5 `/chart-*` pages:** `/chart-apex`, `/chart-c3`, `/chart-flot`, `/chart-js`, `/chart-morris`
- **4 `/form-*` pages:** `/form-editors`, `/form-elements`, `/form-pickers`, `/form-select2` *(Note: keep `/forms` — that is the active 1,424-LOC Form Builder!)*
- **3 table/state showcase pages:** `/tables-basic`, `/data-tables`, `/system-states`

---

## 2. Exact Before → After Consolidation Map (100% Accounted)

Every single one of the **221 HR**, **102 Employee**, **33 Tenant**, and **2 `/settings/*`** `page.tsx` routes is mapped below with **zero omitted routes** and **zero broken bookmarks** via `next.config.ts` redirects + `?tab=` query-param routing.

### 2A. HR Portal Consolidation Map (`221` → `41` Tabbed Hubs + `9` Detail/Canvas Routes = `50` Total Pages, `-77.4%`)

| # | Target Hub Route (After) | Page Type | Tabs Inside Hub (`?tab=`) | Current Pages Absorbed & Redirected (Before) | Before → After |
| :-: | :--- | :---: | :--- | :--- | :---: |
| **1** | `/hr/dashboard` | Hub | `overview`, `employees`, `attendance`, `payroll` | `/hr/dashboard`, `/hr` *(+ absorbs `/hrm` & `/hrm-dashboard`)* | `2 → 1` |
| **2** | `/hr/approvals` | Hub | `inbox`, `leave`, `attendance`, `payroll`, `profile-changes` | `/hr/approvals`, `/hr/requests/profile-changes` | `2 → 1` |
| **3** | `/hr/employees` | Hub | `directory`, `import` *(+ Quick-Add 2-Step Drawer `?action=new`)* | `/hr/employees`, `/hr/employees/new`, `/hr/employees/import` | `3 → 1` |
| *D1* | `/hr/employees/[id]` | Detail | Employee 360 (`overview`, `employment`, `payroll`, `docs`, `assets`, `lifecycle`, `?mode=edit`) | `/hr/employees/[id]`, `/hr/employees/[id]/edit` | `2 → 1` |
| **4** | `/hr/organization` | Hub | `chart`, `branches`, `departments`, `designations`, `manager-changes` | `/hr/organization`, `/hr/organization/structure`, `/hr/organization/branches`, `/hr/organization/departments`, `/hr/organization/designations`, `/hr/organization/manager-changes` | `6 → 1` |
| **5** | `/hr/organization/communications` | Hub | `announcements`, `holidays`, `suggestions` | `/hr/organization/announcements`, `/hr/organization/holidays`, `/hr/organization/suggestions` *(+ `/notice-board`, `/suggestion-box`)* | `3 → 1` |
| *D2* | `/hr/organization/certificate-designer/[templateId]` | Canvas | Full-screen drag-and-drop certificate designer (`2,824L`) | `/hr/organization/certificate-designer/[templateId]` | `1 → 1` |
| **6** | `/hr/attendance` | Hub | `live`, `matrix`, `records`, `daily-reports`, `smart` | `/hr/attendance`, `/hr/attendance/records`, `/hr/attendance/matrix`, `/hr/attendance/live`, `/hr/attendance/daily-reports`, `/hr/attendance/smart` | `6 → 1` |
| **7** | `/hr/attendance/requests` | Hub | `regularizations`, `wfh`, `overtime`, `shift-swaps`, `timesheets` | `/hr/attendance/regularizations`, `/hr/attendance/wfh`, `/hr/attendance/overtime`, `/hr/attendance/shift-swaps`, `/hr/attendance/timesheets`, `/hr/attendance/timesheet` | `6 → 1` |
| **8** | `/hr/attendance/setup` | Hub | `shifts`, `policies`, `verification`, `devices` | `/hr/attendance/shifts`, `/hr/attendance/policies`, `/hr/attendance/verification`, `/hr/attendance/devices` | `4 → 1` |
| **9** | `/hr/attendance/kiosk` | Hub | Standalone full-screen shop-floor shared kiosk terminal | `/hr/attendance/kiosk` | `1 → 1` |
| **10** | `/hr/leave` | Hub | `applications`, `balances`, `encashment-compoff` | `/hr/leave`, `/hr/leave/applications`, `/hr/leave/balances`, `/hr/leave/encashment-compoff` | `4 → 1` |
| **11** | `/hr/leave/setup` | Hub | `types`, `policies` | `/hr/leave/types`, `/hr/leave/policies` | `2 → 1` |
| **12** | `/hr/field` | Hub | `monitoring`, `sales-ops` | `/hr/field/monitoring`, `/hr/field/sales-ops` | `2 → 1` |
| **13** | `/hr/recruitment` | Hub | `overview`, `jobs` (`?action=new` drawer), `campus`, `referrals`, `sourcing` | `/hr/recruitment`, `/hr/recruitment/dashboard`, `/hr/recruitment/job-postings`, `/hr/recruitment/job-postings/new`, `/hr/recruitment/campus`, `/hr/recruitment/referrals` *(+ `/sourcing-campaigns`)* | `6 → 1` |
| *D3* | `/hr/recruitment/job-postings/[id]` | Detail | Job Requisition 360 + inline `?mode=edit` & applicants | `/hr/recruitment/job-postings/[id]`, `/hr/recruitment/job-postings/[id]/edit` | `2 → 1` |
| **14** | `/hr/recruitment/hiring` | Hub | `pipeline`, `candidates`, `interviews` (`&id=` drawer), `assessments`, `offers` (`&id=` drawer) | `/hr/recruitment/pipeline`, `/hr/recruitment/candidates`, `/hr/recruitment/interviews`, `/hr/recruitment/interviews/[id]`, `/hr/recruitment/assessments`, `/hr/recruitment/offers`, `/hr/recruitment/offers/[id]` | `7 → 1` |
| *D4* | `/hr/recruitment/candidates/[id]` | Detail | Candidate 360 (resume, stage progression, interviews, offer, 1-click Hire) | `/hr/recruitment/candidates/[id]` | `1 → 1` |
| **15** | `/hr/recruitment/onboarding` | Hub | `tracker` (`&id=` drawer), `preboarding`, `checklists`, `check-items` | `/hr/recruitment/onboarding`, `/hr/recruitment/candidate-onboarding`, `/hr/recruitment/candidate-onboarding/[id]`, `/hr/recruitment/preboarding`, `/hr/recruitment/onboarding-checklists`, `/hr/recruitment/check-items` | `6 → 1` |
| **16** | `/hr/recruitment/setup` | Hub | `offer-templates`, `job-categories`, `job-types`, `job-locations`, `candidate-sources`, `interview-types`, `interview-rounds`, `career-site` (incl. SEO) | `/hr/recruitment/offer-templates`, `/hr/recruitment/offer-templates/new`, `/hr/recruitment/offer-templates/[id]`, `/hr/recruitment/offer-templates/[id]/edit`, `/hr/recruitment/job-categories`, `/hr/recruitment/job-types`, `/hr/recruitment/job-locations`, `/hr/recruitment/candidate-sources`, `/hr/recruitment/interview-types`, `/hr/recruitment/interview-rounds`, `/hr/recruitment/career-site`, `/hr/recruitment/career`, `/hr/organization/career-page-seo` | `13 → 1` |
| **17** | `/hr/lifecycle` | Hub | `overview`, `probation`, `promotions`, `transfers`, `trips` (`&tripId=` expenses drawer) | `/hr/lifecycle`, `/hr/lifecycle/probation`, `/hr/lifecycle/promotions`, `/hr/lifecycle/transfers`, `/hr/lifecycle/trips`, `/hr/lifecycle/trips/[id]/expenses` | `6 → 1` |
| **18** | `/hr/lifecycle/relations` | Hub | `warnings`, `appeals`, `complaints` | `/hr/lifecycle/warnings`, `/hr/lifecycle/appeals`, `/hr/lifecycle/complaints` | `3 → 1` |
| **19** | `/hr/lifecycle/exits` | Hub | `resignations`, `notice-period`, `clearances`, `terminations`, `alumni` | `/hr/lifecycle/exits`, `/hr/lifecycle/resignations`, `/hr/lifecycle/notice-period`, `/hr/lifecycle/terminations`, `/hr/lifecycle/exit-intelligence` | `5 → 1` |
| **20** | `/hr/performance` | Hub | `overview`, `goals`, `feedback`, `pip`, `succession-skills` | `/hr/performance`, `/hr/performance/goals`, `/hr/performance/feedback`, `/hr/performance/pip`, `/hr/talent/succession-skills` *(+ `/okr`)* | `5 → 1` |
| **21** | `/hr/performance/appraisals` | Hub | `appraisals`, `reviews` (`&action=schedule` modal), `calibration` | `/hr/performance/appraisals`, `/hr/performance/reviews`, `/hr/performance/reviews/schedule` | `3 → 1` |
| *D5* | `/hr/performance/reviews/[id]` | Detail | Review Detail + Conduct Scorecard (`?mode=conduct`) | `/hr/performance/reviews/[id]`, `/hr/performance/reviews/[id]/conduct` | `2 → 1` |
| **22** | `/hr/performance/setup` | Hub | `cycles`, `indicators`, `indicator-categories`, `goal-types` | `/hr/performance/cycles`, `/hr/performance/indicators`, `/hr/performance/indicator-categories`, `/hr/performance/goal-types` | `4 → 1` |
| **23** | `/hr/training` | Hub | `overview`, `programs`, `sessions` (`&id=` drawer), `enrollments` (`&id=` drawer), `certifications`, `types` | `/hr/training`, `/hr/training/employee-trainings/dashboard`, `/hr/training/programs`, `/hr/training/types`, `/hr/training/sessions`, `/hr/training/sessions/[id]`, `/hr/training/employee-trainings`, `/hr/training/employee-trainings/[id]`, `/hr/training/trainings`, `/hr/training/certifications` *(+ `/training`, `/learning-analytics`)* | `10 → 1` |
| *D6* | `/hr/training/programs/[id]` | Detail | Program Curriculum, Enrolled Roster & Linked Sessions | `/hr/training/programs/[id]` | `1 → 1` |
| **24** | `/hr/engagement` | Hub | `pulse-kudos`, `awards`, `award-types` | `/hr/engagement`, `/hr/awards`, `/hr/organization/award-types` | `3 → 1` |
| **25** | `/hr/payroll` | Hub | `overview`, `calendar`, `autopilot`, `simulator` | `/hr/payroll`, `/hr/payroll/dashboard`, `/hr/payroll/calendar`, `/hr/payroll/autopilot`, `/hr/payroll/simulator` | `5 → 1` |
| **26** | `/hr/payroll/runs` | Hub | `regular` (4-Step Wizard), `variable-inputs`, `approvals`, `off-cycle`, `final-pay`, `contractors` | `/hr/payroll/runs`, `/hr/payroll/command-hub`, `/hr/payroll/variable-inputs`, `/hr/payroll/approvals`, `/hr/payroll/off-cycle`, `/hr/payroll/final-pay`, `/hr/payroll/contractors` | `7 → 1` |
| *D7* | `/hr/payroll/runs/[id]` | Detail | Single Run Cockpit (`sheet`, `summary`, `bridge`, `2fa-release`) | `/hr/payroll/runs/[id]`, `/hr/payroll/runs/[id]/bridge` | `2 → 1` |
| **27** | `/hr/payroll/disbursements` | Hub | `batches` (`&batchId=` drawer), `routing`, `bank-accounts`, `top-up`, `billing` | `/hr/payroll/disbursements`, `/hr/payroll/disbursements/routing`, `/hr/payroll/disbursements/[id]/tracking`, `/hr/payroll/bank-accounts`, `/hr/payroll/bank-accounts/top-up`, `/hr/payroll/billing` | `6 → 1` |
| **28** | `/hr/payroll/payslips` | Hub | `payslips`, `insights`, `template` | `/hr/payroll/payslips`, `/hr/payroll/payslips/insights`, `/hr/payroll/payslips/template` | `3 → 1` |
| **29** | `/hr/payroll/compensation` | Hub | `employee-salaries`, `structures`, `components`, `shift-rules`, `increments`, `loans-reimbursements`, `ewa` | `/hr/payroll/compensation`, `/hr/payroll/employee-salaries`, `/hr/payroll/salaries`, `/hr/payroll/structures`, `/hr/payroll/components`, `/hr/payroll/components/shift-rules`, `/hr/payroll/reimbursements-loans`, `/hr/payroll/ewa` | `8 → 1` |
| **30** | `/hr/payroll/tax` | Hub | `tds-declarations`, `year-end`, `statutory-programs`, `forms`, `registers` | `/hr/payroll/tax`, `/hr/payroll/tax/year-end`, `/hr/payroll/statutory-programs`, `/hr/payroll/forms`, `/hr/payroll/statutory-registers` *(+ `/provident-fund`)* | `5 → 1` |
| **31** | `/hr/payroll/settings` | Hub | `quick-setup`, `statutory-rules`, `accounting-sync`, `cost-allocation` | `/hr/payroll/settings`, `/hr/payroll/setup`, `/hr/payroll/accounting-sync`, `/hr/payroll/cost-allocation` | `4 → 1` |
| **32** | `/hr/benefits` | Hub | `insurance`, `nps`, `esop`, `claims` | `/hr/benefits` | `1 → 1` |
| **33** | `/hr/compliance` | Hub | `posh-calendar`, `clra` | `/hr/compliance/posh-calendar`, `/hr/compliance/clra` | `2 → 1` |
| **34** | `/hr/plant-operations` | Hub | `visitor-gate`, `canteen`, `uniform-ppe` | `/hr/plant-operations` | `1 → 1` |
| **35** | `/hr/assets` | Hub | `register`, `requests-maintenance`, `depreciation`, `disposal`, `types` | `/hr/assets`, `/hr/assets/requests-maintenance`, `/hr/assets/depreciation`, `/hr/assets/types` *(+ `/asset-dashboard`, `/disposal`)* | `4 → 1` |
| *D8* | `/hr/assets/[id]` | Detail | Asset Lifecycle, Assignment History & QR Label | `/hr/assets/[id]` | `1 → 1` |
| **36** | `/hr/meetings` | Hub | `meetings`, `video`, `action-items`, `rooms`, `types` | `/hr/meetings`, `/hr/zoom-meetings`, `/hr/meetings/action-items`, `/hr/meetings/rooms`, `/hr/meetings/types` | `5 → 1` |
| *D9* | `/hr/meetings/[id]` | Detail | Shareable Meeting Room, Agenda, Minutes & Action Items | `/hr/meetings/[id]` | `1 → 1` |
| **37** | `/hr/documents` | Hub | `vault`, `contracts`, `letters`, `acknowledgements`, `compliance` | `/hr/documents`, `/hr/documents/contracts`, `/hr/documents/letters`, `/hr/documents/acknowledgements`, `/hr/documents/compliance` | `5 → 1` |
| **38** | `/hr/documents/templates` | Hub | `doc-templates`, `contract-templates`, `certificate-templates`, `certificate-branding`, `categories`, `contract-types`, `document-types` | `/hr/documents/templates{,/create,/[id],/[id]/edit}`, `/hr/documents/contract-templates{,/create,/[id],/[id]/edit}`, `/hr/documents/categories`, `/hr/documents/contract-types`, `/hr/organization/document-types`, `/hr/organization/certificate-templates`, `/hr/organization/certificate-branding` | `13 → 1` |
| **39** | `/hr/reports` | Hub | `headcount`, `attrition`, `attendance`, `leave`, `payroll`, `performance`, `recruitment`, `training`, `statutory`, `custom` | All 10 `/hr/reports/*` pages *(+ absorbs `/attendance-report`, `/employee-report`, `/payslip-report`)* | `10 → 1` |
| **40** | `/hr/analytics` | Hub | `people-ai`, `ai-agents` | `/hr/analytics/people-ai`, `/hr/ai-agents` | `2 → 1` |
| **41** | `/hr/settings` | Hub | `hr-policies`, `working-days`, `letters-noc`, `reminders`, `approvals`, `integrations`, `whatsapp-bot` *(strips duplicate Company/Brand/Invoice/Email tabs owned by `/tenant/settings`!)* | `/hr/settings`, `/hr/settings/hr-policies`, `/hr/settings/reminders`, `/hr/integrations/enterprise`, `/hr/communications/whatsapp-bot` | `5 → 1` |
| *—* | **Shared Common Apps** | Shared | Canonical cross-portal routes (`/chat`, `/calendar`, `/todo`, `/files`, `/notifications`, `/profile`) | `/hr/chat{,/groups,/contacts,/calls}`, `/hr/calendar`, `/hr/todo{,/gantt}`, `/hr/files`, `/hr/notifications`, `/hr/profile` | `10 → 0` under `/hr` |
| | **HR TOTAL** | | **41 Tabbed Hubs + 9 Deep-Link Details = 50 `/hr/*` Pages** | **221 `/hr/*` pages accounted (`0` unmapped)** | **221 → 50 (-77.4%)** |

> [!TIP]
> **Missing HR Helpdesk Gap Identified:** Currently `hr-sidebar.ts` has **zero link to employee support tickets** (`/me/helpdesk` is only in Employee & Tenant sidebars). During Wave 1, either add a `helpdesk` tab inside `/hr/approvals` (or `/hr/lifecycle/relations`) or promote a dedicated `/hr/helpdesk` queue so HR agents can triage employee tickets without switching portals.

---

### 2B. Employee Portal Consolidation Map (`102` → `22` Tabbed Hubs, `-78.4%`)

Every single one of the **102 `/me/*` pages** is mapped cleanly below. Zero dynamic `[id]` pages are required under `/me/*`.

| # | Target Employee Hub (After) | Tabs Inside Hub (`?tab=`) | Current Pages Absorbed & Redirected (Before) | Before → After |
| :-: | :--- | :--- | :--- | :---: |
| **1** | `/me/dashboard` | `overview` (with 1-click Punch, Leave Balance, Next Payday, Pending Approvals) | `/me/dashboard`, `/me` | `2 → 1` |
| **2** | `/me/approvals` | `pending`, `history`, `delegated` | `/me/approvals` | `1 → 1` |
| **3** | `/me/team` | `roster`, `approvals`, `leave-calendar`, `attendance` | `/me/team/hub`, `/me/team` *(+ `/manager-hub`)* | `2 → 1` |
| **4** | `/me/projects` | `overview`, `tasks`, `discussions`, `members`, `files`, `settings` | `/me/projects`, `/me/projects/settings/notifications` | `2 → 1` |
| **5** | `/me/notes` | Personal notes & scratchpad | `/me/notes` | `1 → 1` |
| **6** | `/me/people` | `directory`, `org-chart`, `holidays`, `announcements` | `/me/employees`, `/me/organization/structure`, `/me/organization/holidays`, `/me/organization/announcements` | `4 → 1` |
| **7** | `/me/attendance` | `log` (Web Punch + Breaks), `calendar`, `smart-punch`, `requests` (Regularizations / WFH / Shift-Swaps), `timesheet` (Timesheet + Daily Report), `shifts-policy` | `/me/attendance` *(wire orphaned 869L hub!)*, `/me/attendance/records`, `/me/attendance/smart`, `/me/attendance/requests`, `/me/attendance/regularizations`, `/me/attendance/wfh`, `/me/attendance/shift-swaps`, `/me/attendance/timesheet`, `/me/attendance/daily-report`, `/me/attendance/shifts`, `/me/attendance/policies` | `11 → 1` |
| **8** | `/me/leave` | `applications` (+ Apply modal w/ inline team overlap), `balances`, `team-calendar`, `comp-off`, `policy` | `/me/leave` *(wire orphaned 422L hub!)*, `/me/leave/applications`, `/me/leave/balance`, `/me/leave/team-calendar`, `/me/leave/encashment-compoff`, `/me/leave/policies` | `6 → 1` |
| **9** | `/me/onboarding` | `checklist`, `documents-kyc`, `buddy-tasks` | `/me/recruitment/onboarding` | `1 → 1` |
| **10** | `/me/recruitment` | `jobs`, `referrals`, `interviews`, `assessments` *(drops leaked HR masters `interview-rounds` & `job-locations`)* | `/me/recruitment` *(wire orphaned hub!)*, `/me/recruitment/job-postings`, `/me/recruitment/career`, `/me/recruitment/interviews`, `/me/recruitment/assessments`, `/me/recruitment/interview-rounds`, `/me/recruitment/job-locations` | `7 → 1` |
| **11** | `/me/lifecycle` | `timeline`, `awards`, `promotions`, `transfers`, `trips`, `warnings`, `complaints` | `/me/lifecycle` *(wire orphaned hub!)*, `/me/awards`, `/me/lifecycle/awards`, `/me/lifecycle/promotions`, `/me/lifecycle/transfers`, `/me/lifecycle/trips`, `/me/lifecycle/warnings`, `/me/lifecycle/complaints` | `8 → 1` |
| **12** | `/me/lifecycle/exit` | `resignation`, `clearance`, `fnf-status` | `/me/lifecycle/exit`, `/me/lifecycle/resignation`, `/me/lifecycle/terminations` | `3 → 1` |
| **13** | `/me/performance` | `appraisals`, `goals`, `reviews`, `skills`, `cycles-rubrics` | `/me/performance` *(wire orphaned hub!)*, `/me/performance/appraisals`, `/me/performance/goals`, `/me/performance/reviews`, `/me/performance/cycles`, `/me/performance/indicators`, `/me/career-skills` | `7 → 1` |
| **14** | `/me/training` | `my-trainings`, `sessions`, `catalog`, `certifications` | `/me/training` *(wire orphaned hub!)*, `/me/training/trainings`, `/me/training/sessions`, `/me/training/programs`, `/me/training/certifications` | `5 → 1` |
| **15** | `/me/payroll` | `payslips`, `salary`, `revisions`, `tax`, `statutory` | `/me/payroll` *(wire orphaned 772L hub!)*, `/me/payroll/payslips`, `/me/payroll/salary`, `/me/payroll/revisions`, `/me/payroll/tax`, `/me/payroll/statutory-forms` | `6 → 1` |
| **16** | `/me/benefits` | `insurance-esop`, `claims-loans`, `ewa` | `/me/benefits`, `/me/payroll/reimbursements-loans`, `/me/payroll/ewa` | `3 → 1` |
| **17** | `/me/assets` | `assigned`, `requests` (with inline Equipment Catalog picker; drops accounting `depreciations`) | `/me/assets`, `/me/assets/dashboard`, `/me/assets/requests`, `/me/assets/types`, `/me/assets/depreciations` | `5 → 1` |
| **18** | `/me/meetings` | `meetings`, `video`, `action-items` *(removes broken `/meeting-hub` link that kicked employees to `/hr/meetings`!)* | `/me/meetings`, `/me/meetings/action-items`, `/me/zoom-meetings` | `3 → 1` |
| **19** | `/me/documents` | `vault`, `letters`, `contracts`, `acknowledgements` | `/me/documents`, `/me/documents/requests`, `/me/documents/contracts`, `/me/documents/acknowledgements` | `4 → 1` |
| **20** | `/me/helpdesk` | `tickets`, `posh`, `whatsapp`, `report-bug` | `/me/helpdesk`, `/me/posh`, `/me/whatsapp-assistant`, `/me/report-bug` | `4 → 1` |
| **21** | `/me/engagement` | `social-kudos`, `feedback` | `/me/engagement`, `/me/feedback` | `2 → 1` |
| **22** | `/me/profile` | `profile`, `change-requests`, `preferences`, `permissions` | `/me/profile`, `/me/account`, `/me/profile/change-requests`, `/me/settings`, `/me/permissions` | `5 → 1` |
| *—* | **Shared Common Apps** | Canonical cross-portal routes (`/chat`, `/calendar`, `/todo`, `/files`, `/notifications`) | `/me/chat{,/groups,/contacts,/calls}`, `/me/calendar`, `/me/todo{,/gantt}`, `/me/files`, `/me/notifications`, `/me/notifications/reminders` | `10 → 0` under `/me` |
| | **EMPLOYEE TOTAL** | **22 Clean Employee Hubs** | **102 `/me/*` pages accounted (`0` unmapped)** | **102 → 22 (-78.4%)** |

---

### 2C. Tenant Admin & Shared Settings Consolidation Map (`33` Tenant + `2` `/settings/*` → `10` Tabbed Hubs, `-71.4%`)

| # | Target Tenant Hub (After) | Tabs Inside Hub (`?tab=`) | Current Pages Absorbed & Redirected (Before) | Loose Workspace Admin Pages Also Absorbed | Before → After |
| :-: | :--- | :--- | :--- | :--- | :---: |
| **1** | `/tenant/dashboard` | `overview`, `modules-health`, `approvals` | `/tenant/dashboard`, `/tenant` | — | `2 → 1` |
| **2** | `/tenant/onboarding` | Guided 6-step Company, Org, Shift, Employee CSV, Bank & Payroll Launch Wizard | `/tenant/onboarding` | `/onboarding` (997L duplicate wizard) | `1 → 1` (+1 loose) |
| **3** | `/tenant/access` | `users`, `roles` | `/tenant/users`, `/tenant/roles` | — | `2 → 1` |
| **4** | `/tenant/modules` | `core-modules`, `marketplace` | `/tenant/modules`, `/tenant/addon` | — | `2 → 1` |
| **5** | `/tenant/integrations` | `all-apps`, `connectors`, `whatsapp`, `biometric`, `webhooks`, `api-keys` | `/tenant/integrations`, `/tenant/whatsapp-onboarding`, `/tenant/biometric-sync` | `/apps/integrations/all-apps`, `/integrations`, `/google-workspace`, `/whatsapp-alerts`, `/sms-gateway`, `/razorpay-gateway`, `/public-api` | `3 → 1` (+7 loose) |
| **6** | `/tenant/storage` | `vault-quotas`, `retention`, `security`, `connectors`, `webdav` | `/tenant/files/storage`, `/tenant/files/storage/retention`, `/tenant/files/security`, `/tenant/files/connectors`, `/tenant/files/webdav` | — | `5 → 1` |
| **7** | `/tenant/settings` | `overview`, `company-brand`, `locale-currency`, `domain`, `mail-smtp`, `mail-templates`, `invoice-templates`, `hrm-defaults`, `custom-fields`, `pos-retail`, `ai-config` | `/tenant/settings`, `/tenant/domain`, `/tenant/hrm-setup`, `/tenant/mail-settings`, `/tenant/mail-templates`, **`/settings/invoice-templates`** | `/custom-fields`, `/ai-configuration`, `/ai-settings` | `6 → 1` (+3 loose) |
| **8** | `/tenant/billing` | `subscription`, `invoices-transfers` | `/tenant/billing`, `/tenant/subscription` | `/subscription` (1,162L exact duplicate!) | `2 → 1` (+1 loose) |
| **9** | `/tenant/security` | `audit-logs`, `activity-logs`, `data-export`, `backup-restore`, `ip-bans`, `jobs-cache` | `/tenant/audit-logs`, `/tenant/data` | `/activity-logs`, `/backup-restore`, `/ban-ip-address`, `/cronjob`, `/clear-cache` | `2 → 1` (+5 loose) |
| **10** | `/tenant/support` | Platform Support Tickets & SLA History | `/tenant/support` | — | `1 → 1` |
| *—* | **Shared Common Apps** | Canonical cross-portal routes (`/chat`, `/calendar`, `/todo`, `/files`, `/email`) | `/tenant/chat{,/groups,/contacts,/calls}`, `/tenant/calendar`, `/tenant/todo{,/gantt}`, `/tenant/files`, **`/settings/email-accounts`** (`→ /email?tab=accounts`) | `/apps/chat/*` (3 stubs) | `9 → 0` under `/tenant` & `/settings` |
| | **TENANT + SETTINGS TOTAL** | **10 Clean Tenant Hubs** | **33 `/tenant/*` + 2 `/settings/*` = 35 pages accounted (`0` unmapped)** | **+20 loose admin pages absorbed** | **35 → 10 (-71.4%)** |

---

### 2D. Canonical Shared Common Apps Layer (6 Pages Replacing 33 Portal Wrappers)

| Canonical Route | Tabs / Views | Replaces Portal Clones (All Redirected) |
| :--- | :--- | :--- |
| `/chat` | `?tab=chats \| groups \| contacts \| calls` | `/hr/chat/*` (4), `/me/chat/*` (4), `/tenant/chat/*` (4), `/customer/messenger`, `/vendor/chat`, `/apps/chat/*` (3) — **17 → 1** |
| `/calendar` | `?view=month \| week \| day` | `/hr/calendar`, `/me/calendar`, `/tenant/calendar` (keeps existing `/calendar`) — **4 → 1** |
| `/todo` | `?view=list \| kanban \| gantt` | `/hr/todo{,/gantt}`, `/me/todo{,/gantt}`, `/tenant/todo{,/gantt}` — **6 → 1** |
| `/email` | `?tab=inbox \| accounts` | `/settings/email-accounts` (keeps existing `/email`) — **2 → 1** |
| `/files` | Role-scoped Drive (`hr`, `me`, `tenant`, `vendor`) | `/hr/files`, `/me/files`, `/tenant/files`, `/vendor/files` — **4 → 1** |
| `/notifications` | `?tab=alerts \| reminders` | `/hr/notifications`, `/me/notifications`, `/me/notifications/reminders`, `/internal-reminders` — **4 → 1** |

---

### 2E. Zero-Breakage `next.config.ts` Redirect & Tab-Sync Architecture

Every retired page MUST receive a permanent redirect in `CMS/next.config.ts` **before** its `page.tsx` file is removed. Below is the exact redirect blueprint (preserving dynamic `:id` params and deep-linked `?tab=` state):

```ts
// CMS/next.config.ts -> async redirects() — Consolidation Blueprint (Zero Broken Bookmarks)
// 1. Shared Common Apps (28 portal wrappers -> 6 canonical apps)
{ source: '/:portal(hr|me|tenant)/chat', destination: '/chat', permanent: true },
{ source: '/:portal(hr|me|tenant)/chat/:tab(groups|contacts|calls)', destination: '/chat?tab=:tab', permanent: true },
{ source: '/:portal(hr|me|tenant)/calendar', destination: '/calendar', permanent: true },
{ source: '/:portal(hr|me|tenant)/todo', destination: '/todo', permanent: true },
{ source: '/:portal(hr|me|tenant)/todo/gantt', destination: '/todo?view=gantt', permanent: true },
{ source: '/:portal(hr|me|tenant)/files', destination: '/files', permanent: true },
{ source: '/:portal(hr|me)/notifications', destination: '/notifications', permanent: true },
{ source: '/me/notifications/reminders', destination: '/notifications?tab=reminders', permanent: true },
{ source: '/settings/email-accounts', destination: '/email?tab=accounts', permanent: true },

// 2. HR Payroll (40 -> 8)
{ source: '/hr/payroll/dashboard', destination: '/hr/payroll?tab=overview', permanent: true },
{ source: '/hr/payroll/calendar', destination: '/hr/payroll?tab=calendar', permanent: true },
{ source: '/hr/payroll/autopilot', destination: '/hr/payroll?tab=autopilot', permanent: true },
{ source: '/hr/payroll/simulator', destination: '/hr/payroll?tab=simulator', permanent: true },
{ source: '/hr/payroll/command-hub', destination: '/hr/payroll/runs?tab=regular', permanent: true },
{ source: '/hr/payroll/variable-inputs', destination: '/hr/payroll/runs?tab=variable-inputs', permanent: true },
{ source: '/hr/payroll/approvals', destination: '/hr/payroll/runs?tab=approvals', permanent: true },
{ source: '/hr/payroll/off-cycle', destination: '/hr/payroll/runs?tab=off-cycle', permanent: true },
{ source: '/hr/payroll/final-pay', destination: '/hr/payroll/runs?tab=final-pay', permanent: true },
{ source: '/hr/payroll/contractors', destination: '/hr/payroll/runs?tab=contractors', permanent: true },
{ source: '/hr/payroll/runs/:id/bridge', destination: '/hr/payroll/runs/:id?tab=bridge', permanent: true },
{ source: '/hr/payroll/disbursements/routing', destination: '/hr/payroll/disbursements?tab=routing', permanent: true },
{ source: '/hr/payroll/disbursements/:id/tracking', destination: '/hr/payroll/disbursements?tab=batches&batchId=:id', permanent: true },
{ source: '/hr/payroll/bank-accounts', destination: '/hr/payroll/disbursements?tab=bank-accounts', permanent: true },
{ source: '/hr/payroll/bank-accounts/top-up', destination: '/hr/payroll/disbursements?tab=top-up', permanent: true },
{ source: '/hr/payroll/billing', destination: '/hr/payroll/disbursements?tab=billing', permanent: true },
{ source: '/hr/payroll/payslips/insights', destination: '/hr/payroll/payslips?tab=insights', permanent: true },
{ source: '/hr/payroll/payslips/template', destination: '/hr/payroll/payslips?tab=template', permanent: true },
{ source: '/hr/payroll/employee-salaries', destination: '/hr/payroll/compensation?tab=employee-salaries', permanent: true },
{ source: '/hr/payroll/salaries', destination: '/hr/payroll/compensation?tab=employee-salaries', permanent: true },
{ source: '/hr/payroll/structures', destination: '/hr/payroll/compensation?tab=structures', permanent: true },
{ source: '/hr/payroll/components', destination: '/hr/payroll/compensation?tab=components', permanent: true },
{ source: '/hr/payroll/components/shift-rules', destination: '/hr/payroll/compensation?tab=shift-rules', permanent: true },
{ source: '/hr/payroll/reimbursements-loans', destination: '/hr/payroll/compensation?tab=loans-reimbursements', permanent: true },
{ source: '/hr/payroll/ewa', destination: '/hr/payroll/compensation?tab=ewa', permanent: true },
{ source: '/hr/payroll/tax/year-end', destination: '/hr/payroll/tax?tab=year-end', permanent: true },
{ source: '/hr/payroll/statutory-programs', destination: '/hr/payroll/tax?tab=statutory-programs', permanent: true },
{ source: '/hr/payroll/forms', destination: '/hr/payroll/tax?tab=forms', permanent: true },
{ source: '/hr/payroll/statutory-registers', destination: '/hr/payroll/tax?tab=registers', permanent: true },
{ source: '/provident-fund', destination: '/hr/payroll/tax?tab=statutory-programs', permanent: true },
{ source: '/hr/payroll/setup', destination: '/hr/payroll/settings?tab=quick-setup', permanent: true },
{ source: '/hr/payroll/accounting-sync', destination: '/hr/payroll/settings?tab=accounting-sync', permanent: true },
{ source: '/hr/payroll/cost-allocation', destination: '/hr/payroll/settings?tab=cost-allocation', permanent: true },

// 3. HR Recruitment, Attendance, Leave, Org, Lifecycle, Performance, Training, Docs, Reports, Settings
{ source: '/hr/recruitment/dashboard', destination: '/hr/recruitment?tab=overview', permanent: true },
{ source: '/hr/recruitment/job-postings', destination: '/hr/recruitment?tab=jobs', permanent: true },
{ source: '/hr/recruitment/job-postings/new', destination: '/hr/recruitment?tab=jobs&action=new', permanent: true },
{ source: '/hr/recruitment/job-postings/:id/edit', destination: '/hr/recruitment/job-postings/:id?mode=edit', permanent: true },
{ source: '/hr/recruitment/:tab(campus|referrals)', destination: '/hr/recruitment?tab=:tab', permanent: true },
{ source: '/sourcing-campaigns', destination: '/hr/recruitment?tab=sourcing', permanent: true },
{ source: '/hr/recruitment/pipeline', destination: '/hr/recruitment/hiring?tab=pipeline', permanent: true },
{ source: '/hr/recruitment/:tab(candidates|interviews|assessments|offers)', destination: '/hr/recruitment/hiring?tab=:tab', permanent: true },
{ source: '/hr/recruitment/interviews/:id', destination: '/hr/recruitment/hiring?tab=interviews&id=:id', permanent: true },
{ source: '/hr/recruitment/offers/:id', destination: '/hr/recruitment/hiring?tab=offers&id=:id', permanent: true },
{ source: '/hr/recruitment/candidate-onboarding', destination: '/hr/recruitment/onboarding?tab=tracker', permanent: true },
{ source: '/hr/recruitment/candidate-onboarding/:id', destination: '/hr/recruitment/onboarding?tab=tracker&id=:id', permanent: true },
{ source: '/hr/recruitment/:tab(preboarding|check-items)', destination: '/hr/recruitment/onboarding?tab=:tab', permanent: true },
{ source: '/hr/recruitment/onboarding-checklists', destination: '/hr/recruitment/onboarding?tab=checklists', permanent: true },
{ source: '/hr/recruitment/:tab(offer-templates|job-categories|job-types|job-locations|candidate-sources|interview-types|interview-rounds|career-site)', destination: '/hr/recruitment/setup?tab=:tab', permanent: true },
{ source: '/hr/recruitment/career', destination: '/hr/recruitment/setup?tab=career-site', permanent: true },
{ source: '/hr/organization/career-page-seo', destination: '/hr/recruitment/setup?tab=career-site', permanent: true },
{ source: '/hr/attendance/:tab(records|matrix|live|daily-reports|smart)', destination: '/hr/attendance?tab=:tab', permanent: true },
{ source: '/hr/attendance/:tab(regularizations|wfh|overtime|shift-swaps|timesheets)', destination: '/hr/attendance/requests?tab=:tab', permanent: true },
{ source: '/hr/attendance/timesheet', destination: '/hr/attendance/requests?tab=timesheets', permanent: true },
{ source: '/hr/attendance/:tab(shifts|policies|verification|devices)', destination: '/hr/attendance/setup?tab=:tab', permanent: true },
{ source: '/hr/leave/:tab(applications|balances|encashment-compoff)', destination: '/hr/leave?tab=:tab', permanent: true },
{ source: '/hr/leave/:tab(types|policies)', destination: '/hr/leave/setup?tab=:tab', permanent: true },
{ source: '/hr/organization/:tab(branches|departments|designations|manager-changes)', destination: '/hr/organization?tab=:tab', permanent: true },
{ source: '/hr/organization/structure', destination: '/hr/organization?tab=chart', permanent: true },
{ source: '/hr/organization/:tab(announcements|holidays|suggestions)', destination: '/hr/organization/communications?tab=:tab', permanent: true },
{ source: '/hr/organization/document-types', destination: '/hr/documents/templates?tab=document-types', permanent: true },
{ source: '/hr/organization/:tab(certificate-templates|certificate-branding)', destination: '/hr/documents/templates?tab=:tab', permanent: true },
{ source: '/hr/organization/award-types', destination: '/hr/engagement?tab=award-types', permanent: true },
{ source: '/hr/awards', destination: '/hr/engagement?tab=awards', permanent: true },
{ source: '/hr/lifecycle/:tab(probation|promotions|transfers|trips)', destination: '/hr/lifecycle?tab=:tab', permanent: true },
{ source: '/hr/lifecycle/trips/:id/expenses', destination: '/hr/lifecycle?tab=trips&tripId=:id', permanent: true },
{ source: '/hr/lifecycle/:tab(warnings|appeals|complaints)', destination: '/hr/lifecycle/relations?tab=:tab', permanent: true },
{ source: '/hr/lifecycle/:tab(resignations|notice-period|terminations)', destination: '/hr/lifecycle/exits?tab=:tab', permanent: true },
{ source: '/hr/lifecycle/exit-intelligence', destination: '/hr/lifecycle/exits?tab=alumni', permanent: true },
{ source: '/hr/performance/:tab(goals|feedback|pip)', destination: '/hr/performance?tab=:tab', permanent: true },
{ source: '/hr/talent/succession-skills', destination: '/hr/performance?tab=succession-skills', permanent: true },
{ source: '/hr/performance/reviews', destination: '/hr/performance/appraisals?tab=reviews', permanent: true },
{ source: '/hr/performance/reviews/schedule', destination: '/hr/performance/appraisals?tab=reviews&action=schedule', permanent: true },
{ source: '/hr/performance/reviews/:id/conduct', destination: '/hr/performance/reviews/:id?mode=conduct', permanent: true },
{ source: '/hr/performance/:tab(cycles|indicators|indicator-categories|goal-types)', destination: '/hr/performance/setup?tab=:tab', permanent: true },
{ source: '/hr/training/:tab(programs|types|sessions|certifications)', destination: '/hr/training?tab=:tab', permanent: true },
{ source: '/hr/training/employee-trainings', destination: '/hr/training?tab=enrollments', permanent: true },
{ source: '/hr/training/employee-trainings/dashboard', destination: '/hr/training?tab=overview', permanent: true },
{ source: '/hr/training/trainings', destination: '/hr/training?tab=enrollments', permanent: true },
{ source: '/hr/documents/:tab(contracts|letters|acknowledgements|compliance)', destination: '/hr/documents?tab=:tab', permanent: true },
{ source: '/hr/documents/:tab(contract-templates|categories|contract-types)', destination: '/hr/documents/templates?tab=:tab', permanent: true },
{ source: '/hr/assets/:tab(types|depreciation|requests-maintenance)', destination: '/hr/assets?tab=:tab', permanent: true },
{ source: '/hr/meetings/:tab(action-items|rooms|types)', destination: '/hr/meetings?tab=:tab', permanent: true },
{ source: '/hr/zoom-meetings', destination: '/hr/meetings?tab=video', permanent: true },
{ source: '/hr/reports/:tab(headcount|attrition|attendance|leave|payroll|performance|recruitment|training|statutory|custom)', destination: '/hr/reports?tab=:tab', permanent: true },
{ source: '/hr/analytics/people-ai', destination: '/hr/analytics?tab=people-ai', permanent: true },
{ source: '/hr/ai-agents', destination: '/hr/analytics?tab=ai-agents', permanent: true },
{ source: '/hr/settings/:tab(hr-policies|reminders)', destination: '/hr/settings?tab=:tab', permanent: true },
{ source: '/hr/integrations/enterprise', destination: '/hr/settings?tab=integrations', permanent: true },
{ source: '/hr/communications/whatsapp-bot', destination: '/hr/settings?tab=whatsapp-bot', permanent: true },
{ source: '/hrm', destination: '/hr/dashboard', permanent: true },

// 4. Employee Portal (/me/* -> 22 Hubs) & Tenant Portal (/tenant/* -> 10 Hubs)
{ source: '/me/attendance/:tab(records|smart|requests|regularizations|wfh|shift-swaps|timesheet|daily-report|shifts|policies)', destination: '/me/attendance?tab=:tab', permanent: true },
{ source: '/me/leave/:tab(applications|balance|team-calendar|encashment-compoff|policies)', destination: '/me/leave?tab=:tab', permanent: true },
{ source: '/me/payroll/:tab(payslips|salary|revisions|tax|statutory-forms)', destination: '/me/payroll?tab=:tab', permanent: true },
{ source: '/me/payroll/reimbursements-loans', destination: '/me/benefits?tab=claims-loans', permanent: true },
{ source: '/me/payroll/ewa', destination: '/me/benefits?tab=ewa', permanent: true },
{ source: '/me/performance/:tab(appraisals|goals|reviews|cycles|indicators)', destination: '/me/performance?tab=:tab', permanent: true },
{ source: '/me/career-skills', destination: '/me/performance?tab=skills', permanent: true },
{ source: '/me/training/:tab(trainings|sessions|programs|certifications)', destination: '/me/training?tab=:tab', permanent: true },
{ source: '/me/lifecycle/:tab(awards|promotions|transfers|trips|warnings|complaints)', destination: '/me/lifecycle?tab=:tab', permanent: true },
{ source: '/me/awards', destination: '/me/lifecycle?tab=awards', permanent: true },
{ source: '/me/lifecycle/resignation', destination: '/me/lifecycle/exit?tab=resignation', permanent: true },
{ source: '/me/lifecycle/terminations', destination: '/me/lifecycle/exit?tab=clearance', permanent: true },
{ source: '/me/assets/:tab(dashboard|requests|types|depreciations)', destination: '/me/assets?tab=:tab', permanent: true },
{ source: '/me/documents/:tab(requests|contracts|acknowledgements)', destination: '/me/documents?tab=:tab', permanent: true },
{ source: '/me/meetings/action-items', destination: '/me/meetings?tab=action-items', permanent: true },
{ source: '/me/zoom-meetings', destination: '/me/meetings?tab=video', permanent: true },
{ source: '/me/organization/:tab(structure|holidays|announcements)', destination: '/me/people?tab=:tab', permanent: true },
{ source: '/me/employees', destination: '/me/people?tab=directory', permanent: true },
{ source: '/me/account', destination: '/me/profile?tab=profile', permanent: true },
{ source: '/me/profile/change-requests', destination: '/me/profile?tab=change-requests', permanent: true },
{ source: '/me/settings', destination: '/me/profile?tab=preferences', permanent: true },
{ source: '/me/permissions', destination: '/me/profile?tab=permissions', permanent: true },
{ source: '/me/posh', destination: '/me/helpdesk?tab=posh', permanent: true },
{ source: '/me/whatsapp-assistant', destination: '/me/helpdesk?tab=whatsapp', permanent: true },
{ source: '/me/report-bug', destination: '/me/helpdesk?tab=report-bug', permanent: true },
{ source: '/me/feedback', destination: '/me/engagement?tab=feedback', permanent: true },
{ source: '/me/team/hub', destination: '/me/team', permanent: true },
{ source: '/tenant/users', destination: '/tenant/access?tab=users', permanent: true },
{ source: '/tenant/roles', destination: '/tenant/access?tab=roles', permanent: true },
{ source: '/tenant/addon', destination: '/tenant/modules?tab=marketplace', permanent: true },
{ source: '/tenant/whatsapp-onboarding', destination: '/tenant/integrations?tab=whatsapp', permanent: true },
{ source: '/tenant/biometric-sync', destination: '/tenant/integrations?tab=biometric', permanent: true },
{ source: '/tenant/files/storage', destination: '/tenant/storage?tab=vault-quotas', permanent: true },
{ source: '/tenant/files/storage/retention', destination: '/tenant/storage?tab=retention', permanent: true },
{ source: '/tenant/files/:tab(security|connectors|webdav)', destination: '/tenant/storage?tab=:tab', permanent: true },
{ source: '/tenant/domain', destination: '/tenant/settings?tab=domain', permanent: true },
{ source: '/tenant/hrm-setup', destination: '/tenant/settings?tab=hrm-defaults', permanent: true },
{ source: '/tenant/mail-settings', destination: '/tenant/settings?tab=mail-smtp', permanent: true },
{ source: '/tenant/mail-templates', destination: '/tenant/settings?tab=mail-templates', permanent: true },
{ source: '/settings/invoice-templates', destination: '/tenant/settings?tab=invoice-templates', permanent: true },
{ source: '/tenant/subscription', destination: '/tenant/billing?tab=subscription', permanent: true },
{ source: '/subscription', destination: '/tenant/billing?tab=subscription', permanent: true },
{ source: '/tenant/audit-logs', destination: '/tenant/security?tab=audit-logs', permanent: true },
{ source: '/tenant/data', destination: '/tenant/security?tab=data-export', permanent: true },
```

> [!IMPORTANT]
> **Preventing New Monoliths (`next/dynamic` Tab Panel Rule):** Never copy 5 pages' code inline into one 5,000-line `page.tsx`. Each Hub `page.tsx` should stay `<250 LOC` as a thin tab shell using `useSearchParams()` (`?tab=`) + `next/dynamic(() => import("./_tabs/..."), { loading: () => <TableSkeleton /> })` so only the active tab's bundle and API queries mount!

---

### 2F. Simplified 2-Level Sidebar Structure (Eliminating 3-Level Submenus)

| Portal | Before (`*-sidebar.ts`) | After (Flat 2-Level Hubs) | UX Win |
| :--- | :--- | :--- | :--- |
| **HR Sidebar** (`hr-sidebar.ts`) | **176 leaf links**, 3 levels deep (Payroll alone has **34** links, Recruitment **23**, Attendance **16**, Org **13**) | **41 Hub links** across 7 clean sections (Payroll = **7**, Recruitment = **4**, Attendance = **4**, Org = **2**, Leave = **2**, Docs = **2**, Reports = **1**) | Eliminates scrolling & accordion hunting; every module reachable in **≤ 2 clicks** |
| **Employee Sidebar** (`employee-sidebar.ts`) | **87 leaf links**, 3 levels deep, 7 hubs orphaned, 3 duplicate sibling pairs, 1 cross-portal leak (`/meeting-hub`) | **22 Hub links** across 5 clean pillars (`Overview & Team`, `My Time & Leave`, `My Career & Learning`, `My Pay & Assets`, `Docs, Support & Account`) | Mirrors Keka/Zoho ESS simplicity; zero admin leaks |
| **Tenant Admin Sidebar** (`tenant-sidebar.ts`) | **375 total leaf links** (HR + Admin sections = ~195 links, 8 exact duplicate paths, 2 sibling Subscription links) | **10 Tenant Admin Hubs** + **41 HR Hubs** (sharing the exact consolidated HR module list, plus 6 shared Common Apps) | Cuts Workspace Admin from 30+ scattered links to **10 crystal-clear hubs** |

---

## 3. Touchpoint & Click Reduction Matrix — 6 Core Workflows

Every "Before" step below was verified from the actual `page.tsx` source files (including exact routes, steps, modals, and outbound links).

### Summary Impact Scorecard

| Core Workflow | Before: Pages Touched | After: Pages Touched | Before: Clicks / Transitions | After: Clicks / Transitions | Click Reduction |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **(a) Onboard New Employee** | 7 pages | **1–2 hubs** | ~28 clicks (5-step 2,143L form + 5 separate assignments) | **7 clicks** (Quick-Add Drawer + Auto-Policy Template) | **-75%** |
| **(b) Monthly Payroll Run** | 8–10 pages | **1 hub + 1 run cockpit** | ~24 clicks across 3 hubs & 16-stage state machine | **6–8 clicks** (Single 4-Step Run Wizard) | **-71%** |
| **(c) Leave Setup + Approval** | 6 pages | **2 hubs** | ~18 clicks across 6 separate leave/holiday routes | **6 clicks** (Setup Hub + 1-click Approve w/ Team Conflict view) | **-67%** |
| **(d) Attendance + Shift Setup** | 7 pages | **2 hubs** | ~21 clicks across shifts, policies, verification, devices, records | **7 clicks** (Unified Setup Hub + Bulk Shift Assign) | **-67%** |
| **(e) Recruitment to Hire** | 11 pages | **3 hubs + Candidate 360** | ~32 clicks across masters, jobs, pipeline, interviews, offers, onboarding, emp/new | **10 clicks** (Candidate 360 inline stage actions + 1-click Hire) | **-69%** |
| **(f) Resignation to Exit Clearance** | 6 pages | **1 Exit Hub (+ F&F handoff)** | ~20 clicks across resignations, notice, exits, assets, exit-intel, final-pay | **6 clicks** (Unified Exit Hub w/ Department No-Dues Matrix → 1-click F&F) | **-70%** |

---

### Detailed Workflow-by-Workflow Breakdown

#### (a) Onboard New Employee
- **Before (7 pages, ~28 clicks):**
  1. Sidebar → Workforce → Employees → Employee Directory (`/hr/employees`, `2,132L`) → Click **Add Employee** → full page load to `/hr/employees/new` (`2,143L` 5-step wizard: Step 1 Personal → Step 2 Employment → Step 3 Contact → Step 4 Banking & Compensation → Step 5 Documents & Notes).
  2. Manually navigate to `/hr/attendance/shifts` to assign shift schedule.
  3. Navigate to `/hr/leave/balances` to sync/credit initial leave balance.
  4. Navigate to `/hr/payroll/employee-salaries` (`1,007L`) to attach salary structure & CTC breakdown.
  5. Navigate to `/hr/recruitment/onboarding-checklists` + `/hr/recruitment/candidate-onboarding` (`1,062L`) to assign onboarding checklist tasks (which itself only links back out to `/hr/employees/new`!).
  6. Navigate to `/hr/assets` to allocate laptop/equipment.
- **After (1 Hub + Auto-Defaults, 7 clicks):**
  1. On `/hr/employees`, click **+ Add Employee** → opens **2-Step Quick-Add Slide-Over Drawer** (`?action=new`):
     - *Step 1 (Core Identity & Role):* Name, Work Email, Phone, Department, Designation, Branch, Joining Date, Reporting Manager.
     - *Step 2 (Policy Preset & Compensation):* Pick **Onboarding Preset** (auto-assigns Default Shift, Leave Policy + prorated balance, Salary Structure + CTC, Onboarding Checklist, and optional Self-Onboarding KYC invite email).
  2. Click **Create & Send Invite** → triggers atomic backend onboarding orchestration; tracks live progress in `/hr/recruitment/onboarding?tab=tracker` (with inline Asset & Document status pills).

#### (b) Monthly Payroll Run
- **Before (8–10 pages, ~24 clicks, Split-Brain Risk):**
  1. User sees **3 competing landing pages** in the sidebar: `Payroll Home` (`/hr/payroll/dashboard`), `Payroll Hub` (`/hr/payroll`), and `Payroll Command Hub` (`/hr/payroll/command-hub` — which hardcodes `month=10, year=2026` at L53–54 and hits `/api/payroll/cycles`!).
  2. Manually visit `/hr/attendance/records` → `/hr/leave/applications` → `/hr/payroll/variable-inputs` (`1,202L`) → `/hr/payroll/reimbursements-loans` (`1,508L`) to reconcile inputs.
  3. Create/initialize cycle on `/hr/payroll/runs` (`1,307L`, hitting `/api/v1/hr/payroll/runs`) OR on `/hr/payroll/command-hub` (16-stage state machine: Init → Lock Attendance → Calculate → Variance → Submit HR Review → Finance Approve → Finalize).
  4. Jump to `/hr/payroll/runs/[id]` (`2,112L`) + `/hr/payroll/runs/[id]/bridge` (`454L`) for MoM variance review.
  5. Jump to `/hr/payroll/approvals` (`939L`) for sign-off.
  6. Jump to `/hr/payroll/disbursements` (`560L`) + `/hr/payroll/disbursements/[id]/tracking` (`564L`) for bank file/payout.
  7. Jump to `/hr/payroll/payslips` (`1,831L`) + `/hr/payroll/payslips/insights` (`1,013L`) to publish & monitor delivery, then `/hr/payroll/forms` (`651L`) for PF ECR/ESIC/TDS returns.
- **After (1 Hub + 1 Run Cockpit, 6–8 clicks):**
  1. Retire `/api/payroll/cycles` duplicate flow and merge into ONE **4-Step Monthly Pay Run Wizard** inside `/hr/payroll/runs` → `/hr/payroll/runs/[id]`:
     - **Step 1 — Verify Inputs & Attendance:** Auto-pulls Attendance/LOP, Approved Leaves, Reimbursements/Loans, and Variable Inputs in one collapsible checklist with inline **"Fix Inline"** modal (zero page jumps).
     - **Step 2 — Calculate & Review Variance:** Runs computation, surfaces grouped exception flags (missing PAN/IFSC/UAN, >15% MoM delta) + inline **MoM Bridge tab** (`?tab=bridge`) + per-employee Hold/Override drawer.
     - **Step 3 — Dual Approval & 2FA Release:** Inline HR Submit → Finance Approve with 2FA OTP drawer directly inside the run cockpit.
     - **Step 4 — Disburse, Publish Payslips & Statutory Pack:** 1-click Bank Advice / Payout dispatch, auto-publish Payslips, and download PF ECR / ESIC / PT / TDS bundle from one completion bar.

#### (c) Leave Setup + Approval
- **Before (6 pages, ~18 clicks):**
  1. Setup: Visit `/hr/leave/types` (`939L`) to create leave types → jump to `/hr/leave/policies` (`1,381L`) to bind accrual/carry-forward rules → jump to `/hr/organization/holidays` (`983L`) for holiday calendar → jump to `/hr/leave/balances` (`823L`) to click Sync Balances.
  2. Approval: Land on `/hr/leave` (`429L` launcher) → bounce to `/hr/leave/applications` (`2,053L`) to approve → separately visit `/hr/leave/encashment-compoff` (`4,324L`) for comp-off/encashment.
- **After (2 Hubs, 6 clicks):**
  1. Setup in **`/hr/leave/setup`**: Tab 1 `Leave Types` (with quick starter templates: CL/SL/EL/Maternity) → Tab 2 `Leave Policies` (inline auto-sync toggle that credits balances on save; link to Holidays calendar in header).
  2. Operations in **`/hr/leave`**: Tab 1 `Applications` (with inline **Team Overlap Strip** + 1-click Approve/Reject) → Tab 2 `Balances` → Tab 3 `Comp-Off & Encashment`. Approvals also surface directly in `/hr/approvals` (and `/me/team` for managers).

#### (d) Attendance + Shift Setup
- **Before (7 pages, ~21 clicks):**
  1. Visit `/hr/attendance/shifts` (`882L`) to create shift templates → visit `/hr/attendance/policies` (`870L`) to configure grace time, late marks, sandwich rules → visit `/hr/attendance/verification` (`678L`) for geofence/IP/QR sites → visit `/hr/attendance/devices` (`286L`) or `/tenant/biometric-sync` for biometric hardware.
  2. Daily Ops: Switch between `/hr/attendance/live` (`228L`), `/hr/attendance/records` (`1,993L`), `/hr/attendance/matrix` (`809L`), `/hr/attendance/regularizations` (`847L`), `/hr/attendance/wfh` (`579L`), `/hr/attendance/overtime` (`205L`), and `/hr/attendance/shift-swaps` (`510L`).
- **After (2 Hubs + Requests Hub, 7 clicks):**
  1. Configure everything once inside **`/hr/attendance/setup`**: Tabs `Shifts` (with inline Bulk Employee Assignment) | `Policies` | `Geo/IP/QR Verification` | `Biometric Devices` (embeds sync status directly instead of splitting to `/tenant/biometric-sync`).
  2. Operate daily from **`/hr/attendance`** (Tabs: `Live Board | Monthly Matrix | Records | Daily Reports | Smart Selfie`) and resolve all exceptions in **`/hr/attendance/requests`** (Tabs: `Regularizations | WFH | Overtime | Shift Swaps | Timesheets`).

#### (e) Recruitment to Hire
- **Before (11 pages, ~32 clicks):**
  1. Pre-setup across **7 separate master pages**: `/hr/recruitment/job-categories`, `job-types`, `job-locations`, `candidate-sources`, `interview-types`, `interview-rounds`, `offer-templates` (+ `/hr/organization/career-page-seo`).
  2. Create job on `/hr/recruitment/job-postings` → full page jump to `/hr/recruitment/job-postings/new`.
  3. Manage funnel by hopping across `/hr/recruitment/pipeline` → `/hr/recruitment/candidates` → `/hr/recruitment/candidates/[id]` → `/hr/recruitment/interviews` → `/hr/recruitment/interviews/[id]` → `/hr/recruitment/assessments` → `/hr/recruitment/offers` → `/hr/recruitment/offers/[id]`.
  4. Convert hired candidate by jumping to `/hr/recruitment/candidate-onboarding` → `/hr/recruitment/preboarding` → manually clicking out to `/hr/employees/new`!
- **After (3 Hubs + Candidate 360, 10 clicks):**
  1. One-time ATS setup in **`/hr/recruitment/setup`** (all 8 master/template/career-site tabs in one place, pre-seeded with default categories/rounds/offer template).
  2. Create & publish job from **`/hr/recruitment?tab=jobs&action=new`** (drawer wizard, 3 clicks).
  3. Move candidate end-to-end inside **`/hr/recruitment/hiring?tab=pipeline`** and **`/hr/recruitment/candidates/[id]`**: drag stage → inline Schedule Interview drawer → inline Scorecard → inline Generate & Send Offer (from template) → **1-click "Accept & Start Onboarding"** which automatically creates the employee draft + triggers pre-boarding KYC in **`/hr/recruitment/onboarding`**.

#### (f) Resignation to Exit Clearance
- **Before (6 pages, ~20 clicks, 3 Disconnected Checklists):**
  1. Employee submits on `/me/lifecycle/resignation` (6-line re-export of HR page!) → HR opens `/hr/lifecycle/resignations` (`1,035L`) to approve.
  2. HR clicks out to `/hr/lifecycle/notice-period` (`565L`) to track LWD/buyout.
  3. HR clicks out to `/hr/lifecycle/exits` (`302L`) to check HR-only clearance boxes — **unlinked** from IT asset return on `/hr/assets` and **unlinked** from `/hr/lifecycle/exit-intelligence` (`437L`, exit interview & alumni).
  4. HR separately opens `/hr/payroll/final-pay` (`1,149L`) which uses its own separate hardcoded checklist before computing F&F settlement.
- **After (1 Unified Exit Hub → 1-Click F&F Handoff, 6 clicks):**
  1. Employee submits resignation & tracks clearance on **`/me/lifecycle/exit`** (`resignation | clearance | fnf-status`).
  2. HR manages the entire offboarding lifecycle inside **`/hr/lifecycle/exits`** (`resignations | notice-period | clearances | terminations | alumni`):
     - Approve resignation (auto-calculates LWD & buyout from notice policy + spawns unified multi-department No-Dues Matrix across IT/Assets, Finance/Loans, Admin, Manager, HR).
     - Live Asset & Loan clearance badges pull directly from `/hr/assets` & `/hr/payroll/compensation?tab=loans-reimbursements` (no double entry).
     - Once all clearances turn green, **1-click "Push to Final Pay (F&F)"** opens `/hr/payroll/runs?tab=final-pay&exitId=:id` pre-populated with LWD, leave encashment, gratuity, notice recovery, and loan deductions!

---

## 4. Complete Registry of Overlapping, Duplicate & Broken-Link Pages Discovered

All **25 overlap/defect clusters** below are verified directly against file contents, imports, and API calls.

| # | Severity | Overlapping / Duplicate Routes (Verified LOC) | Exact Code-Level Evidence | Resolution (Keep vs Delete/Redirect) |
| :-: | :---: | :--- | :--- | :--- |
| **1** | **P0** | `/hrm` (`720L`) vs `/hrm-dashboard` (`1,070L`) vs `/hr/dashboard` (`8L`) vs `/hr` (`8L`) | `tenant-sidebar.ts` links `"HRM Hub"` → `/hrm` (calls `/dashboard/hrm-hub`, has stale links `/leave`, `/expenses`), while `hr-sidebar.ts` links `/hr/dashboard` → re-exports `/hrm-dashboard` (calls `/hr/dashboard`). | **Keep `/hr/dashboard`** (move implementation from `/hrm-dashboard`); redirect `/hrm`, `/hr`, `/hrm-dashboard` → `/hr/dashboard`. |
| **2** | **P0** | `/hr/payroll` (`424L`) vs `/hr/payroll/dashboard` (`8L`) vs `/hr/payroll/command-hub` (`789L`) vs `/hr/payroll/runs` (`1,307L`) | **3 competing landing pages** side-by-side in both sidebars (`Payroll Home`, `Payroll Hub`, `Payroll Command Hub`) + **2 split-brain payroll engines** (`/api/payroll/cycles` 16-stage hardcoded `10/2026` vs `/api/v1/hr/payroll/runs` Paydesk). | **Keep `/hr/payroll`** (Overview/Calendar/Autopilot/Simulator) + **`/hr/payroll/runs`** (unified 4-step engine); retire `/command-hub` & `/dashboard` via redirects. |
| **3** | **P0** | `/tenant/settings` (`41L`) vs `/tenant/hrm-setup` (`8L`) vs `/hr/settings/hr-policies` (`8L`) vs `/hr/settings` (`3,073L`) | First 3 ALL render `TenantSystemSettingsConsole` (`2,582L`). `/hr/settings` is a separate `3,073L` monolith duplicating 10 settings (`company-profile`, `workspace-branding`, `leave-types`, `departments`, `salary-settings`, `invoice-settings`, `custom-fields`, `ai-settings`, `security`, `email`). | **Strict ownership split:** `/tenant/settings` owns Workspace/Company/Brand/Locale/Domain/Mail/Invoice/Custom-Fields/AI; `/hr/settings` owns HR-only Policies, Working Days, Letters, Reminders & HR Integrations. Redirect `/tenant/hrm-setup` & `/hr/settings/hr-policies`. |
| **4** | **P0** | `/hr/payroll/setup` (`299L`) vs `/hr/payroll/settings` (`1,204L`) vs `/hr/settings?tab=salary-settings` | Both `/setup` and `/settings` hit `/api/hr/payroll/settings`; `/setup` literally links to `/settings` in its header AND **silently drops EPF/ESI rate fields on save** (L51–57). `/hr/settings` saves a conflicting salary config blob. | **Keep `/hr/payroll/settings`** (add `quick-setup` as Tab 1 with working EPF/ESI persistence); remove `salary-settings` from `/hr/settings`; redirect `/hr/payroll/setup`. |
| **5** | **P0** | `/me/meetings` (`521L`) vs `/meeting-hub` (`5L` redirect → `/hr/meetings`) | `employee-sidebar.ts` line 250 links `"Meeting Hub"` → `/meeting-hub`, which redirects employees straight into `/hr/meetings` (**cross-portal privilege/UX break**!). | Remove `/meeting-hub` from `employee-sidebar.ts`; redirect `/meeting-hub` by portal role (or remove). |
| **6** | **P1** | `/hr/reports/headcount` (`8L`) **===** `/hr/reports/attrition` (`8L`) | **100% identical files!** Both literally contain only `import EmployeeReportPage from "@/src/app/(workspace)/employee-report/page"; export default EmployeeReportPage;` with zero props/filters. | Merge into `/hr/reports?tab=headcount` & `?tab=attrition` with real distinct filter/tab presets. |
| **7** | **P1** | `/hr/reports/custom` (`8L`) **===** `/hr/reports/training` (`8L`) | **100% identical files!** Both literally re-export `@/src/app/(workspace)/smart-reports/page` with zero props. Clicking "Training & LMS Report" opens generic Smart Reports! | Merge into `/hr/reports?tab=training` (using `/learning-analytics` data) and `?tab=custom`. |
| **8** | **P1** | `/hr/reports/*` (`10` pages) vs `/smart-reports/*` (`10` pages) vs loose `/attendance-report`, `/employee-report`, `/payslip-report`, `/learning-analytics` | 4 separate reporting entry points for the same HR datasets (e.g., `/hr/reports/statutory` re-exports `/smart-reports/payroll-sheet`, `/hr/reports/payroll` re-exports `/payslip-report`). | Consolidate all HR reporting under **`/hr/reports`** (10 tabs) and remove duplicate HR links from Tenant Smart Reports. |
| **9** | **P1** | `/hr/recruitment/onboarding` (`8L`) **===** `/hr/recruitment/candidate-onboarding` (`1,062L`) | Both listed **back-to-back** in `hr-sidebar.ts` (L164–165) and `tenant-sidebar.ts` (L589–590), yet `/onboarding` is an 8-line re-export of `../candidate-onboarding/page`! | Merge into single **`/hr/recruitment/onboarding`** Hub (with `preboarding`, `checklists`, `check-items` tabs). |
| **10** | **P1** | `/tenant/subscription` (`16L`) **===** `/subscription` (`1,162L`) | Both listed **back-to-back** in `tenant-sidebar.ts` (L939–940: `"Subscription Plan"` & `"Subscription Overview"`), yet `/tenant/subscription` is a 16-line wrapper of `/subscription`! | Merge into **`/tenant/billing?tab=subscription`**; redirect both legacy URLs. |
| **11** | **P1** | `/me/profile` (`8L`) **===** `/me/account` (`8L`) | Both listed **back-to-back** in `employee-sidebar.ts` (L275–276: `"My Profile Card"` & `"My Profile & Account"`), yet `/me/account` re-exports `../profile/page`! | Merge into single **`/me/profile`** Hub (`profile | change-requests | preferences | permissions`). |
| **12** | **P1** | `/me/awards` (`917L`) **===** `/me/lifecycle/awards` (`14L` redirect) | Both listed **back-to-back** in `employee-sidebar.ts` (L167–168: `"My Awards"` & `"Lifecycle Awards"`), yet `/me/lifecycle/awards` runs `router.replace("/me/awards")`! | Merge into **`/me/lifecycle?tab=awards`**; redirect both. |
| **13** | **P1** | **7 Orphaned `/me/*` Tabbed Hubs** vs **49 Leaf Subpages** | `/me/attendance` (`869L`), `/me/leave` (`422L`), `/me/payroll` (`772L`), `/me/lifecycle` (`305L`), `/me/performance` (`282L`), `/me/recruitment` (`296L`), `/me/training` (`219L`) are all built but completely unlinked from `employee-sidebar.ts`! | Promote all 7 hubs to canonical sidebar routes; fold their 49 subpages in as `?tab=` views. |
| **14** | **P1** | `/training` (`3,650L` orphaned monolith) vs `/hr/training/*` (`11` pages) vs `/learning-analytics` (`307L`) | Massive 3,650-LOC legacy Training monolith sits unlinked at workspace root alongside 11 `/hr/training/*` pages (including `/hr/training/trainings` 8L duplicate of `employee-trainings` + duplicate `dashboard`). | Audit any unique features from `/training`, fold into **`/hr/training`** Hub, delete `/training` & redirect `/learning-analytics` → `/hr/reports?tab=training`. |
| **15** | **P1** | `/tenant/onboarding` (`2,286L`) vs `/onboarding` (`997L`) | Two separate multi-step organization onboarding wizards (`4-step` vs `6-step` payroll readiness). | Unify into **`/tenant/onboarding`**; redirect `/onboarding` → `/tenant/onboarding`. |
| **16** | **P1** | `/hr/payroll/statutory-programs` (`717L`) vs `/provident-fund` (`784L`) vs `/hr/payroll/forms` (`651L`) | `tenant-sidebar.ts` lists `"Provident Fund"` (`/provident-fund`) right beneath `"Statutory Programs"` (`/hr/payroll/statutory-programs`) and `"Statutory Forms"`. | Merge `/provident-fund` into **`/hr/payroll/tax?tab=statutory-programs`**. |
| **17** | **P1** | `/hr/performance/goals` (`1,053L`) vs `/okr` (`1,581L`) | `tenant-sidebar.ts` exposes `/okr` under BOTH Work Management (`wm_okr`) AND Finance (`af_goals` / `af_tracking` / `af_contributions`), while HR uses `/hr/performance/goals`! | Unify HR OKRs inside **`/hr/performance?tab=goals`** and clarify `/okr` as workspace strategy link (or alias). |
| **18** | **P1** | `/hr/assets` (`1,671L`) vs `/asset-dashboard` (`806L`) vs `/disposal` (`318L`) | Asset management is split across `/hr/assets/*` plus two loose workspace-root routes (`/asset-dashboard` under Module Dashboards, `/disposal` under Tenant HR Assets). | Fold overview & disposal into **`/hr/assets`** Hub (`register | requests-maintenance | depreciation | disposal | types`). |
| **19** | **P1** | `/hr/organization/announcements` (`950L`) vs `/notice-board` (`488L`) | Two separate company announcements/notice pages linked in `tenant-sidebar.ts`. | Merge `/notice-board` into **`/hr/organization/communications?tab=announcements`**. |
| **20** | **P1** | `/me/team/hub` (`685L`) vs `/me/team` (`161L` orphan) vs `/manager-hub` (`23L` redirect) | Three routes for Manager Self-Service. | Consolidate to canonical **`/me/team`**; redirect `/me/team/hub` & `/manager-hub`. |
| **21** | **P2** | **6 Unnecessary Thin-Wrapper Alias Pages** inside `/hr/*` | `/hr/attendance` (`6L` → `./records/page`), `/hr/attendance/timesheet` (`8L` → `../timesheets/page`), `/hr/organization` (`8L` → `./structure/page`), `/hr/payroll/salaries` (`8L` → `../employee-salaries/page`), `/hr/recruitment/career` (`8L` → `../career-site/page`), `/hr/training/trainings` (`8L` → `../employee-trainings/page`). | Delete wrapper `page.tsx` files; handle via `next.config.ts` redirects. |
| **22** | **P2** | `/tenant/integrations` (`35L`) vs `/apps/integrations/all-apps` (`8L`) vs `/integrations` (`1,274L`) vs `/hr/integrations/enterprise` (`167L`) + 6 loose connector pages | Connectors are split across 10 routes (`google-workspace`, `whatsapp-alerts`, `whatsapp-onboarding`, `sms-gateway`, `razorpay-gateway`, `public-api`, `biometric-sync`, `addons/webhook/endpoints`). | Unify under **`/tenant/integrations`** Hub (HR enterprise SSO/H2H tab also accessible via `/hr/settings?tab=integrations`). |
| **23** | **P2** | `/tenant/audit-logs` (`412L`) vs `/activity-logs` (`365L`); `/tenant/data` (`229L`) vs `/backup-restore` (`519L`) | Split security & backup consoles across `/tenant/*` and workspace root. | Unify all 4 + `/ban-ip-address`, `/cronjob`, `/clear-cache` inside **`/tenant/security`** Hub. |
| **24** | **P2** | **5 Workflow Admin Pages** (`/workflows` `2,602L`, `/workflow-actions` `89L`, `/workflow-approvals` `252L`, `/workflow-approval-levels` `178L`, `/workflow-requests` `83L`) | 4 tiny companion pages (83–252 LOC) separated from the main `2,602L` tabbed Workflow Studio (`/workflows`), and completely omitted from `hr-sidebar.ts`. | Fold all 4 into tabs inside `/workflows` and link from `/hr/settings?tab=approvals`. |
| **25** | **P2** | **8 Exact Duplicate Paths Inside `tenant-sidebar.ts`** | Verified in `CMS/src/nav/tenant-sidebar.ts`: `/hr/payroll/dashboard` (2x), `/smart-reports/project-progress` (2x), `/smart-reports/deal-pipeline` (2x), `/customers` (2x), `/payment-report` (2x), `/suppliers` (2x), `/smart-reports` (2x), `/accounting?tab=periods` (2x). | Deduplicate `tenant-sidebar.ts` during sidebar cleanup so every canonical route appears once in its primary domain. |

---

## 5. Phased Execution Plan & Engineering Guardrails

To ship a **77% page reduction** with **zero production regressions and zero broken bookmarks**, execute in 4 controlled waves:

### Wave 1 — Zero-Risk Quick Wins & Orphan Cleanup (1–2 Days, `-95` Pages Instantly)
1. **Delete 36 dead UI-kit/demo pages** (`/ui-*`, `/chart-*`, `/form-*`, `/tables-basic`, `/data-tables`, `/system-states`) — zero links in any sidebar.
2. **Wire the 7 already-built `/me/*` Hubs** into `employee-sidebar.ts` (`/me/attendance`, `/me/leave`, `/me/payroll`, `/me/lifecycle`, `/me/performance`, `/me/recruitment`, `/me/training`) and fix the 3 duplicate sibling entries (`/me/account`, `/me/lifecycle/awards`) + broken `/meeting-hub` redirect.
3. **Deduplicate `tenant-sidebar.ts` & `hr-sidebar.ts` identical pairs:** remove `/tenant/subscription` vs `/subscription` dup, `/hr/recruitment/onboarding` vs `candidate-onboarding` dup, `/hr/reports/attrition` & `/hr/reports/training` clones, and the 6 thin 8-line alias files.
4. **Consolidate Common Apps (28 wrappers → 6 canonical pages):** route `/chat`, `/calendar`, `/todo`, `/email`, `/files`, `/notifications` via `CMS/src/nav/common-apps.ts` and add `next.config.ts` redirects.

### Wave 2 — Unified Settings, Organization, Leave, Attendance & Masters (3–4 Days, `-75` Pages)
1. Build shared `useUrlTab(defaultTab, allowedTabs)` hook (`CMS/src/hooks/use-url-tab.ts`) that reads/updates `?tab=` with `router.replace(..., { scroll: false })` and enforces per-tab RBAC permissions.
2. **Untangle the 4-way Settings Split:**
   - `/tenant/settings` becomes the single Workspace Settings Hub (absorbing `domain`, `hrm-setup`, `mail-settings`, `mail-templates`, `/settings/invoice-templates`, `custom-fields`, `ai-configuration`, `ai-settings`).
   - Refactor `/hr/settings` (`3,073L`) into a modular lazy-tabbed **HR Settings Hub** (`hr-policies`, `working-days`, `letters-noc`, `reminders`, `approvals`, `integrations`, `whatsapp-bot`) — removing duplicate Company/Brand/Invoice/Email/Salary/Leave-Type panels.
3. Consolidate `/hr/organization` (`15 → 3`), `/hr/attendance` (`17 → 4`), `/hr/leave` (`6 → 2`), `/hr/documents` (`15 → 2`), `/hr/assets` (`5 → 2`), `/hr/meetings` (`6 → 2`), `/hr/reports` (`10 → 1`), and `/tenant/*` (`33 → 10`).

### Wave 3 — Payroll (`40 → 8`) & Recruitment/Lifecycle/Performance (`73 → 15`) Workflow Simplification (4–5 Days, `-106` Pages)
1. **Unify Payroll onto ONE Engine & 7 Hubs + 1 Run Cockpit:**
   - Retire `/hr/payroll/command-hub` (`/api/payroll/cycles` with hardcoded Oct 2026) and merge its dual-approval & lock gates into `/hr/payroll/runs` + `/hr/payroll/runs/[id]` as the **4-Step Monthly Pay Run Wizard**.
   - Fix `/hr/payroll/setup` dropped EPF/ESI save bug while absorbing it into `/hr/payroll/settings?tab=quick-setup`.
   - Consolidate all 40 `/hr/payroll/*` pages into 7 lazy-tabbed hubs (`payroll`, `runs`, `disbursements`, `payslips`, `compensation`, `tax`, `settings`) + `/hr/payroll/runs/[id]`.
2. **Unify Recruitment (`34 → 6`), Lifecycle (`14 → 3`), Performance (`14 → 4`), and Training (`11 → 2`):**
   - Replace `/hr/employees/new` 5-step monolith with a **2-Step Quick-Add Drawer + Policy Preset** on `/hr/employees`.
   - Convert template/offer/interview/onboarding `[id]` subpages into fast slide-over drawers while keeping true deep-link 360 views (`employees/[id]`, `job-postings/[id]`, `candidates/[id]`, `reviews/[id]`, `programs/[id]`, `runs/[id]`, `assets/[id]`, `meetings/[id]`, `certificate-designer/[templateId]`).
   - Connect `/hr/lifecycle/exits` No-Dues Matrix directly to Asset Recovery & `/hr/payroll/runs?tab=final-pay`.

### Wave 4 — Performance & Governance Guardrails (Ongoing)
1. **Lazy Tab Mounting Rule:** Every consolidated Hub MUST import tab content via `next/dynamic(..., { ssr: false })` so clicking `/hr/payroll/compensation` only downloads and queries the active tab (zero bundle bloat or mount-time API storms).
2. **Route Budget CI Check:** Add a lightweight CI lint check alerting whenever a PR adds a new `page.tsx` matching `*-types`, `*-categories`, `*-templates`, `*-policies`, `*-setup`, or `*-settings` outside approved Hubs.
3. **100% Redirect Verification:** Run automated Playwright smoke checks across all `317` old URLs in `next.config.ts` to guarantee HTTP `308`/`200` landing on the exact expected `?tab=` without console errors or 404s.
