# MASTERHRMS Calendar Stage D — API Contract Matrix

**Date:** 2026-12-16  
**Sources Verified:** `server/src/index.ts`, `server/src/routes/calendar.routes.ts`, `hr-collaboration.routes.ts`, `me-collaboration.routes.ts`, `hr-meetings.routes.ts`, `me-meetings.routes.ts`, `booking-conferencing.service.ts`, `subscription.ts`, `CMS/src/lib/socket.ts`, `mobile-app/services/hrms-api.ts`.

---

## 1. Core Authenticated Calendar APIs (`/api/calendar/*`)

*(Middleware: `requireActiveSubscription` (core calendar never gated on external add-ons), `requireAuth`, `resolveTenantContext`. Note: `/api/v1/calendar` is **not** mounted — clients must use `/api/calendar/*`.)*

| Method | Endpoint | Auth / Permission / Guard | Request Query / Payload | Success Response | Error Responses | Frontend Consumer & Cache Keys |
|---|---|---|---|---|---|---|
| `GET` | `/api/calendar/events` | Auth + Tenant + `!actor.isExplicitlyDenied("hrm.events.view")` | Query: `startDate`, `endDate` (max 730d), `category?`, `visibility?`, `status?`, `search?`, `organizerId?`, `attendeeId?`, `roomId?` | `200 { success: true, data: CalendarEventDTO[] }` (recurrence expanded, shares enriched, `userPermission`, `userRsvp`, `organizerName`) | `400 INVALID_DATE`, `INVALID_DATE_RANGE`, `DATE_RANGE_TOO_LARGE`; `403 RBAC_EXPLICIT_DENY` | `UnifiedCalendarApp` `["calendar-events", ...]` |
| `GET` | `/api/calendar/events/:id` | Auth + Tenant + `canUserAccessCalendarEvent` (private restricted to owner/share) | Params: `id` (UUID or `rec-{masterId}-{epochMs}`) | `200 { success: true, data: CalendarEventDTO }` (with `shares`, `reminders`, `sourceUrl`) | `400 INVALID_EVENT_ID`, `INVALID_OCCURRENCE_ID`, `INVALID_OCCURRENCE_REFERENCE`; `403 RBAC_EXPLICIT_DENY`, `CALENDAR_ACCESS_DENIED`; `404 EVENT_NOT_FOUND` | `UnifiedCalendarApp` detail/edit hydration |
| `POST` | `/api/calendar/events` | Auth + Tenant + `!isExplicitlyDenied("hrm.events.create")` (+ override guard if `ignoreConflicts`) | Body: `{ title, startDate, endDate, allDay?, category?, description?, location?, meetingLink?, roomId?, visibility?, timezone?, sharedWith?, reminders?, recurrenceRule?, recurrenceEndType?, recurrenceCount?, recurrenceUntil?, ignoreConflicts?, sourceModule?, sourceId?, sourceUrl? }` | `201 { success: true, data: { ...event, shares, reminders } }` | `400` validation (`EVENT_DATE_IN_PAST`, `INVALID_TIME_RANGE`, `INVALID_TIMEZONE`, `INVALID_ROOM`, `CROSS_TENANT_SHARING_FORBIDDEN`, `REMINDER_IN_PAST`, `REMINDER_AFTER_EVENT_START`); `403 RBAC_EXPLICIT_DENY`, `CONFLICT_OVERRIDE_FORBIDDEN`; `409 SCHEDULING_CONFLICT` (`{ conflicts }`) | `UnifiedCalendarApp`, `mail-utility-panel.tsx`, `unified-chat-app.tsx`; invalidates `["calendar-events"]`, `["hr-calendar-composite-events"]` |
| `PUT` | `/api/calendar/events/:id` | Auth + Tenant + `canUserMutateCalendarEvent("edit")` | Same fields + `recurrenceScope? ("this_occurrence" \| "this_and_following" \| "all_occurrences" \| "entire_series")`, `occurrenceDate?` | `200 { success: true, data: { ...updatedOrException, shares, reminders } }` | `400`, `403`, `404`, `409 SCHEDULING_CONFLICT` | `UnifiedCalendarApp`; invalidates `["calendar-events"]`, `["hr-calendar-composite-events"]` |
| `POST` | `/api/calendar/events/:id/cancel` | Auth + Tenant + `canUserMutateCalendarEvent("cancel")` | `{ recurrenceScope?, occurrenceDate?, reason?, note? }` | `200 { success: true, message, data, cancelReason?, cancelNote? }` | `400`, `403`, `404` | `UnifiedCalendarApp`; invalidates `["calendar-events"]`, `["hr-calendar-composite-events"]` |
| `DELETE` | `/api/calendar/events/:id` | Auth + Tenant + `canUserMutateCalendarEvent("delete")` | Query or Body: `recurrenceScope? ("this_occurrence" \| "this_and_following" \| "entire_series")`, `occurrenceDate?` | `200 { success: true, message, deletedScope }` | `400`, `403`, `404` | `UnifiedCalendarApp`; invalidates `["calendar-events"]`, `["hr-calendar-composite-events"]` |
| `POST` | `/api/calendar/events/:id/rsvp` | Auth + Tenant + Invited Attendee (non-organizer, event active) | `{ rsvpStatus: "pending" \| "accepted" \| "declined" \| "tentative" }` (supports `rec-*` materialization) | `200 { success: true, message, data: updatedShare }` | `400 INVALID_RSVP_STATUS`; `403 NOT_AN_ATTENDEE`; `404 EVENT_NOT_FOUND` | `UnifiedCalendarApp`, `mail-utility-panel.tsx`; invalidates `["calendar-events"]`, `["hr-calendar-composite-events"]` |
| `POST` | `/api/calendar/events/:id/share` | Auth + Tenant + `canUserMutateCalendarEvent("share")` | `{ recipientId, permission?: "view" \| "edit" }` | `200 { success: true, message, shares }` | `400 CROSS_TENANT_SHARING_FORBIDDEN`; `403`, `404` | `UnifiedCalendarApp`; invalidates `["calendar-events"]`, detail |
| `DELETE` | `/api/calendar/events/:id/share/:recipientId` | Auth + Tenant + `canUserMutateCalendarEvent("share")` | Params: `id`, `recipientId` | `200 { success: true, message, shares }` | `400`, `403`, `404` | `UnifiedCalendarApp`; invalidates `["calendar-events"]`, detail |
| `POST` | `/api/calendar/check-conflicts` | Auth + Tenant | `{ startDate, endDate, attendeeIds?, roomId?, excludeEventId? }` | `200 { success: true, data: { hasConflict, hasConflicts, attendeeConflicts, roomConflict } }` | `400` invalid dates | **New Stage D consumer** in Event Create/Edit form |
| `POST` | `/api/calendar/recurrence/preview` | Auth + Tenant | `{ startDate, recurrenceRule (or rule), recurrenceEndType?, recurrenceCount?, recurrenceUntil?, count?, maxOccurrences?, timezone? }` | `200 { success: true, data: { occurrences: [{ startDate, endDate }], count } }` | `400` invalid date/rule/timezone | **New Stage D consumer** in Recurrence editor |
| `GET` | `/api/calendar/categories` | Auth + Tenant | — | `200 { success: true, data: Category[] }` (10 system + custom) | `500` | `UnifiedCalendarApp` `["calendar-categories"]` |
| `POST/PUT/DELETE` | `/api/calendar/categories*` | `requireCalendarAdmin` | `{ name, color (#hex), description? }` | `200`/`201 { success: true, data }` | `400`, `403` (non-admin / system category) | `UnifiedCalendarApp`; invalidates `["calendar-categories"]` |
| `GET` | `/api/calendar/rooms` | Auth + Tenant | — | `200 { success: true, data: MeetingRoom[] }` (auto-seeds 3 defaults if none) | `500` | `UnifiedCalendarApp` `["calendar-rooms"]` |
| `GET` | `/api/calendar/eligible-recipients` | Auth + Tenant | Query: `q?` | `200 { success: true, data: Recipient[] }` (max 50, excludes caller) | `500` | `OrganizationMemberSelector` `["eligible-recipients", q]` |
| `GET` | `/api/calendar/events/:id/audit-logs` | `canUserMutateCalendarEvent("audit")` | Params: `id` | `200 { success: true, data: AuditLog[] }` | `403`, `404` | `UnifiedCalendarApp` Details modal (native events only) |
| `GET` | `/api/calendar/export/ics`, `/api/calendar/events/:id/export/ics` | `!isExplicitlyDenied("hrm.events.view")` | Query: `startDate?`, `endDate?`, `category?`, `status?` | `200 text/calendar; charset=utf-8` | `403 RBAC_EXPLICIT_DENY`, `404` | `UnifiedCalendarApp` Export ICS |
| `GET` | `/api/calendar/export/google-csv` | `!isExplicitlyDenied("hrm.events.view")` | Query: `startDate?`, `endDate?` | `200 text/csv` (formula escaped) | `403 RBAC_EXPLICIT_DENY` | `UnifiedCalendarApp` Export CSV |
| `POST` / `GET` | `/api/calendar/google-sync*` | `requireEntitlement("google-calendar")` | — | `200 { success: false, implemented: false, deferred: true, status: "not_implemented", message }` | `403 ADDON_REQUIRED` | Deferred P2/P3 stub (honest UI status only) |

