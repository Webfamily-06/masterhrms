# MASTERHRMS Calendar Stage E — Mobile API Contract Matrix

**Date:** 2026-12-17  
**Transport Client:** `mobile-app/services/api.ts` (`apiRequest`, `skipAuth` for public booking, `downloadAuthenticatedFile` for `.ics`) & `mobile-app/services/hrms-api.ts`

---

## 1. Core Calendar Endpoints (`/api/calendar/*` & `/api/v1/{hr,me}/calendar/*`)

| Endpoint | Method | Mobile Caller | Request / Query | Response / Handling |
|---|---|---|---|---|
| `/api/calendar/events` | `GET` | `hrmsApi.getCalendarEvents` | `startDate`, `endDate` (cover `Dec 20 visibleYear-1` to `Jun 30 visibleYear+1`), `category?`, `status?`, `visibility?`, `search?`, `organizerId?`, `attendeeId?` | `CalendarEventRecord[]`; throws `403 RBAC_EXPLICIT_DENY` cleanly |
| `/api/calendar/events/:id` | `GET` | `hrmsApi.getCalendarEvent` | Supports UUID & `rec-{masterId}-{ms}` | Full hydrated record (`shares`, `reminders`, `recurrenceRule`, `room`); handles `403`/`404` distinctly |
| `/api/calendar/events` | `POST` | `hrmsApi.createCalendarEvent` | `{ title, startDate, endDate, allDay?, category?, visibility?, timezone?, location?, meetingLink?, roomId?, recurrenceRule?, recurrenceEndType?, recurrenceUntil?, recurrenceCount?, sharedWith?, reminders?, ignoreConflicts? }` | `201` event / `409` `{ conflicts }` / `403` `CONFLICT_OVERRIDE_FORBIDDEN` |
| `/api/calendar/events/:id` | `PUT` | `hrmsApi.updateCalendarEvent` | Same + `recurrenceScope?: 'this_occurrence' \| 'this_and_following' \| 'entire_series' \| 'all_occurrences'`, `occurrenceDate?` | `200` updated or split series / `409` conflict |
| `/api/calendar/events/:id/cancel` | `POST` | `hrmsApi.cancelCalendarEvent` | `{ recurrenceScope?, occurrenceDate?, reason?, note? }` | `200` cancelled (supports optional reason & occurrence scope) |
| `/api/calendar/events/:id` | `DELETE` | `hrmsApi.deleteCalendarEvent` | Query: `recurrenceScope? ('this_occurrence' \| 'this_and_following' \| 'entire_series')`, `occurrenceDate?` | `200 { deletedScope }` |
| `/api/calendar/events/:id/rsvp` | `POST` | `hrmsApi.rsvpCalendarEvent` | `{ rsvpStatus: 'pending' \| 'accepted' \| 'declined' \| 'tentative' }` | `200 updatedShare` |
| `/api/calendar/events/:id/share` & `/share/:recipientId` | `POST` / `DELETE` | `hrmsApi.shareCalendarEvent`, `revokeCalendarEventShare` | `{ recipientId, permission: 'view' \| 'edit' }` | `200 { shares }` (`User.id` only) |
| `/api/calendar/check-conflicts` | `POST` | **Add** `hrmsApi.checkCalendarConflicts` | `{ startDate, endDate, attendeeIds?, roomId?, excludeEventId? }` | `200 { data: { hasConflict, attendeeConflicts, roomConflict } }` |
| `/api/calendar/recurrence/preview` | `POST` | **Add** `hrmsApi.previewCalendarRecurrence` | `{ startDate, recurrenceRule, recurrenceEndType?, recurrenceCount?, recurrenceUntil?, count?, timezone? }` | `200 { data: { occurrences: [{ startDate, endDate }], count } }` |
| `/api/calendar/categories`, `/rooms`, `/eligible-recipients` | `GET` | `hrmsApi.getCalendarCategories`, `getCalendarRooms`, `getCalendarEligibleRecipients` | `?q=` search for recipients (no artificial UI cap at 12) | Enriched tenant lists |
| `/api/calendar/events/:id/export/ics` & `/export/ics` | `GET` | `downloadAuthenticatedFile` | Optional query filters on feed export | `text/calendar` `.ics` file shared via `expo-sharing` / Web blob |
| `/api/v1/{hr,me}/calendar/events` | `GET` | `hrmsApi.getCompositeCalendarEvents` | `startDate`, `endDate`, `category?` | **Fix:** Never fall back to `/v1/me` on `RBAC_EXPLICIT_DENY`; preserve error state |

