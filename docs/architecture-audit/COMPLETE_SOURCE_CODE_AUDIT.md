# Complete Source Code Audit — MasterHRMS

**Audit Date:** 2026-12-14  
**Scope:** Full-stack forensic audit of Frontend (`CMS/src/`), Backend (`server/src/`), Database (`server/prisma/schema.prisma`), Mobile (`mobile-app/`), and Tests (`tests/e2e/`, `server/src/**/*.test.ts`).

---

## 1. Repository & Runtime Baseline

| Component | Path | Tech Stack | Baseline Verification |
| :--- | :--- | :--- | :--- |
| **Active Frontend** | `CMS/` (`CMS/next.config.ts`) | Next.js 16.1.6 + React 19 + TanStack Query | 741 `page.tsx` routes (`624` in `(workspace)`) |
| **Legacy Frontend** | `src/` (root) | TanStack Start / Vite (legacy parallel files) | Retained in root; active UI is `CMS/` |
| **Backend API** | `server/` (`server/src/index.ts`) | Express + Prisma 5.19.1 + PostgreSQL | `typecheck:server` **PASS** (0 errors); `vitest`: **46/48 files, 376/378 tests PASS** |
| **Route Integrity** | `scripts/validate_routes_integrity.cjs` | Node AST/regex verifier | **FAIL (50 dead/redirect-only targets)** across nav registries |
| **Mobile App** | `mobile-app/` | Expo / React Native | Consumes `/api/auth/me` (`permissions`, `coreModules`, `enabledModules`, `activeAddons`) |

---

## 2. Discrepancies Between Baseline Docs (`docs/sidebar-menus/*.md`) & Code

1. **`validate:routes` Dead Routes in Nav Manifests (50 total):**
   - `CMS/src/nav/tenant-addons.ts`: `/biometric-sync` (moved to `/tenant/biometric-sync` via `next.config.ts` redirect), `/performance-indicator` (moved to `/hr/performance/indicators`).
   - `CMS/src/lib/addon-navigation.ts`: `/ai-assistant` (redirect to `/addons/ai-assistant/settings`), `/attendance` (redirect to `/hr/attendance/records`), `/recruitment` (redirect to `/hr/recruitment`), `/marketplace` (redirect to `/tenant/addon`).
   - `CMS/src/components/addons/tenant-addon-storefront.tsx` (`LAUNCH_URLS`): `/biometric-sync`, `/assets`, `/me/vernacular`, `/outbound-webhooks`, `/documents`, `/recruitment`.
   - `CMS/src/nav/registry.ts` (26 dead/legacy routes) & `CMS/src/lib/navigation-registry.ts` (12 dead/legacy routes).
2. **Duplicate Sidebar/Registry Definitions:**
   - 5 separate navigation definitions exist simultaneously: `CMS/src/nav/tenant-sidebar.ts`, `CMS/src/nav/hr-sidebar.ts`, `CMS/src/nav/employee-sidebar.ts`, `CMS/src/nav/registry.ts` (used by `navigation-registry.ts`), and `CMS/src/lib/navigation-registry.ts` (used by `PortalSidebar`).
   - Meanwhile, `CMS/src/components/dreams-sidebar.tsx` is the actual production sidebar renderer for Tenant/HR/Employee/Partner portals, while `SuperShell.tsx` hardcodes `ALL_SUPER_SEARCH_ITEMS` locally.
3. **Tenant Sidebar Duplication & Ordering Gaps:**
   - Common workspace apps (`Chat`, `Calendar`, `Todo & Tasks`, `Mail`) are scattered inside `Main -> Applications` (for Tenant), `Overview` (for HR), `Overview` (for Employee), and `Project Management -> Calendar` (`/calendar`).
   - HR uses `tenantSkip: true` flags in `hr-sidebar.ts` to hide duplicate `Chat`/`Calendar`/`Todo`/`Notifications`/`Projects`/`Profile` when embedded inside the Tenant sidebar, rather than resolving from a shared Common Apps Registry.
   - `TENANT_SIDEBAR_SECTIONS` does not group under the target 3-tier hierarchy (`1. Dashboard`, `2. Apps [Chat, Calendar, Tasks & To-do, Mail]`, `3. Business Modules [11 canonical domains]`), and embeds raw `hrSidebar` + `EXTENSIONS & ADD-ONS` at the bottom instead of placing enabled add-ons contextually inside their parent Business Modules.
   - `CMS/src/app/(workspace)/me/mail/` does not exist yet (Mail `/email` and `/settings/email-accounts` exist as shared workspace routes), and `/me/chat/groups`, `/me/chat/contacts`, `/me/chat/calls`, `/tenant/chat/*`, `/tenant/todo/gantt` exist as `page.tsx` routes without sidebar links.

---

## 3. Critical Security, RBAC & Entitlement Gaps Identified

