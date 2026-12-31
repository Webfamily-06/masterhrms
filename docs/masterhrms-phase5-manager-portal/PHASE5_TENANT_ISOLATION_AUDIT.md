# Phase 5 — Tenant Isolation Audit

All new and updated Phase 5 endpoints enforce strict `tenantId` scoping and fail-closed `403` guards:

1. Every query in `employee-self-service.routes.ts` (`/team`, `/team/dashboard`, `/team/approvals`, `/team/attendance`, `/team/leave-balances`, `/team/shifts`, `/team/reports/summary`, `/team/:employeeId`) filters by both `tenantId` and `managerId === req.employee.id`.
2. `AuditLog` append-only guard (`server/src/lib/audit-immutability-guard.ts`) is wired into `server/src/facade/prisma-proxy.facade.ts` so `AuditLog` mutations fail closed with `403 AUDIT_LOG_IMMUTABLE` inside tenant context (and `TenantContextRequiredError` outside tenant context).
3. Cross-tenant and cross-team IDOR vectors tested in `server/src/tests/phase5-manager-portal-security-api.test.ts` (manager-change-request, `/team/:employeeId`, shift roster assign, expense approval, OKR creation, manager self-review, team workload employee detail).
4. `mobile-app/utils/notification-deep-link.ts` preserves strict `tenantContext === user.tenantId` check and Super Admin mobile block.
