# DATABASE & API IMPACT REPORT

## 1. Prisma Schema Changes ([schema.prisma](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/prisma/schema.prisma))
All changes are strictly additive, non-destructive, and preserve existing subscriptions, purchases, billing invoices, configuration, and audit trails.

### Modified Models
1. **`User` (`users`)**:
   - `permissionVersion Int @default(1) @map("permission_version")` — Incremented on role permission edits, role reassignments, or user override mutations to detect stale permission state cleanly.
2. **`TenantAddon` (`tenant_addons`)**:
   - `superAdminOverride String @default("inherit") @map("super_admin_override") @db.VarChar(30)`
   - `superAdminOverrideReason String? @map("super_admin_override_reason") @db.VarChar(500)`
   - `superAdminUpdatedBy String? @map("super_admin_updated_by") @db.VarChar(36)`
   - `superAdminUpdatedAt DateTime? @map("super_admin_updated_at")`
3. **`WorkspaceRole` (`workspace_roles`)**:
   - `permissionScopes Json? @map("permission_scopes")`
   - `templateKey String? @map("template_key") @db.VarChar(100)`
4. **`Permission` (`permissions`) & `Tenant` (`tenants`)**:
   - Added inverse relation `permissionOverrides UserPermissionOverride[]` / `userOverrides UserPermissionOverride[]`.

### New Model
- **`UserPermissionOverride` (`user_permission_overrides`)**:
  - Columns: `id`, `tenantId`, `userId`, `permissionId`, `effect` (`"ALLOW" | "DENY"`), `scope` (`"own" | "assigned" | "team" | "department" | "branch" | "tenant"`), `reason`, `grantedBy`, `expiresAt`, `createdAt`, `updatedAt`.
  - Unique constraint: `@@unique([tenantId, userId, permissionId])`.
  - Index: `@@index([tenantId, userId])`.

### Migration Strategy & Rollback Safety
- Applied via idempotent DDL script [migration.sql](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/prisma/migrations/20261214000000_addon_master_control_and_rbac_overrides/migration.sql) executed directly with `prisma db execute` (preserving existing baseline DB tables with zero data loss).
- Every column carries safe defaults (`1`, `'inherit'`, `'tenant'`, nullable metadata), so rolling back application code leaves existing queries unaffected.

## 2. Updated & Added Backend API Endpoints
- `PUT /api/super/tenants/:id/addons/:addonSlug/override` — Non-destructive organization add-on disable/enable/restore (`inherit | force_disabled | force_enabled`) with audit logging & cache eviction.
- `GET /api/super/tenants/:id/addons` — Exposes `platformStatus`, `superAdminOverride`, `superAdminOverrideReason`, `canOverride`.
- `PUT /api/super/addons/:id` — Evicts global auth & catalog caches and writes audit logs on platform status change.
- `GET /api/addons/entitlements` & `POST /api/addons/:addonSlug/(install|enable)` — Enforces platform & org Super Admin disable flags across all plans and aliases (`403 PLATFORM_ADDON_DISABLED` / `SUPER_ADMIN_DISABLED`).
- `GET /api/auth/me` — Evaluates `Addon.status`, `TenantAddon.superAdminOverride`, `UserPermissionOverride` (`ALLOW`/`DENY`), `permissionScopes`, and `permissionVersion`.
- `GET /api/workspace/roles/templates`, `GET /api/workspace/rbac/users`, `POST /api/workspace/roles/:id/users`, `DELETE /api/workspace/roles/:id/users/:userId`, `GET|PUT /api/workspace/users/:userId/permission-overrides` — Complete RBAC lifecycle & individual exception center.
- `server/src/routes/esignature.routes.ts` & `server/src/routes/workflows.routes.ts` — Added `requireAddon("signature")` and `requireAddon("workflows")` middleware guards on add-on routes.
