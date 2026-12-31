# Phase 6 — Backend API Mapping (ESS)

| Mount Prefix | Router File | Middleware | Phase 6 Hardening |
|---|---|---|---|
| `/api/v1/me`, `/api/me` | `employee-self-service.routes.ts` | `requireAuth`, `resolveTenantContext`, `requireEmployee` | Deduped 6 `/team/*` handlers (78 unique routes); moved `/team/:employeeId` after `/team/manager-changes`; hardened `PUT /profile`, `GET /profile`, `/regularizations`, `GET /payslips/:id`, `/tax-declaration`, `/resignation`, `GET /tickets`, `loadDigitalIdEmployeeData` |
| `/api/v1/me/payroll` | `me-payroll.routes.ts` | `requireAuth`, `resolveTenantContext` | `readEmployeePii()` decryption + tail masking on statutory forms JSON and PDF download |
| `/api/v1/me/performance` | `me-performance.routes.ts` | `requireAuth`, `resolveTenantContext` (router-level added) | `PUT /reviews/:id/acknowledge` scoped by `cycle.tenantId`, returns `404` (not `500`), idempotent |
| `/api/v1/me/assets` | `me-assets.routes.ts` | `requireAuth`, `resolveTenantContext` (router-level added) | Defense-in-depth middleware |
| `/api/v1/me/collaboration` | `me-collaboration.routes.ts` | `requireAuth`, `resolveTenantContext` (router-level added) | Fail-closed `tenantId`/`userId` guard on `GET /notifications` |
| `/api/v1/me/documents` | `me-documents.routes.ts` | `requireAuth`, `resolveTenantContext` (router-level added) | Defense-in-depth middleware |
| `/api/v1/me/meetings` | `me-meetings.routes.ts` | `requireAuth`, `resolveTenantContext` (router-level added) | Defense-in-depth middleware |
| `/api/v1/me/recruitment` | `me-recruitment.routes.ts` | `requireAuth`, `resolveTenantContext` (router-level added) | Defense-in-depth middleware |
| `/api/v1/me/training` | `me-training.routes.ts` | `requireAuth`, `resolveTenantContext` (router-level added) | Defense-in-depth middleware |
| `/api/expenses` | `expenses.routes.ts` | `requireAuth`, `resolveTenantContext` | Fail-closed `403 TENANT_CONTEXT_REQUIRED` on `DELETE /claims/:id` |
| `/api/shifts` | `shifts.routes.ts` | `requireAuth`, `resolveTenantContext` | Verified anti-impersonation and same-tenant active peer check on `POST /swaps` |
