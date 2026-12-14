# ADD-ON MASTER CONTROL ARCHITECTURE (SUPER ADMIN)

## 1. Two-Tier Control Model
MasterHRMS strictly separates **Platform-level availability** from **Organization-level availability** so Platform Super Admins can disable or restore add-ons at either scope without destroying billing or tenant history.

### Scope A — Platform-Level Availability
- **Backing Field**: `Addon.status` (`"active"` vs `"disabled"` / `"archived"` / `"draft"`) in [schema.prisma](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/prisma/schema.prisma).
- **Control Endpoint**: `PUT /api/super/addons/:id` in [super.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/super.routes.ts).
- **Super Admin UI**: `/super/marketplace` ([page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/super/marketplace/page.tsx)).
- **Effect**: When `Addon.status !== "active"`, ALL tenant workspaces immediately lose access across `/api/addons/entitlements`, `/api/addons/catalog`, `/api/auth/me`, backend `checkTenantEntitlement`, and frontend navigation/guards. Existing `TenantAddon` and `BillingInvoice` records remain untouched.

### Scope B — Organization-Level Availability (Non-Destructive Override)
- **Backing Fields on `TenantAddon`**:
  - `superAdminOverride` (`"inherit" | "force_disabled" | "force_enabled"`, default `"inherit"`)
  - `superAdminOverrideReason`
  - `superAdminUpdatedBy`
  - `superAdminUpdatedAt`
- **Control Endpoint**: `PUT /api/super/tenants/:id/addons/:addonSlug/override` in [super.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/super.routes.ts).
- **Super Admin UI**: `/super/tenants` Governance Drawer -> Add-ons Tab ([page.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/super/tenants/page.tsx)).
- **Effect**:
  - Works on **all** add-on sources including `PURCHASED`, `PLAN_INCLUDED`, and `MANUAL_ASSIGNMENT`.
  - Setting `force_disabled` preserves `TenantAddon.status`, `plan`, `features`, subscription records, invoices, configuration, and audit trail, while denying frontend visibility, direct URLs, and backend APIs for that organization only.
  - Other organizations (e.g. Org B) remain completely unaffected.
  - Restoring `inherit` immediately restores access when the underlying subscription/plan and user permissions are still valid.
  - Tenant admins cannot bypass `force_disabled` or `platform_disabled` via `POST /api/addons/:addonSlug/enable` or `/install` (returns HTTP `403`).

## 2. Cache Invalidation & Audit
Every platform toggle or org override mutation immediately calls `invalidateAuthCache()`, `invalidateCmsAddonsCache()`, emits a tenant WebSocket `addon:entitlement_updated` event, and records an immutable `AuditLog` entry (`SUPER_ADMIN_PLATFORM_ADDON_STATUS_CHANGED`, `SUPER_ADMIN_ORG_ADDON_DISABLED`, `SUPER_ADMIN_ORG_ADDON_RESTORED`).