---

## 2. Composite Feeds (`/api/v1/hr/calendar/*` & `/api/v1/me/calendar/*`)

| Method | Endpoint | Auth / Guard | Request | Response | Consumer & Keys |
|---|---|---|---|---|---|
| `GET` | `/api/v1/hr/calendar/events` | Auth + Tenant + `HR_CALENDAR_VIEW_PERMISSIONS` + `!DENY("hrm.events.view")` | Query: `startDate`, `endDate`, `category?` | `200 NormalizedCalendarEvent[]` (raw array) | `UnifiedCalendarApp` (`canReadHrComposite` only) `["hr-calendar-composite-events"]` |
| `GET` | `/api/v1/me/calendar/events` | Auth + Tenant + `!DENY("hrm.events.view")` | Query: `startDate`, `endDate`, `category?` | `200 NormalizedCalendarEvent[]` (raw array, `isHR: false`, minimized milestone PII) | `UnifiedCalendarApp` (`!canReadHrComposite`) `["hr-calendar-composite-events"]` |
| `POST` / `DELETE` | `/api/v1/{hr,me}/calendar/events*` | `!DENY("hrm.events.create|delete")` | `/me` forces `"team"` for non-HR `"organization"`; `DELETE` supports `rec-*` & `recurrenceScope` | `201 event` / `200 { success: true }` | Mobile/fallback compat (Web primary uses `/api/calendar/events`) |

