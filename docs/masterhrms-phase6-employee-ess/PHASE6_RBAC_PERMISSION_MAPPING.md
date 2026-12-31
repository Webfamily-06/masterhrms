# Phase 6 — RBAC & Ownership Permission Mapping

- **Self-Service Boundary:** Every `/api/v1/me/*` endpoint scopes reads/mutations to the authenticated caller's `req.employee.id` / `req.user.userId` inside `req.user.tenantId`.
- **Anti-Impersonation Verified:** `POST /api/shifts/swaps` derives `requesterEmployeeId` from authenticated caller for non-admins; `POST /api/expenses/claims` blocks submitting on behalf of another employee (`403 EXPENSE_IDOR_FORBIDDEN`).
- **Privileged Override Scoped:** `GET /payslips/:id` only exposes unpublished payslips when `isPrivilegedEssPayrollRole(req)` holds AND `payslip.tenantId === tenantId && payslip.employeeId === employeeId`.
- **Change-Request Enforcement:** `PUT /api/v1/me/profile` preserves the `409 PROFILE_CHANGE_REQUEST_REQUIRED` gate for legal name and residential address updates.
- **No RBAC weakening:** Zero permission checks removed or bypassed in Phase 6.
