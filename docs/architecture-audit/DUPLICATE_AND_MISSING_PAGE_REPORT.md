# Duplicate, Dead & Missing Page Report

**Audit Baseline:** 741 `CMS/src/app/**/page.tsx` routes + `scripts/validate_routes_integrity.cjs` (768 nav targets checked).

---

## 1. Dead / Redirect-Only Targets in Navigation Files (50 caught by `npm run validate:routes`)

| File | Dead Route in Nav | Target / Fix |
| :--- | :--- | :--- |
| `CMS/src/nav/tenant-addons.ts` | `/biometric-sync` | `/tenant/biometric-sync` |
| `CMS/src/nav/tenant-addons.ts` | `/performance-indicator` | `/hr/performance/indicators` |
| `CMS/src/lib/addon-navigation.ts` | `/ai-assistant` | `/addons/ai-assistant/settings` |
| `CMS/src/lib/addon-navigation.ts` | `/attendance` | `/hr/attendance/records` |
| `CMS/src/lib/addon-navigation.ts` | `/recruitment` | `/hr/recruitment` |
| `CMS/src/lib/addon-navigation.ts` | `/marketplace` | `/tenant/addon` |
| `CMS/src/components/addons/tenant-addon-storefront.tsx` (`LAUNCH_URLS`) | `/biometric-sync` | `/tenant/biometric-sync` |
| `CMS/src/components/addons/tenant-addon-storefront.tsx` (`LAUNCH_URLS`) | `/assets` | `/hr/assets` |
| `CMS/src/components/addons/tenant-addon-storefront.tsx` (`LAUNCH_URLS`) | `/me/vernacular` | `/me/settings` *(page does not exist in `CMS/src/app`)* |
| `CMS/src/components/addons/tenant-addon-storefront.tsx` (`LAUNCH_URLS`) | `/outbound-webhooks` | `/addons/webhook/endpoints` |
| `CMS/src/components/addons/tenant-addon-storefront.tsx` (`LAUNCH_URLS`) | `/documents` | `/hr/documents` |
| `CMS/src/components/addons/tenant-addon-storefront.tsx` (`LAUNCH_URLS`) | `/recruitment` | `/hr/recruitment` |
| `CMS/src/lib/navigation-registry.ts` | 12 legacy routes (`/biometric-sync*`, `/hr/lifecycle/awards`, `/hr/media`, `/settings/custom-domain`, `/users`, `/me/media`, `/client`) | Point to canonical `/tenant/*`, `/hr/*`, `/me/*`, `/customer/*` routes |
| `CMS/src/nav/registry.ts` | 26 legacy routes (`/biometric-sync*`, `/it-admin-dashboard`, `/ai-team-performance-insights`, `/leave*`, `/departments`, `/designations`, `/attendance`, `/shifts`, `/holidays`, `/recruitment`, `/candidate-pipeline`, `/interview-scheduler`, `/offer-management`, `/performance-review`, `/hr-analytics`, `/asset-register`, `/assignments`, `/asset-analytics`, `/tenant/addons`) | Reconcile to canonical routes in `CMS/src/app/` |

---

## 2. Duplicate Menu & Portal References

| Feature | Current Duplication Across Sidebars | Target Consolidation |
| :--- | :--- | :--- |
| **Chat** | Appears in `Tenant -> Main -> Applications -> Chat` (`/hr/chat`), `HR -> Overview -> Chat` (`/hr/chat*`), `Employee -> Overview -> Team Chat` (`/me/chat`), while `/tenant/chat*`, `/me/chat/groups|contacts|calls`, `/apps/chat/*` exist unlinked | Single Common App (`Chat`) resolved by `CommonAppRegistry` in **Section 2: APPS**, context-aware per portal (`/tenant/chat*`, `/hr/chat*`, `/me/chat*`) |
| **Calendar** | Appears in `Tenant -> Main -> Applications -> Workspace Calendar` (`/tenant/calendar`), `Tenant -> Project Management -> Calendar` (`/calendar`), `HR -> Overview -> Calendar` (`/hr/calendar`), `Employee -> Overview -> My Calendar` (`/me/calendar`) | Single Common App (`Calendar`) in **Section 2: APPS**; removed from `Project Management` and no `tenantSkip` hack |
| **Tasks & To-do** | Appears in `Tenant -> Main -> Applications -> To-Do & Tasks` (`/tenant/todo`), `HR -> Overview -> Todo & Tasks` (`/hr/todo`, `/hr/todo/gantt`), `Employee -> Overview -> My Tasks & Todo` (`/me/todo`, `/me/todo/gantt`); `/tenant/todo/gantt` exists unlinked | Single Common App (`Tasks & To-do`) in **Section 2: APPS** with Task List, My To-do, Team Tasks, Gantt View & Task Timeline; project-specific tasks stay inside Projects (`?tab=tasks`) |
| **Mail** | Appears in `Tenant -> Main -> Applications -> Email` (`/email`) and `System -> Workspace & Integrations -> Email Accounts` (`/settings/email-accounts`), absent from Employee & HR common apps | Common App (`Mail`) in **Section 2: APPS** with Mail Inbox (`/email`) and Email Accounts (`/settings/email-accounts`) where authorized |
| **HR & Workforce Suite in Tenant** | `DreamsSidebar` renders `TENANT_SIDEBAR_SECTIONS -> HRM` (9 items) **AND** injects the entire `hrSidebar` below `System & Administration`, plus `HR & Workforce Add-ons` and `Extensions & Connectors` with duplicate links (`/hr/documents`, `/hr/documents/contracts`, `/hr/meetings`, `/learning-analytics`, `/call-history`, `/workflows`, `/esignature`, `/currencies`) | Consolidated cleanly under **Section 3 -> 5. HR & People** and contextual parent Business Modules with zero duplicate links |

---

## 3. Duplicate / Legacy Alias Pages in `CMS/src/app/(workspace)` (Keep as Compatibility Aliases)

These routes exist as thin wrappers or legacy aliases and must be preserved for deep-link/bookmark compatibility (while never shown twice in sidebars):
- `/dashboard`, `/workspace`, `/hrm-dashboard`, `/manager-hub`, `/client-dashboard`, `/vendor-dashboard`, `/help-desk-dashboard`
- `/me` (root), `/me/attendance`, `/me/leave`, `/me/lifecycle`, `/me/payroll`, `/me/performance`, `/me/recruitment`, `/me/training`, `/me/lifecycle/terminations`, `/me/recruitment/interview-rounds`, `/me/recruitment/job-locations`
- `/tenant` (root), `/customer` (root), `/vendor` (root)
- `/hr/attendance/timesheet` (alias of `/hr/attendance/timesheets`), `/hr/organization/structure` (alias of `/hr/organization`), `/hr/payroll/salaries` (alias of `/hr/payroll/employee-salaries`), `/hr/recruitment/career` (alias of `/hr/recruitment/career-site`), `/hr/training/trainings` (alias of `/hr/training/employee-trainings`)
- `/apps/chat/chats`, `/apps/chat/chat-groups`, `/apps/chat/chat-contact`, `/attendance-employee`, `/attendance-report`, `/employee-report`, `/payslip-report`, `/onboarding`, `/ai`, `/training`
- `/super06` (Super Admin alternate login/root entry)
