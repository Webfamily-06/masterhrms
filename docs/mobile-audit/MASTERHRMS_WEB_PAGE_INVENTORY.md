# MASTERHRMS — Web App Router Page Inventory & Methodology

**Audit Date:** 2026-12-14  
**Total Workspace `page.tsx` Files:** 624 (excluding layouts, `loading.tsx`, `error.tsx`, API route handlers).

## Exact Page Counting Methodology
1. **Scoped Portal Scanning:** Scanned all `page.tsx` / `page.ts` files under `CMS/src/app/(workspace)/`:
   - Strict `/hr/**`: **222** page files.
   - Shared workspace pages linked directly by `hrSidebar` / `COMMON_APPS_REGISTRY` (`hr`): **10** page files (`/calendar`, `/email`, `/hrm-dashboard`, `/milestones`, `/project-report`, `/projects`, `/projects/workload`, `/settings/email-accounts`, `/sourcing-campaigns`, `/timesheets`).
   - Strict `/me/**`: **102** page files.
   - Shared workspace pages linked by `employeeSidebar` / `MANAGER ONLY` / `COMMON_APPS_REGISTRY` (`me`): **4** page files (`/email`, `/meeting-hub`, `/settings/email-accounts`, `/timesheets`).
2. **Deduplication & Aliases:**
   - **Combined Deduplicated Unique URLs across HR + Employee:** **335** (`/email`, `/settings/email-accounts`, `/timesheets` are shared by both portals).
   - **Re-export / Redirect Wrapper Files:** 17 HR wrappers + 28 Employee wrappers reuse shared canonical page implementations (e.g., `hr/assets/page.tsx` reused by `/me/assets`, and 19 `router-compat` redirect wrappers like `/hr/reports/attendance`).
3. **Navigation Categorization:**
   - **Sidebar-linked Pages:** 190 HR + 94 Employee = 284.
   - **Non-sidebar Pages:** 42 HR (12 contextually linked + 30 dynamic `[id]` detail/edit/legacy routes) + 12 Employee (2 contextually linked + 10 index/secondary routes).
   - **Dynamic `[param]` Routes:** 26 HR + 0 Employee = 26.

## Reused Canonical Implementation Groups
- **`CMS/src/app/(workspace)/email/page.tsx`** -> `/email`, `/email`
- **`CMS/src/app/(workspace)/hr/assets/page.tsx`** -> `/hr/assets`, `/me/assets`
- **`CMS/src/app/(workspace)/hr/attendance/records/page.tsx`** -> `/hr/attendance`, `/hr/attendance/records`
- **`CMS/src/app/(workspace)/hr/attendance/policies/page.tsx`** -> `/hr/attendance/policies`, `/me/attendance/policies`
- **`CMS/src/app/(workspace)/hr/attendance/shifts/page.tsx`** -> `/hr/attendance/shifts`, `/me/attendance/shifts`
- **`CMS/src/lib/router-compat.tsx`** -> `/hr/attendance/timesheet`, `/hr/dashboard`, `/hr/organization`, `/hr`, `/hr/payroll/salaries`, `/hr/recruitment/career`, `/hr/recruitment/onboarding`, `/hr/reports/attendance`, `/hr/reports/attrition`, `/hr/reports/custom`, `/hr/reports/headcount`, `/hr/reports/payroll`, `/hr/reports/statutory`, `/hr/reports/training`, `/hr/training/trainings`, `/me/account`, `/me/attendance/records`, `/me/lifecycle/terminations`, `/me`
- **`CMS/src/app/(workspace)/hr/documents/acknowledgements/page.tsx`** -> `/hr/documents/acknowledgements`, `/me/documents/acknowledgements`
- **`CMS/src/app/(workspace)/hr/documents/contracts/page.tsx`** -> `/hr/documents/contracts`, `/me/documents/contracts`
- **`CMS/src/app/(workspace)/hr/documents/page.tsx`** -> `/hr/documents`, `/me/documents`
- **`CMS/src/app/(workspace)/hr/leave/policies/page.tsx`** -> `/hr/leave/policies`, `/me/leave/policies`
- **`CMS/src/app/(workspace)/hr/lifecycle/complaints/page.tsx`** -> `/hr/lifecycle/complaints`, `/me/lifecycle/complaints`
- **`CMS/src/app/(workspace)/hr/lifecycle/promotions/page.tsx`** -> `/hr/lifecycle/promotions`, `/me/lifecycle/promotions`
- **`CMS/src/app/(workspace)/hr/lifecycle/resignations/page.tsx`** -> `/hr/lifecycle/resignations`, `/me/lifecycle/resignation`
- **`CMS/src/app/(workspace)/hr/lifecycle/transfers/page.tsx`** -> `/hr/lifecycle/transfers`, `/me/lifecycle/transfers`
- **`CMS/src/app/(workspace)/hr/lifecycle/trips/page.tsx`** -> `/hr/lifecycle/trips`, `/me/lifecycle/trips`
- **`CMS/src/app/(workspace)/hr/lifecycle/warnings/page.tsx`** -> `/hr/lifecycle/warnings`, `/me/lifecycle/warnings`
- **`CMS/src/app/(workspace)/hr/meetings/action-items/page.tsx`** -> `/hr/meetings/action-items`, `/me/meetings/action-items`
- **`CMS/src/app/(workspace)/hr/meetings/page.tsx`** -> `/hr/meetings`, `/me/meetings`
- **`CMS/src/app/(workspace)/hr/organization/announcements/page.tsx`** -> `/hr/organization/announcements`, `/me/organization/announcements`
- **`CMS/src/app/(workspace)/hr/organization/holidays/page.tsx`** -> `/hr/organization/holidays`, `/me/organization/holidays`
- **`CMS/src/app/(workspace)/hr/performance/goals/page.tsx`** -> `/hr/performance/goals`, `/me/performance/goals`
- **`CMS/src/app/(workspace)/hr/performance/reviews/page.tsx`** -> `/hr/performance/reviews`, `/me/performance/reviews`
- **`CMS/src/app/(workspace)/hr/recruitment/job-postings/page.tsx`** -> `/hr/recruitment/job-postings`, `/me/recruitment/job-postings`
- **`CMS/src/app/(workspace)/hr/training/employee-trainings/page.tsx`** -> `/hr/training/employee-trainings`, `/me/training/trainings`
- **`CMS/src/app/(workspace)/hr/training/programs/page.tsx`** -> `/hr/training/programs`, `/me/training/programs`
- **`CMS/src/app/(workspace)/hr/training/sessions/page.tsx`** -> `/hr/training/sessions`, `/me/training/sessions`
- **`CMS/src/app/(workspace)/hr/zoom-meetings/page.tsx`** -> `/hr/zoom-meetings`, `/me/zoom-meetings`
- **`CMS/src/app/(workspace)/settings/email-accounts/page.tsx`** -> `/settings/email-accounts`, `/settings/email-accounts`
- **`CMS/src/app/(workspace)/timesheets/page.tsx`** -> `/timesheets`, `/timesheets`
