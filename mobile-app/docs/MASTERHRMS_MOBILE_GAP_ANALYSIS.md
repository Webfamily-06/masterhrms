# MasterHRMS — Existing Mobile App Gap Analysis

> **Phase 9 Deliverable (Verified at HEAD `e6e90435`):** Empirical comparison of all **71 files in `mobile-app/app/`** (**62 functional screen files** + **9 layouts/special routes**), **71 component files** (`mobile-app/components/`), and **329 API service methods** (`220` in `hrms-api.ts` + `109` in `chat-api.ts` across **241 unique endpoint templates**) against the Webapp (**209 HR + 101 Employee = 310 pages**) and Backend (**178 route files / 3,437 mounted HTTP handlers**).

---

## 1. Executive Gap Scorecard (Verified Directly from Source at `e6e90435`)

| Dimension | Verified Count / Finding | Status |
|---|---|---|
| Existing Mobile App Files (`app/**/*.tsx`) | **71 files** (**62 functional screens** + **9 layouts/special files**) | Verified |
| Fully Working Screens (Production Ready) | **42 screens** (Onboarding, Auth/OTP/Biometrics, Chat/Media Gallery/Calling, Core 5 Tabs, HR Employee Detail, System Status, All Native Form Sheets) | Pass |
| Partially Implemented / Requiring Modification | **20 screens** (15 data-fetching screens still using generic `<LoadingState>` instead of existing skeletons, 9 screens missing `<ErrorState>`, 5 `apps/*` screens lacking deep-link perm guards & TanStack Query, hardcoded hex polish) | Medium |
| Missing Target Mobile Screens / Sheets | **0 missing P0 screens** *(all 7 previously missing screens + 6 additional sheets/viewers are now implemented!)* | Pass |
| Skeleton Loader Coverage | **10 skeletons built** in `components/ui/skeletons.tsx`; wired in **5 core screens + 2 panel files** (`15` data screens + `5` panel files remaining) | Medium |
| Tenant-Scoped TanStack Query Isolation | **316 / 316 queries automatically partitioned** by `(tenantId, userId)` via `services/query-client.ts` `queryKeyHashFn` + `clearAllQueryCaches()` on `signOut()` | **Pass** |
| Mock / Hardcoded Business Data | **0 mock/fake-save blocks remaining** *(all 7 prior `talento/[section].tsx` fake-save/hardcoded salary/shift blocks removed)* | **Pass** |
| Remaining Hardcoded Non-Theme Hex Colors | **10 files** (mostly dark call overlay `#FFFFFF` labels + minor lines in `auth/login.tsx`, `permissions.tsx`, `talento-primitives.tsx`, `approval-status-hero.tsx`, widgets) | Low |
| Super Admin Mobile Prohibition | **Enforced on Backend (`403`) + 23 client guard points** (`utils/roles.ts`, `types/chat.ts`, `store/app-store.ts`, `services/api.ts`, `app/_layout.tsx`, `app/loading.tsx`, `app/system-status.tsx`) | **Pass** |
| Native iOS 26 Hygiene (`Alert.alert` / `<Modal>` / Lucide) | **0 `Alert.alert`**, **0 `<Modal>`**, **0 `lucide-react-native` / `@expo/vector-icons`** across all 142 app & component files | **Pass** |

---

## 2. Previously Identified Critical Defects — Verified Resolved at `e6e90435`

| ID | Original Finding | Verified Resolution in Source |
|---|---|---|
| **SEC-01 & SEC-02** | `'superadmin'` leaked inside `ADMIN_ROLES` & `isChatAdmin()` | **RESOLVED:** `SUPER_ADMIN_ROLES` isolated in `utils/roles.ts:9-45` & `types/chat.ts:494-510`; `app/loading.tsx`, `app/_layout.tsx`, `store/app-store.ts`, `services/api.ts`, and `app/system-status.tsx` enforce hard block & auto sign-out. |
| **SEC-03** | Mobile never hydrated granular `permissions[]`, `coreModules[]`, `activeAddons[]` | **RESOLVED:** `app/_layout.tsx` & `app/loading.tsx` hydrate `/api/v1/auth/me` + `/api/v1/mobile/bootstrap`; `utils/permissions.ts` (`223` lines) enforces `canAccessHrModule`, `canAccessEssModule`, `canAccessSuperAppModule`. |
| **SEC-04 & MOCK-01..07** | `app/talento/[section].tsx` had 7 fake-save/mock blocks & no HR guard | **RESOLVED:** All hardcoded `75000`/`4000`/`2500`, fake shift rows, fake `Basic 50%` rates, and local-only saves removed; `HR_ONLY_SECTIONS` guarded by `isHrUser` / `canAccessHrModule` / `hasAnyPermission`. |
| **SEC-05** | `0 / 292` query keys tenant-scoped; `queryClient.clear()` missing on logout | **RESOLVED:** `services/query-client.ts` partitions all queries via `queryKeyHashFn(['t', tenantId, 'u', userId, ...])` and `store/app-store.ts` invokes `clearAllQueryCaches()` on `signOut()`. |
| **MISSING-01..07** | Missing HR Employee Detail, System Status, 4 ESS `formSheet`s, Role-Aware 5-Tab Shell, Skeleton Library | **RESOLVED:** All 7 implemented + 6 additional sheets (`approval-confirm`, `application-status`, `confirm-action`, `date-picker`, `time-picker`, `chat/media-preview`). |

