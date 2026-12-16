# MasterHRMS Calendar — Pre-Stage D Sharing, Canonical Recipient & RBAC Report (`CAL-DEF-009`, `CAL-DEF-010`)

**Date:** 2026-12-16  
**Status:** FIXED LOCALLY & VERIFIED

---

## 1. Canonical Share Recipient Resolution (`CAL-DEF-009`)

### Root Cause Confirmed
- Share endpoints accepted arbitrary `Employee.id` strings or `"all"` in `recipientId`, storing non-canonical IDs in `CalendarEventShare.recipientId` (which is keyed to `User.id`), causing ACL lockouts, broken RSVP matching, and `"Former Member"` fallbacks.

### Implemented Remediation
- Implemented batched `resolveCanonicalShareRecipients` helper in `server/src/lib/calendar-feed-helpers.ts`:
  - Rejects `"all"` strings cleanly.
  - Resolves valid tenant `User.id` records directly and maps tenant-linked `Employee.id` values canonically to their active `User.id` (rejecting cross-tenant or unlinked `Employee` records that have no `User` login).
  - Double-checks `user.profile?.tenantId === tenantId` to guarantee tenant isolation.
- Enforced `resolveCanonicalShareRecipients` across `POST /api/calendar/events`, `PUT /api/calendar/events/:id`, `POST /api/calendar/events/:id/share`, `POST /api/v1/hr/calendar/events`, and `POST /api/v1/me/calendar/events`.

---

## 2. Collaboration Route Parity & Self-Service Feed Isolation (`CAL-DEF-010`)

### Implemented Changes
- **`hr-collaboration.routes.ts` & `me-collaboration.routes.ts`:**
  - Passed canonicalized `recipientIds` into `CalendarService.createEvent`, which now persists relational `CalendarEventShare` rows rather than dropping share recipients.
- **`CalendarService.getEvents` (`server/src/services/calendar.service.ts`):**
  - Enforced `allowElevatedFeedScope = Boolean(isHR)` so self-service calls (`/v1/me/calendar/events` with `isHR: false`) never grant tenant-wide HR visibility even when invoked by a user holding HR/Admin roles.
  - Unified `compositeActor` permission evaluation with `matchesPermissionCode`.
- **`server/src/lib/calendar-auth.ts`:**
  - Updated explicit `DENY` scanning in `canUserMutateCalendarEvent` and `requireCalendarAdmin` to inspect every element in permission arrays instead of only index `[0]`.
  - Aligned `HR_ADMIN_ROLES` (`hr_admin`, `hr_manager`, `hr`) consistently.

---

## 3. Verification

- `server/src/tests/calendar-pre-d-sharing.test.ts` (2 test cases) and `server/src/tests/calendar-pre-d-auth.test.ts` (3 test cases) confirm canonical `Employee.id -> User.id` mapping, rejection of `"all"` and cross-tenant targets, `isHR: false` isolation on `/me/calendar/events`, and full-array explicit `DENY` enforcement.
