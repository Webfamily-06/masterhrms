# MasterHRMS Phase 8 — Mobile API Consistency Report

- **`P8-API-002`:** Migrated `actionTeamWfh` and `actionTeamOvertime` in `mobile-app/services/hrms-api.ts` to canonical `PUT /api/wfh/:id/review` and `PUT /api/overtime/:id/review`, matching Website CMS identically.
- **`P8-API-006`:** Upgraded `mobile-app/services/api.ts`: added `retryAfterSeconds?: number` to `ApiError`, parsed `Retry-After` on 429 in both `apiRequest` and `apiUpload`, forwarded `X-Permission-Version` from native `XMLHttpRequest` uploads, and added `idempotencyKey?: string` to `ApiUploadOptions`.
- **Intentional Web-Only Admin Features:** Workflow DAG Builder, Certificate Studio designer, and deep BI custom report designer remain desktop web-first.