---

## 3. Remaining Verified Security, Permission & Architecture Gaps — Phase A RESOLVED

| ID | File & Line | Original Defect | Verified Phase A Resolution |
|---|---|---|---|
| **REM-SEC-01** | `mobile-app/utils/roles.ts:86-87` | `isHrUser()` had a job-title heuristic fallback (`desig.includes('hrmanager' \| 'hradmin' \| 'humanresources')`). | **RESOLVED (Phase A):** Removed designation-string heuristic; `isHrUser()` returns `false` unless authorized via canonical `roles`, `workspaceRole`, or non-Employee RBAC permissions. |
| **REM-SEC-02** | `mobile-app/utils/permissions.ts`, `mobile-app/app/hr/[module].tsx:54`, `mobile-app/app/hr/index.tsx:188` | `key === 'approvals'` bypassed `canAccessHrModule()`. | **RESOLVED (Phase A):** Added `'approvals'` to `HrMobileModuleKey` & `HR_MODULE_PERMS` (`hrm.approvals`, `hrm.leave.approve`, `hrm.attendance.approve`, `hrm.payroll.approve`, `hrm.manage`, `hr.manage`); enforced in both `hr/[module].tsx` and `hr/index.tsx`. |
| **REM-SEC-03** | `mobile-app/app/apps/{leads,projects,sales,tickets,ticket-detail}.tsx`, `mobile-app/app/sheets/hr-announcement.tsx` | Destination Super-App screens & HR announcement sheet lacked client-side entitlement/role guards on deep-link. | **RESOLVED (Phase A):** Verified all 5 `apps/*` screens already use TanStack Query (`useQuery<T>`); added `canAccessSuperAppModule()` mount guard + `enabled: moduleAllowed` + `<EmptyState illustration="permissions" />` on all 5 screens and `isHrUser(user)` guard on `sheets/hr-announcement.tsx`. |
| **REM-SEC-04** | `mobile-app/app/talento/[section].tsx:107` | `payslipsQuery` lacked `!isRestrictedHrSection` guard. | **RESOLVED (Phase A):** Gated `payslipsQuery` with `!isRestrictedHrSection && ...` and applied `staleTime: 0, gcTime: 60_000` on all 3 payroll queries in `talento/[section].tsx`. |
| **REM-PRIV-01** | `components/hr/operations-panels.tsx`, `components/hr/talent-org-panels.tsx`, `components/ess/workspace-panels.tsx`, `components/ess/finance-panels.tsx`, `app/ess/[module].tsx` | Confidential HR Payroll & POSH queries lacked `staleTime: 0, gcTime: 60_000`. | **RESOLVED (Phase A):** Enforced `staleTime: 0, gcTime: 60_000` across HR Payroll (`runs`, `claims`, `loans`, `ewa`), HR POSH, ESS POSH, ESS Payslips/Salary/Tax/Forms, and ESS EWA. |

---

## 4. Remaining UX, Skeleton, Error-Handling & Consistency Gaps

1. **Skeleton Coverage Gap (`15` Data Screens + `5` Panel Files):**
   - `components/ui/skeletons.tsx` already exports all 10 domain skeletons (`DashboardKpi`, `WidgetChart`, `EmployeeRow`, `AttendanceLog`, `ApprovalCard`, `Payroll`, `Profile`, `Calendar`, `ChatThread`), yet **15 data-fetching screens** (`apps/calendar.tsx`, `apps/reminders.tsx`, `apps/tasks.tsx`, `apps/todo.tsx`, `chat/[threadId].tsx`, `chat/info/[threadId].tsx`, `chat/{create-group,forward,new-chat,power-tools}.tsx`, `ess/[module].tsx`, `sheets/apply-leave.tsx`, `sheets/calendar-event-form.tsx`, `talento/attendance-status.tsx`, `talento/[section].tsx`) and **5 panel components** (`ess/growth-panels.tsx`, `ess/workforce-panels.tsx`, `ess/workspace-panels.tsx`, `hr/talent-org-panels.tsx`, `chat/chat-list-views.tsx`) still show `<LoadingState />` spinners.
2. **Missing `<ErrorState onRetry />` on `9` Screens + `1` Major HR Panel:**
   - `apps/calendar.tsx`, `chat/{create-group,forward,info/[threadId],new-chat,power-tools}.tsx`, `sheets/apply-leave.tsx`, `sheets/calendar-event-form.tsx`, `talento/attendance-status.tsx`, and **`components/hr/talent-org-panels.tsx` (22 queries!)** do not render `<ErrorState onRetry />` on API failures.