---

## 3. Booking, Availability & Conferencing APIs (`/api/calendar/...`)

| Method | Endpoint | Auth / Rate Limit | Payload / Query | Success Response | Error / Security Notes |
|---|---|---|---|---|---|
| `GET` | `/api/calendar/public/bookings/:tenantId/:slug` | Public (`SAFE_PREFIXES`), `60/min` IP limiter, `assertActivePublicTenant` | — | `200 { success: true, data: { id, slug, title, description, hostName, timezone, durationMinutes, bufferBeforeMinutes, bufferAfterMinutes, maxBookingsPerDay, conferenceProvider, weeklyAvailability, isActive } }` | `400 INVALID_TENANT`; `404 TENANT_NOT_FOUND`, `BOOKING_TYPE_NOT_FOUND`; `429`. **Fix `assertActivePublicTenant` `Tenant.status` bug first!** |
| `GET` | `/api/calendar/public/bookings/:tenantId/:slug/slots` | Public (`60/min` IP limiter) | Query: `date=YYYY-MM-DD` | `200 { success: true, data: { bookingTypeId, slug, dateYmd, weekday, timezone, durationMinutes, bufferBeforeMinutes, bufferAfterMinutes, maxBookingsPerDay, confirmedCount, dailyLimitReached, remainingCapacity, slots: [{ startTime, endTime, startIso, endIso }] } }` | `400 INVALID_DATE`; `404`; Stage D fix ensures past dates/slots are excluded cleanly |
| `POST` | `/api/calendar/public/bookings/:tenantId/:slug/book` | Public (`15/min` IP limiter) | `{ dateYmd (or date), startTime, inviteeName, inviteeEmail, notes? }` | `201 { success: true, data: { booking, joinUrl, roomCode, passcode, cancelToken, ics } }` | `400 INVALID_INPUT` / `SLOT_OUTSIDE_AVAILABILITY`; `409 SLOT_ALREADY_BOOKED` / `DUPLICATE_BOOKING` / `HOST_CALENDAR_CONFLICT`; `422 PROVIDER_NOT_CONFIGURED` |
| `POST` | `/api/calendar/public/bookings/:tenantId/cancel/:cancelToken` | Public (`15/min` IP limiter) | `{ reason? }` | `200 { success: true, data: { booking, alreadyCancelled, slotReleased: true } }` | `404` invalid token |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/calendar/bookings/types*` | `BOOKING_ADMIN_GUARD` (`CALENDAR_ADMIN_PERMISSIONS`, `allowHrAdmin: true`) | `{ slug?, title, description?, hostName, hostEmail?, timezone?, durationMinutes, bufferBeforeMinutes, bufferAfterMinutes, maxBookingsPerDay, conferenceProvider?, weeklyAvailability?, isActive? }` | `200`/`201 { success: true, data }` | Stored in `Setting` (`booking_types`) |
| `GET` / `POST` | `/api/calendar/bookings/appointments`, `.../appointments/:id/cancel` | `BOOKING_ADMIN_GUARD` | Query: `status`, `date`, `dateYmd`, `bookingTypeId`, `slug`; Cancel: `{ reason? }` | `200 { success: true, data }` | Stored in `Setting` (`booking_appointments`); Stage D invalidates `["calendar-events"]` & `["calendar-booking-appointments"]` |
| `GET` / `PUT` | `/api/calendar/conferencing/providers*` | `CONFERENCING_CONFIG_GUARD` (`hrm.hr-settings.manage`, `hrm.meetings.manage`, `hrm.calendar.manage`; `allowHrAdmin: false`) | `PUT`: `{ enabled?, config?, secrets?, clearSecrets? }` | `200 { success: true, data: MaskedVideoProviderView[] }` | AES-256-GCM vault secrets; `403` for employees/unprivileged HR; SSRF-checked URLs |
| `POST` | `/api/calendar/conferencing/rooms` | `CONFERENCING_ROOM_GUARD` + `!DENY("hrm.events.create")` | `{ providerId, title, startIso, durationMinutes, hostEmail?, hostName?, passcodeProtected?, referenceId? }` | `201 { success: true, data: { providerId, providerName, roomCode, joinUrl, hostUrl, passcode, isSimulated, readiness } }` | `422 PROVIDER_NOT_CONFIGURED` when unconfigured (or disabled after Stage D guard fix); `jitsi` only live (`isSimulated: false`) |

---

## 4. Reminders & Meetings APIs

| Method | Endpoint | Auth / Guard | Payload | Response | Stage D Remediation / Notes |
|---|---|---|---|---|---|
| `ALL` (POST) | `/api/calendar/reminders/process-due` | Cron secret (`timingSafeEqual`) OR `REMINDER_PROCESS_ADMIN_GUARD` | Optional `{ tenantId? }` | `200 { success: true, data: { evaluatedCount, dispatchedCount, details, metrics, todoReminders, health } }` | `401`, `405`, `415`, `403` |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/hr/meetings*` (and `/api/hr-meetings*`, `/api/v1/hr/meetings*`) | Read: Auth + Tenant; Mutate: HR/Admin/Manager role or `hrm.meetings` | `{ title, description?, typeId?, roomId?, organizerId?, startTime?, endTime?, meetingDate?, location?, meetingUrl?, agenda?, attendeeIds? }` | Raw JSON / `201` meeting | Harden explicit `DENY`, tenant IDOR in `MeetingService`, overview `"not_started"` count |
| `GET` / `POST` / `PATCH` | `/api/v1/me/meetings`, `/api/v1/me/meetings/:id/rsvp`, `/api/v1/me/meetings/action-items`, `/api/v1/me/meetings/action-items/:id` | Auth + Tenant + Employee record | RSVP: `{ rsvpStatus }`; Action Item: `{ status }` | Raw array / updated row | **CRITICAL IDOR FIX REQUIRED** in `MeetingService.respondRsvp` & `updateActionItemStatus` before wiring `/me/meetings` UI |

