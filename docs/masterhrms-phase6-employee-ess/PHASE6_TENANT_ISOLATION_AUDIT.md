# Phase 6 — Tenant Isolation Audit

## Fixes Applied
1. `GET /profile`, `PUT /profile`, `loadDigitalIdEmployeeData` in `employee-self-service.routes.ts` — upgraded to `findFirst({ where: { id: employeeId, tenantId } })`.
2. `GET /regularizations`, `POST /regularizations` duplicate check, `POST /regularizations/:id/withdraw` — enforced `tenantId` predicate.
3. `GET /payslips/:id` — upgraded to `findFirst({ where: { id, tenantId } })` + explicit `payslip.tenantId !== tenantId` check.
4. `GET /resignation`, `POST /resignation` active check, `GET /tickets` — enforced `tenantId` predicate.
5. `PUT /me/performance/reviews/:id/acknowledge` — added `cycle: { tenantId }` and returns `404 REVIEW_NOT_FOUND`.
6. `DELETE /api/expenses/claims/:id` — fixed fail-open guard to fail closed with `403 TENANT_CONTEXT_REQUIRED` when `!tenantId`.
7. `7` `me-*.routes.ts` routers — added router-level `requireAuth, resolveTenantContext` defense-in-depth middleware; fail-closed `tenantId`/`userId` check in `me-collaboration.routes.ts` `GET /notifications`.
