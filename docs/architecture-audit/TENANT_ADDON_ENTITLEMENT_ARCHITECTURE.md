# TENANT ADD-ON ENTITLEMENT ARCHITECTURE

## 1. Central Entitlement Resolution Precedence
Both backend ([entitlements.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/middleware/entitlements.ts)) and frontend ([navigation-resolver.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/lib/navigation-resolver.ts)) enforce a unified, fail-closed evaluation pipeline:

1. **Platform Availability (`Addon.status !== "active"`)** → **DENY** (`status: "platform_disabled"`)
2. **Organization Super Admin Override (`TenantAddon.superAdminOverride === "force_disabled"`)** → **DENY** (`status: "super_admin_disabled"`)
3. **Parent Core Module Dependency (`getAddonParentCoreModule`)** → If parent Core Module (`hrms`, `crm`, `projects`, `commerce`, `finance`, `support`) is disabled → **DENY** (`status: "disabled"`)
4. **Tenant Entitlement State (`TenantAddon` / Plan Inclusion / Active Trial)** → If expired, disabled, cancelled, or not installed → **DENY**
5. **User Role Permissions & Explicit User Overrides** → Missing permission OR explicit `DENY` override → **DENY**
6. **All Conditions Satisfied** → **ALLOW**

## 2. No Hardcoded Frontend Add-on Checks
- Replaced the 12 manual route boolean checks (`isWooRoute`, `isShopifyRoute`, `isSmartReportsRoute`, etc.) in [WorkspaceShell.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/layout/WorkspaceShell.tsx) with central `resolveRouteAddonRequirement(path)` backed by `ROUTE_ENTITLEMENT_MAP` in [navigation-resolver.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/lib/navigation-resolver.ts).
- Fixed `isWorkspaceAdmin` / `isTenantAdmin` in `navigation-resolver.ts` and `route-guards.ts` so `hr_admin` / `hr` no longer bypass tenant add-on or RBAC checks.

## 3. Contextual Add-on Placement & Priority
Add-ons are embedded directly inside their parent Business Modules in [tenant-sidebar.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/nav/tenant-sidebar.ts) with declarative `addonSlug`, `coreKey`, `permission`, and numeric `priority`:
- `Smart Attendance` / `Appraisals` / `Compensation Planning` / `Succession & Skills` / `Engagement Suite` / `EWA` / `Benefits` / `POSH` / `CLRA` → **HR & People**
- `Planning Studio` / `OKRs` → **Work Management**
- `WooCommerce` / `Shopify` → **Sales & CRM** & **Procurement & Inventory**
- `Smart Reports` / `Smart Dashboard` → **Reports & Analytics**
- `AI Document` / `AI Assistant` / `AI Business Advisor` / `AI OCR` / `Workflow DAG Studio` → **AI & Automation**
- `Webhook Endpoints` / `Public API` / `Google Workspace` → **Apps & Integrations**

`DreamsSidebar` filters items by core unlock + entitlement + RBAC and sorts dynamically by `priority` (Core operations 10–30, Operational 35–49, Add-ons 50–69, Reports 70–79, Settings 80–99).
