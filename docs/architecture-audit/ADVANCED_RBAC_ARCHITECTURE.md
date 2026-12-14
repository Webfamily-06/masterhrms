# ADVANCED RBAC & INDIVIDUAL USER OVERRIDES ARCHITECTURE

## 1. Data Model Extensions ([schema.prisma](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/prisma/schema.prisma))
Additive, backward-compatible extensions applied via [migration.sql](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/prisma/migrations/20261214000000_addon_master_control_and_rbac_overrides/migration.sql):
- **`WorkspaceRole`**: added `permissionScopes` (`Json?` mapping permission code → `own | assigned | team | department | branch | tenant`) and `templateKey` (`VarChar(100)`).
- **`User`**: added `permissionVersion` (`Int @default(1)`) incremented whenever roles, role assignments, or individual user overrides change.
- **`UserPermissionOverride`**: new table storing per-tenant, per-user explicit `ALLOW` or `DENY` exceptions (`effect`, `scope`, `reason`, `grantedBy`, `expiresAt`) with `@@unique([tenantId, userId, permissionId])`.

## 2. Effective Permission Resolution & Deny Precedence
Implemented centrally in [permission-matcher.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/lib/permission-matcher.ts) (`resolveEffectivePermissions` & `isEffectivePermissionGranted`) and enforced in:
- `requireAuth` & `requirePermission` in [auth.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/middleware/auth.ts)
- `/api/auth/me` in [auth.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/auth.routes.ts)
- `hasPermission` in [permissions.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/lib/permissions.ts) & `evaluateRouteAccess` in [route-guards.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/lib/route-guards.ts)

**Formula**:
`Effective Permissions = (Role Permissions ∪ Active ALLOW Overrides) \ Active DENY Overrides`

Explicit `DENY` overrides both role inheritance and explicit `ALLOW` grants (including blocking even Workspace Admins when explicitly denied, except Super Admin impersonation).

## 3. Role & User Override Management APIs ([workspace.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/workspace.routes.ts))
- `GET /api/workspace/roles/templates` — Built-in role templates (`project_manager`, `sales_manager`, `hr_admin`, `finance_manager`, `support_manager`, `employee_standard`)
- `GET /api/workspace/rbac/users` — Tenant member directory with active role & override count
- `POST /api/workspace/roles/:id/users` & `DELETE /api/workspace/roles/:id/users/:userId` — Safe tenant-verified user assignment/removal (prevents orphan lockout of last Workspace Admin)
- `GET /api/workspace/users/:userId/permission-overrides` — Inspect inherited, override, and effective permissions + scopes
- `PUT /api/workspace/users/:userId/permission-overrides` — Mutate `ALLOW` / `DENY` / `INHERIT` overrides with anti-privilege-escalation checks, `permissionVersion` bump, `invalidateAuthCache`, and `AuditService` audit logs

## 4. Upgraded `/tenant/roles` Console
- [manage-roles-console.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/roles/manage-roles-console.tsx) & [user-permission-overrides-panel.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/roles/user-permission-overrides-panel.tsx): role CRUD, cloning, status toggle, role templates, per-resource record scope selector (`own | assigned | team | department | branch | tenant`), inline user assignment/removal, and dedicated User Permission Overrides tab.