### Gap S1: Super Admin Add-on Master Control Cannot Disable Purchased/Plan Add-ons & Lacks Platform-Level Enforcement
- **Platform-level gap (`Addon.status`):** `PUT /api/super/addons/:id` updates `Addon.status` (`active` / `disabled`), **but** `server/src/middleware/entitlements.ts` (`checkTenantEntitlement`) and `server/src/routes/addons.routes.ts` (`GET /api/addons/entitlements`) **never read `Addon.status`**. Disabling an add-on in `/super/marketplace` hides it from the catalog list but does NOT block existing tenants or API endpoints.
- **Organization-level gap (`super.routes.ts` lines 3817–3827 & 4056–4066):** `POST /api/super/tenants/:id/addons/:addonSlug/revoke` and `/toggle` actively **reject** (`400 PURCHASED_ENTITLEMENT_PROTECTED`) disabling any add-on that was commercially purchased or plan-included, and `/toggle` overwrites `status` to `"cancelled"` and mutates `features.source` to `"MANUAL_ASSIGNMENT"`, destroying purchase/subscription state.
- **Missing `superAdminOverride` on `TenantAddon`:** Unlike `TenantModule` (which has `superAdminOverride: "inherit" | "force_enabled" | "force_disabled"`), `TenantAddon` has no non-destructive override mechanism that preserves `status` / `plan` / `features` / purchase history while disabling access for a specific organization.

### Gap S2: Hardcoded Frontend Add-on Gating & Unprotected Add-on Routes
- `CMS/src/components/layout/WorkspaceShell.tsx` (lines 1641–1718) only guards **12** hardcoded route prefixes (`isWooRoute`, `isShopifyRoute`, `isGoogleRoute`, `isTallyRoute`, `isWhatsappRoute`, `isRazorpayRoute`, `isBiometricRoute`, `isStrategyRoute`, `isAiOcrRoute`, `isSmartReportsRoute`, `isSmartDashboardRoute`, `isAiAdvisorRoute`).
- Even though `CMS/src/lib/navigation-resolver.ts` exports `ROUTE_ENTITLEMENT_MAP` (covering 60+ add-on routes), `WorkspaceShell.tsx` does **not** enforce `ROUTE_ENTITLEMENT_MAP` on direct URL navigation! Thus `/addons/ai-document/*`, `/addons/ai-assistant/*`, `/addons/planning/*`, `/addons/webhook/*`, `/hr/attendance/smart`, `/hr/attendance/kiosk`, `/hr/performance/appraisals`, `/hr/payroll/compensation`, `/hr/payroll/ewa`, `/hr/benefits`, `/hr/compliance/*`, `/hr/workforce-planning`, `/hr/lifecycle/exit-intelligence`, `/hr/talent/succession-skills`, `/hr/engagement`, `/hr/analytics/people-ai`, `/hr/integrations/enterprise`, `/hr/plant-operations`, `/verticals/*`, and their `/me/*` counterparts render directly via URL even when disabled!

### Gap S3: Frontend Privilege Escalation (`hr_admin` treated as `WorkspaceAdmin` / `TenantAdmin`)
- In `CMS/src/lib/navigation-resolver.ts` (lines 354–363), `isWorkspaceAdmin` returns `true` for `hr_admin`, `hr`, `hr-admin`, and `HR Admin`! In `isAccessPermitted`, `isWorkspaceAdmin` bypasses all permission checks!
- In `CMS/src/lib/route-guards.ts` (lines 93–101), `isTenantAdmin` returns `true` for `hradmin`, `hr_admin`, `hrmanager`, `hr_manager`, `hr` — allowing HR roles to pass `targetPortal === "tenant"` and bypass `requiredPermission`.

### Gap S4: Missing Individual User Permission Overrides, Record Scopes & Permission Versioning
- `server/prisma/schema.prisma` has `WorkspaceRole`, `Permission`, `RolePermission`, and `UserRoleAssignment`, but **no model/storage for per-user permission overrides** (explicit GRANT / explicit DENY with deny-precedence), **no permission version / session invalidation tracking** on role/override changes, and **no record scope resolution** (`own`, `assigned`, `team`, `department`, `branch`, `tenant`) attached to permissions/assignments.
- `CMS/src/components/roles/manage-roles-console.tsx` lacks: user assignment/removal from roles, permission templates, user-level override management UI, record-scope selection, and live role status toggling.
- `CMS/src/lib/permissions.ts` (`usePermissions` / `hasPermission`) and `server/src/middleware/auth.ts` (`requirePermission`) do not evaluate per-user GRANT/DENY overrides or `permissionVersion`.

### Gap S5: Backend Routes Missing Entitlement / RBAC Enforcement
- Need forensic verification & enforcement across all add-on routers (`strategy-studio.routes.ts`, `verticals-*.routes.ts`, `sms-gateway` / `omnichannel`, `suggestion-box.routes.ts`, `notice-board` / `internal-reminders` / `public-api` / `backup-restore` / `activity-logs` in `platform-foundation.routes.ts`, `ai.routes.ts`, `esignature.routes.ts`, `workflows.routes.ts`, `smart-dashboard.routes.ts`, `smart-reports.routes.ts`, `projects*.routes.ts`, `todos.routes.ts`, `calendar.routes.ts`, `email.routes.ts`, `chat.routes.ts`).

### Gap S6: Create/Edit Page UX Optimization
- Dedicated create/edit routes exist where modals/drawers or parent tabs are cleaner (e.g., `/addons/webhook/endpoints/new`, `/hr/documents/templates/create`, `/hr/documents/contract-templates/create`, `/hr/recruitment/job-postings/new`, `/addons/planning/challenges/new`), while complex multi-step workflows (`/hr/employees/new` 2,086 lines, `/invoice/create`, `/proposals/create`, `/addons/planning/charters/new` 525 lines) should remain dedicated pages/wizards while supporting deep links and backward-compatible URLs.