---

## 5. Canonical Realtime Events & Cache Matrix

| Backend Event | Transport | Payload Keys (Server Actual) | Web Cache Invalidations Required (`CMS/src/lib/socket.ts`) |
|---|---|---|---|
| `calendar:reminder-due` | Pusher (`private-user-{uid}`) | `{ eventId, reminderId, occurrenceKey, title, reminderText, minutesBefore, customScheduledAt, startDate, timezone }` | `["calendar-events"]`, `["hr-calendar-composite-events"]` |
| `calendar:event-shared` | Pusher (`private-user-{uid}`) | `{ eventId, title, permission, organizer, startDate }` | `["calendar-events"]`, `["hr-calendar-composite-events"]`, `["calendar-event-detail", eventId]` |
| `calendar:event-updated` | Pusher (`private-user-{uid}`) | `{ eventId, title }` | `["calendar-events"]`, `["hr-calendar-composite-events"]`, `["calendar-event-detail", eventId]` |
| `calendar:event-cancelled` | Pusher (`private-user-{uid}`) | `{ eventId, seriesId?, title, cancelledBy }` | `["calendar-events"]`, `["hr-calendar-composite-events"]`, `["calendar-event-detail", eventId]` |
| `calendar:event-deleted` | Pusher (`private-user-{uid}`) | `{ eventId, title }` | `["calendar-events"]`, `["hr-calendar-composite-events"]` |
| `calendar:event-revoked` / `calendar:event-unshared` | Pusher (`private-user-{uid}`) | `{ eventId, title }` | `["calendar-events"]`, `["hr-calendar-composite-events"]` |
| `calendar:rsvp-updated` | Pusher (`private-user-{event.userId}`) | `{ eventId, recipientId, rsvpStatus, attendeeName }` | `["calendar-events"]`, `["hr-calendar-composite-events"]`, `["calendar-event-detail", eventId]` |
| `calendar:synced` / `calendar:deleted` | Socket.IO (`tenant:` + `user:`) & Pusher (`private-user-`) | `{ eventId?, sourceModule?, sourceId?, action, modules?, count? }` | `["calendar-events"]`, `["hr-calendar-composite-events"]`, `["calendar-booking-appointments"]` |
| `meeting:upcoming:sync` | Socket.IO (`tenant:{tenantId}`) | `{ meetingId, title, startTime, meetingUrl }` | `["chat-upcoming-meetings"]`, `["hr-meetings"]`, `["ess-my-meetings"]`, `["calendar-events"]`, `["hr-calendar-composite-events"]` |
| `leave:updated` | Socket.IO + Pusher (`tenant:{tenantId}`) | Leave update payload | Existing leave keys + `["calendar-events"]`, `["hr-calendar-composite-events"]`, `["me-leave-team-calendar"]` |
