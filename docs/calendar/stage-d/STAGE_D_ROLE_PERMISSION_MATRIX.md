# MASTERHRMS Calendar Stage D — Role & Permission Matrix

**Date:** 2026-12-16  
**Enforcement Boundaries:** Server (`server/src/lib/calendar-auth.ts`, `calendar.routes.ts`, `hr-meetings.routes.ts`, `me-meetings.routes.ts`, `meeting.service.ts`) + Web UX Guards (`CMS/src/lib/calendar-helpers.ts`, `unified-calendar-app.tsx`, `me/meetings/page.tsx`)

---

## 1. Role & Custom Permission Behavior Matrix

| Role / Condition | Core Calendar (`/api/calendar/*`) | Composite HR Feed (`/api/v1/hr/calendar/events`) | Conflict Override (`ignoreConflicts`) | Booking Admin & Conferencing Hub | ESS Meetings (`/me/meetings`) | Verified Evidence |
|---|---|---|---|---|---|---|
| **Super Admin** | Platform/tenant-scoped within active tenant context only; private events never bypassed across tenants | Only when inside tenant portal with explicit HR access | Backend admin guard | Admin within active tenant only | Own employee profile if attached | `server/tests/calendar-p0.test.ts`, `calendar-pre-d-security.test.ts` |
| **Tenant Owner / Tenant Admin** | Full non-private tenant view, own private events, category admin | Allowed (`hasElevatedCalendarAccess: true`) | Allowed | Full CRUD + Vault config | Own meetings/action items if employee profile exists | `calendar-stage-d-unit.test.ts`, `hr/meetings` |
| **HR Admin / HR / HR Manager** | Own + shared + public org/team events (`private` restricted to owner/sharees) | Allowed unless explicit `DENY` | Allowed (`HR`, `HR Admin`, `HR Manager`) | Booking Types & Appointments + Instant Room; Vault config restricted by `CONFERENCING_CONFIG_GUARD` (`allowHrAdmin: false` unless permission granted) | Own employee meetings/RSVP/action items | `Playwright Scenario B & D`, `calendar-pre-d-auth.test.ts` |
| **Manager** | Own + shared + public/team events | Only if granted `hrm.events.view` / `hr.*` | Allowed (`manager` role or `hrm.events.manage`) | Blocked unless granted `CALENDAR_ADMIN_PERMISSIONS` | Own meetings & team collaborations | `server/src/routes/calendar.routes.ts:1932-1935` |
| **Employee** | Own + explicitly shared events (forced `team` on `organization` attempts on `/v1/me/calendar/events`) | Blocked (`uses /api/v1/me/calendar/events` instead; minimized milestone PII) | Denied (`403 CONFLICT_OVERRIDE_FORBIDDEN`; override UI hidden) | Blocked (`403` on booking admin / vault config) | Full access to `/api/v1/me/meetings*`, RSVP on invited meetings, update own action items | `Playwright Scenario C`, `calendar-api-contract.test.ts` |
| **Custom Role + Granted `hrm.events.view`** | Allowed per granted permissions | Allowed | Allowed **only** if `hrm.events.manage*` / `hrm.calendar.manage` also granted | Per specific permission grants | Own employee profile | `calendar-stage-d-unit.test.ts` |
| **Explicit `DENY` Override (`hrm.events.view` or `hrm.meetings.view`)** | Blocked (`403 RBAC_EXPLICIT_DENY`); Web displays `Calendar Access Restricted` and skips HR fetch | Blocked even if system role is `hr_admin` or `tenant_admin` | Blocked if `hrm.events.manage` denied (`canOverrideSchedulingConflicts: false`) | Blocked on `hrMeetingsRouter` explicit `DENY` check | Meetings view remains isolated per explicit overrides | `Playwright Scenario C (09-calendar-explicit-deny.png)`, `calendar-stage-d-backend-fixes.test.ts` |

---

## 2. Subscription / Add-on Boundary Confirmation

- Built-in Calendar, Meeting Rooms, Booking Pages, Public Booking (`/book/[tenantId]/[slug]`), Recurrence, Reminders, and ICS/CSV Exports remain accessible under standard workspace rules (`SAFE_PREFIXES` for `/api/calendar/public`) with **zero external calendar add-on requirements**.
- Paid add-ons apply solely to external synchronization providers (`google-calendar`, `outlook-calendar`, `ios-calendar`).
