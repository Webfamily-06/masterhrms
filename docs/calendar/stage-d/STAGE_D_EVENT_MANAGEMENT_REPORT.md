# MASTERHRMS Calendar Stage D — Event Creation & Lifecycle Management Report

**Date:** 2026-12-16  
**Primary Files:**
- `CMS/src/components/calendar/calendar-event-modal.tsx` (`898` LOC)
- `CMS/src/components/calendar/calendar-detail-modal.tsx` (`1,202` LOC)
- `CMS/src/lib/calendar-helpers.ts` (`validateCalendarEventDraft`, `normalizeConflictPayload`)

---

## 1. Event Form Fields & Client/Server Validation

`CalendarEventFormFields` and `CalendarCreateEventModal` expose only contract-backed fields supported by `POST`/`PUT /api/calendar/events`:

- **Core Fields:** Title (`#cal-title-create` / `#cal-title-edit`), Description, Category (dynamically synced from `GET /api/calendar/categories`), Visibility (`private`, `team`, `organization`), Status (`confirmed`, `tentative`, `cancelled`).
- **Date, Overnight & Timezone Handling:** Separate `Start Date` and `End Date` date inputs (`endDate >= date`), `All-Day Event` switch, `Start Time` / `End Time` inputs (allowing overnight spans when `endDate > startDate`, e.g. `22:00` day 1 to `01:00` day 2), and searchable IANA `<Select>` via `getSelectableTimeZones`.
- **Location, Room & Conferencing:** Optional physical location text input, `Meeting Room` `<Select>` from `GET /api/calendar/rooms`, and conferencing provider provisioning via `GET /api/calendar/conferencing/providers` + `POST /api/calendar/conferencing/rooms`.
- **Pre-Submit Validation (`validateCalendarEventDraft`):** Rejects blank titles, invalid date formats, `date < minDateYmd`, `endDate < date`, `end <= start` on non-all-day events, invalid IANA timezone identifiers, invalid `until`/`count` recurrence parameters, and invalid/past/post-start `customScheduledAt` reminders with inline field-level error messages before dispatching any request.

---

## 2. Proactive Conflict Detection & Permission-Gated Override

- **Proactive Availability Check:** Both Create and Edit forms provide a **"Check Conflicts"** action (`POST /api/calendar/check-conflicts` with `startDate`, `endDate`, `attendeeIds`, `roomId`, `excludeEventId`).
- **409 Scheduling Conflict Handling:** If saving returns `409 SCHEDULING_CONFLICT` (`normalizeConflictPayload`), `CalendarConflictModal` lists exact conflicting attendee schedules and room bookings.
- **Permission Gate:** Override submission (`ignoreConflicts: true`) is gated by `canOverrideSchedulingConflicts(user, profileData)` on the client and enforced authoritatively by `CONFLICT_OVERRIDE_FORBIDDEN` (`403`) on `server/src/routes/calendar.routes.ts`.

---

## 3. Event Lifecycle Operations

- **Create & Hydrate:** `POST /api/calendar/events` invalidates `["calendar-events"]` and `["hr-calendar-composite-events"]`. Clicking any native event opens `CalendarDetailModal` and fetches `GET /api/calendar/events/:id` (with `shares` and `reminders`) for complete hydration.
- **Edit:** Supports editing all native event fields plus inline attendee/share updates in Edit mode via `OrganizationMemberSelector`.
- **Cancel & Delete:** `POST /api/calendar/events/:id/cancel` (with optional note/reason) and `DELETE /api/calendar/events/:id` use shadcn `ConfirmationDialog` (`window.confirm` removed) and route navigation via Next `useRouter().push(...)` (`window.location.href` removed).
- **Composite Event Safeguards:** Read-only composite events (`holidays`, `leave`, `birthday`, `anniversary`, `todo`, `projects`, `crm`, `helpdesk`) disable Edit, Delete, Cancel, Share, and native Audit Trail controls (`isCompositeReadOnlyEvent`), presenting deep navigation links to their originating module.
- **Visibility Labeling Fix:** Corrected detail badge logic so `"team"` displays Team visibility, `"organization"` displays Organization visibility, and only `"private"` displays Private Event.
