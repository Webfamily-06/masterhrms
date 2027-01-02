# Phase 9 — Mobile Navigation Validation

- Expo Router file-based navigation with role-gated `(tabs)/`, `hr/`, `ess/`, `chat/`, `apps/`, `sheets/`, and `auth/` groups.
- Super Admin users remain blocked on mobile (`SUPER_ADMIN_MOBILE_ACCESS_DENIED`).
- Deep links resolve through `resolveAuthorizedMobileDeepLink` / `resolveCalendarDeepLink`.