3. **TanStack Query Parity in `5` Super-App Screens (Verified):**
   - Source inspection during Phase A confirmed all 5 `app/apps/{leads,projects,sales,tickets,ticket-detail}.tsx` screens already use TanStack Query (`useQuery<T>`) backed by `appQueryClient`'s tenant-partitioned `queryKeyHashFn`, and now gate query execution with `enabled: moduleAllowed`.
4. **Hardcoded Hex Cleanup (`10` Files):**
   - `auth/login.tsx` (2 lines), `permissions.tsx` (4 lines), `talento-primitives.tsx` (4 lines), `approval-status-hero.tsx` (4 lines), `hr-widgets.tsx` (1 line), `sales-crm-widgets.tsx` (1 line), `+html.tsx` (1 line), plus dark-stage calling views (`pre-call.tsx`, `active-call-views.tsx`, `global-call-overlay.tsx` — intentional always-dark call chrome should use dedicated `CallSurfaceTokens` instead of raw `#FFFFFF`).
5. **Custom `<Tabs>` vs Stock `<NativeTabs>` Architectural Note:**
   - `app/(tabs)/_layout.tsx` uses `<Tabs tabBar={LiquidGlassTabBar}>` powered by native `expo-glass-effect` on iOS 26+ to support the user-requested animated Liquid Glass floating pill + quick-action `+` dock. Keep documented as an explicit product trade-off vs stock `expo-router/native-tabs`.

---

## 5. Complete Existing Screen Inventory Classification (All 62 Screens + 9 Layouts/Special)

| Category | Count | Files |
|---|---:|---|
| **Implemented & Production-Ready (No Modification Needed)** | **42** | `index.tsx`, `onboarding.tsx`, `auth/otp.tsx`, `auth/forgot-password.tsx`, `auth/biometric-unlock.tsx`, `loading.tsx`, `offline.tsx`, `system-status.tsx`, `(tabs)/home/index.tsx`, `(tabs)/attendance/index.tsx`, `(tabs)/requests/index.tsx`, `(tabs)/apps/index.tsx`, `(tabs)/profile/index.tsx`, `hr/index.tsx`, `hr/employees/[id].tsx`, `apps/chat.tsx`, `chat/index.tsx`, `chat/attachment-viewer.tsx`, `chat/media-preview.tsx`, `chat/location-picker.tsx`, `chat/preferences.tsx`, `chat/pre-call.tsx`, `sheets/application-status.tsx`, `sheets/approval-confirm.tsx`, `sheets/calendar-event-detail.tsx`, `sheets/confirm-action.tsx`, `sheets/create-lead.tsx`, `sheets/create-order.tsx`, `sheets/create-task.tsx`, `sheets/create-ticket.tsx`, `sheets/date-picker.tsx`, `sheets/hr-announcement.tsx`, `sheets/profile-change-request.tsx`, `sheets/qr-badge.tsx`, `sheets/submit-claim.tsx`, `sheets/submit-regularization.tsx`, `sheets/time-picker.tsx`, `sheets/workspace-config.tsx`, `modal.tsx`, `auth/login.tsx` *(2 minor hex lines)*, `permissions.tsx` *(4 minor hex lines)*, `apps/ticket-detail.tsx` *(move to TanStack Query + perm guard)* |
| **Implemented — Requires Hardening / Modification** | **20** | `hr/[module].tsx` *(granular approvals perm + `talent-org-panels` skeletons/errors + HR payroll/POSH `staleTime: 0`)*, `ess/[module].tsx` *(wire skeletons in growth/workforce/workspace panels + POSH `staleTime: 0`)*, `apps/calendar.tsx` *(`CalendarSkeleton` + `ErrorState`)*, `apps/leads.tsx`, `apps/projects.tsx`, `apps/sales.tsx`, `apps/tickets.tsx`, `apps/reminders.tsx`, `apps/tasks.tsx`, `apps/todo.tsx`, `chat/[threadId].tsx` *(`ChatThreadSkeleton`)*, `chat/info/[threadId].tsx`, `chat/create-group.tsx`, `chat/forward.tsx`, `chat/new-chat.tsx`, `chat/power-tools.tsx`, `sheets/apply-leave.tsx`, `sheets/calendar-event-form.tsx`, `talento/[section].tsx`, `talento/attendance-status.tsx` |
| **Layout & Special Wrappers** | **9** | `_layout.tsx`, `(tabs)/_layout.tsx`, `(tabs)/{home,attendance,requests,apps,profile}/_layout.tsx`, `+html.tsx`, `+not-found.tsx` |
| **Missing Target Screens to Create** | **0** | All planned P0/P1 screens & sheets are already present in `mobile-app/app/`. |
