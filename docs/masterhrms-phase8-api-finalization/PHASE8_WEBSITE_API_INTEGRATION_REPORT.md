# MasterHRMS Phase 8 — Website API Integration Report

- **`P8-API-002`:** Migrated `CMS/src/app/(workspace)/me/approvals/page.tsx` from unmounted `POST /api/v1/hr/attendance/wfh-requests|overtime-requests/:id/action` to canonical `PUT /api/wfh/:id/review` and `PUT /api/overtime/:id/review`.
- **`P8-API-003`:** Migrated `CMS/src/app/(workspace)/hr/attendance/policies/page.tsx` and `records/page.tsx` from unmounted `/api/branches` to canonical `/api/hr/organization/branches?limit=100`.
- **`P8-API-006`:** Upgraded `apiRequestBlob` in `CMS/src/lib/api.ts` with `X-Permission-Version` live refresh detection and HTTP `429 Retry-After` parsing.
