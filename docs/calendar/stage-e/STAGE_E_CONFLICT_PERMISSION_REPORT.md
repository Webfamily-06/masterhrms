# MASTERHRMS Calendar Stage E — Conflict Detection & Permission Report

**Date:** 2026-12-17  
**Files:** `mobile-app/app/sheets/calendar-event-form.tsx`, `mobile-app/utils/calendar.ts`, `mobile-app/services/hrms-api.ts`

---

## 1. Proactive Availability & 409 Conflict Handling

- Added **`Check Attendee & Room Availability`** action in `calendar-event-form.tsx` calling `hrmsApi.checkCalendarConflicts` (`POST /api/calendar/check-conflicts` with `startDate`, `endDate`, `attendeeIds`, `roomId`, `excludeEventId`).
- Conflict responses (from either proactive check or HTTP `409 SCHEDULING_CONFLICT` on submit) are normalized through `normalizeCalendarConflicts(...)` to show both `attendeeConflicts` and `roomConflicts` clearly without discarding form inputs.

## 2. Conflict Override Privilege Fix

- **Pre-Stage E Defect Fixed:** Previously, `calendar-event-form.tsx:296` computed `canOverrideConflicts = Boolean(!isEditMode || ...)`, inadvertently showing **`"Schedule Anyway"`** to standard `employee` users when creating events — causing guaranteed `403 CONFLICT_OVERRIDE_FORBIDDEN` failures against `server/src/routes/calendar.routes.ts:1932-1944`.
- **Stage E Fix:** `canOverrideConflicts` now delegates strictly to `canOverrideSchedulingConflicts(user)` in `mobile-app/utils/calendar.ts`, matching the backend authority (`admin`, `tenant_admin`, `tenant_owner`, `owner`, `hr`, `hr_admin`, `hr_manager`, `manager`, or `hrm.events.manage*` / `hrm.calendar.manage` without explicit DENY). Standard employees see guidance to pick an open slot instead.
- Backend enforcement remains authoritative (`403 CONFLICT_OVERRIDE_FORBIDDEN`, `403 RBAC_EXPLICIT_DENY`).