---

## 2. Meetings, Conferencing & Public Booking Endpoints

| Endpoint | Method | Mobile Caller | Auth | Response / Error Contract |
|---|---|---|---|---|
| `/api/v1/me/meetings` | `GET` | `hrmsApi.getMyMeetings` | Employee Bearer | `EssMeetingRecord[]` (`room`, `type`, `organizer`, `attendees[{ rsvpStatus }]`, `agenda`, `meetingUrl`) |
| `/api/v1/me/meetings/:id/rsvp` | `POST` | **Add** `hrmsApi.rsvpMyMeeting` | Employee Bearer (invited) | `{ rsvpStatus, notes? }` -> `200` / `403 Access denied` |
| `/api/v1/me/meetings/action-items` | `GET` | **Add** `hrmsApi.getMyMeetingActionItems` | Employee Bearer | `EssActionItemRecord[]` |
| `/api/v1/me/meetings/action-items/:id` | `PATCH` | **Add** `hrmsApi.updateMyMeetingActionItem` | Employee Bearer (owner/assignee) | `{ status: 'open' \| 'not_started' \| 'in_progress' \| 'completed' }` -> `200` |
| `/api/hr-meetings`, `/types`, `/rooms` | `GET` / `POST` | `hrmsApi.getHrMeetingsList`, `createHrMeeting`, etc. | HR / Admin Bearer | Standard HR Meetings API |
| `/api/calendar/conferencing/providers` | `GET` | **Add** `hrmsApi.getConferencingProviders` | Authenticated | `ConferencingProviderSummary[]` (`configured`, `enabled`, `isSimulated`, `readiness`) |
| `/api/calendar/conferencing/rooms` | `POST` | **Add** `hrmsApi.provisionConferencingRoom` | Authenticated + create perm | `201` `{ joinUrl, roomCode, passcode, isSimulated, readiness }` or `422 PROVIDER_NOT_CONFIGURED` |
| `/api/calendar/bookings/types`, `/bookings/appointments` | `GET` | **Add** `hrmsApi.getBookingTypes`, `getBookingAppointments`, `cancelBookingAppointment` | Booking Admin Guard | For HR Booking links & slot cancel inside HR Meetings hub |
| `/api/calendar/public/bookings/:tenantId/:slug` | `GET` | **Add** `hrmsApi.getPublicBookingMetadata` (`skipAuth: true`) | Unauthenticated | Public workspace branding, weekly availability, duration, buffers, provider |
| `/api/calendar/public/bookings/:tenantId/:slug/slots` | `GET` | **Add** `hrmsApi.getPublicBookingSlots` (`skipAuth: true`) | Unauthenticated (`?date=`) | `slots[]`, `remainingCapacity`, `dailyLimitReached` |
| `/api/calendar/public/bookings/:tenantId/:slug/book` | `POST` | **Add** `hrmsApi.createPublicBooking` (`skipAuth: true`) | Unauthenticated | `201` `{ booking, cancelToken, ics, joinUrl }` / `400 SLOT_IN_PAST` / `409 SLOT_ALREADY_BOOKED` / `422 PROVIDER_NOT_CONFIGURED` / `429` |
| `/api/calendar/public/bookings/:tenantId/cancel/:cancelToken` | `POST` | **Add** `hrmsApi.cancelPublicBooking` (`skipAuth: true`) | Unauthenticated | `200` `{ alreadyCancelled, slotReleased }` |
