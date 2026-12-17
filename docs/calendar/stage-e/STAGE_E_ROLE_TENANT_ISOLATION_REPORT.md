# MASTERHRMS Calendar Stage E — Role & Tenant Isolation Validation Report

**Date:** 2026-12-17  
**Authorities:** `mobile-app/utils/calendar.ts`, `mobile-app/services/hrms-api.ts`, `mobile-app/utils/navigation-registry.ts`, `mobile-app/app/_layout.tsx`

---

## 1. Role Behavior Matrix Verified

| Role | Elevated HR Composite Feed | Conflict Override (`ignoreConflicts`) | Notes & Enforcement |
|---|---|---|---|
| **Super Admin** | Platform rules per `useAppStore` / `_layout.tsx` | Role-gated (`CONFLICT_OVERRIDE_ROLES`) | Tenant headers & backend tenant isolation apply on every calendar route |
| **Tenant Owner / Admin** | Yes (`/api/v1/hr/calendar/events`) | Authorized | Full workspace calendar, booking types, and conferencing admin access |
| **HR Admin / HR / HR Manager** | Yes (`/api/v1/hr/calendar/events`) | Authorized | Explicit DENY on `hrm.events.view` / `hrm.events.manage` overrides role safely |
| **Manager** | If granted `hrm.events.view` / manage | Authorized (`manager` in backend & helper) | Does not receive full HR Meetings admin routes unless permitted |
| **Employee** | **No** (`/api/v1/me/calendar/events`) | **No** (Create override bug fixed!) | Views own & shared events, manages own RSVP, ESS Meetings & Action Items |
| **Custom Role** | Evaluates `hrm.events.view` / `hr.*` + DENY | Evaluates `hrm.events.manage*` + DENY | Explicit `DENY` on `hrm.events.*` or `*` revokes access immediately |

## 2. Explicit DENY & Anti-Masking

- Fixed `hrmsApi.getCompositeCalendarEvents`: on `403 RBAC_EXPLICIT_DENY` or `PERMISSION_DENIED`, the error now propagates instead of falling back to `/api/v1/me/calendar/events`.
- `CalendarAppScreen` displays a dedicated `"Calendar Access Restricted"` card when `isExplicitCalendarPermissionDenied('hrm.events.view', user)` or `isCalendarExplicitDenyError(...)` triggers.
- Deep-link replay in `app/_layout.tsx` checks `evaluateMobileRouteAccess` cleanly and clears `pendingDeepLink` on `signOut`.
