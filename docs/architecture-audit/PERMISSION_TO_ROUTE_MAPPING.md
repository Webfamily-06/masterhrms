# PERMISSION TO ROUTE MAPPING

## 1. Portal & Role Isolation Baseline
| Portal Prefix | Allowed Principals | Guard Mechanism |
|---|---|---|
| `/super/*` | `super_admin` | `SuperShell.tsx`, `requireSuperAdmin`, backend route prefix `/api/super/*` |
| `/tenant/*` | Tenant Admin (`Workspace Admin`, `admin`, `tenant_admin`, `owner`) or permitted roles | `WorkspaceShell.tsx`, `evaluateRouteAccess`, `requireWorkspaceAdminGuard` (`hr_admin` no longer auto-elevates to `isWorkspaceAdmin`!) |
| `/hr/*` | `hr_admin`, `hr_manager`, `Workspace Admin`, or users with explicit `hrm.*` / `hr.*` permissions (non-Employee) | `WorkspaceShell.tsx`, `hr-rbac.middleware.ts`, `filterHRSidebar` |
| `/me/*` | All authenticated workspace users (`employee`, `manager`, `hr`, `tenant_admin`) | `WorkspaceShell.tsx` `EMPLOYEE_ALLOWED_PREFIXES`, `filterEmployeeSidebar` |
| `/customer/*` & `/client-dashboard` | `client` / `customer` | `CUSTOMER_ALLOWED_PREFIXES` |
| `/vendor/*` | `vendor` / `supplier` | `VENDOR_ALLOWED_PREFIXES` |

## 2. Backend Module & Add-on API Enforcement Matrix
| API Route Group | Entitlement / Add-on Middleware | Permission / Role Enforcement |
|---|---|---|
| `/api/super/*` | Platform scope | `requireAuth`, `requireSuperAdmin` |
| `/api/workspace/roles*`, `/rbac/users`, `/users/:id/permission-overrides` | Tenant workspace | `requireAuth`, `requireWorkspaceAdminGuard`, anti-escalation check |
| `/api/addons/ai-document/*` | `requireAddon("ai-document")` | `requireAuth`, `resolveTenantContext` |
| `/api/addons/ai-assistant/*` | `requireAddon("ai-assistant")` | `requireAuth` |
| `/api/addons/planning/*` | `requireAddon("planning")` | `requireAuth` |
| `/api/strategy-studio/*` | `checkTenantEntitlement(..., ["planning", "strategy-studio", "swot", "pestel"])` | `requireAuth`, `resolveTenantContext` |
| `/api/addons/webhook/*` | `requireAddon("webhook")` | `requireAuth` |
| `/api/esignature/*` (authenticated management routes) | `requireAddon("signature")` (added in Phase 8) | `requireAuth`, `resolveTenantContext` (public token routes remain unauthenticated token-bound) |
| `/api/workflows/dags*`, `/api/workflows/ipaas*` | `requireAddon("workflows")` (added in Phase 8) | `requireAuth`, `resolveTenantContext` (`/rules` & `/logs` preserved for core approvals) |
| `/api/biometric/*` | `requireEntitlement("biometric-sync")` | `requireAuth`, `resolveTenantContext` |
| `/api/smart-dashboard/*` | `requireEntitlement("smart-dashboard")` | `requireAuth`, `resolveTenantContext` |
| `/api/smart-reports/*` | `requireEntitlement("smart-reports")` | `requireAuth`, `resolveTenantContext` |
| `/api/ai-business-advisor/*` | `requireEntitlement("ai-business-advisor")` | `requireAuth`, `resolveTenantContext` |

## 3. Frontend Direct URL Guarding (`ROUTE_ENTITLEMENT_MAP` + `CommonAppRouteGuard`)
- Every route in `ROUTE_ENTITLEMENT_MAP` (`navigation-resolver.ts`) is guarded uniformly by `WorkspaceShell.tsx` via `resolveRouteAddonRequirement(path)`.
- Common Apps routes (`/chat`, `/hr/chat`, `/me/chat`, `/tenant/chat`, `/calendar`, `/hr/calendar`, `/me/calendar`, `/tenant/calendar`, `/todo`, `/hr/todo`, `/me/todo`, `/tenant/todo`, `/email`, `/settings/email-accounts`) pass through `CommonAppRouteGuard`.
- Explicit user `DENY` permissions block navigation links AND `evaluateRouteAccess` / `hasPermission` checks immediately upon cache invalidation.
