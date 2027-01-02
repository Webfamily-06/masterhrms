# MasterHRMS Phase 8 — Cross-Platform API Compatibility Matrix

| Workflow | Backend Canonical | Backward-Compatible Alias | CMS Consumer | Mobile Consumer | Status |
|---|---|---|---|---|---|
| Payroll 2FA Step-Up OTP | `POST /api/auth/request-otp` | N/A | `step3-approve-release.tsx` | N/A (Web Payroll) | **ALIGNED** |
| WFH Review (Manager/HR) | `PUT /api/wfh/:id/review` | `POST /api/v1/hr/attendance/wfh-requests/:id/action` | `/me/approvals/page.tsx` | `hrms-api.ts#actionTeamWfh` | **ALIGNED** |
| Overtime Review (Manager/HR) | `PUT /api/overtime/:id/review` | `POST /api/v1/hr/attendance/overtime-requests/:id/action` | `/me/approvals/page.tsx` | `hrms-api.ts#actionTeamOvertime` | **ALIGNED** |
| Branch Directory Lookup | `GET /api/hr/organization/branches` | N/A | `policies/page.tsx`, `records/page.tsx` | `hrms-api.ts` | **ALIGNED** |
| Global Error Envelope | `api-contract.ts` | Preserves `error`, `path`, `requestId` | `CMS/src/lib/api.ts` | `mobile-app/services/api.ts` | **ALIGNED** |
| QZ-Tray Print Signer | `GET /api/qz/certificate`, `POST /api/qz/sign` | N/A | POS Printing | Web-only | **ALIGNED** |
