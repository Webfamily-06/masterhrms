# MasterHRMS Phase 8 — Authentication & Authorization Audit

- Verified 188 route files for auth middleware coverage.
- Both Web (`CMS/src/lib/api.ts`) and Mobile (`mobile-app/services/api.ts`) support single-flight token refresh and live `X-Permission-Version` invalidation across JSON and binary/upload endpoints.
- Preserved `SUPER_ADMIN_MOBILE_ACCESS_DENIED` blocking on mobile.
