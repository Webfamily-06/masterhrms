# MASTERHRMS Calendar Stage E — File Change Matrix

**Date:** 2026-12-17

---

## 1. Modified Files (`mobile-app/`)

| File Path | Summary of Changes |
|---|---|
| `mobile-app/utils/calendar.ts` | Fixed ESLint `Array<T>` warnings; added `CURATED_IANA_TIMEZONES`, `getSelectableTimeZones`, `getTimeHmInTimeZone`, `parseTimeMinutesInTimeZone`, `formatHourLabel`, `formatTimeInTimeZone`, `formatDateLongInTimeZone`, two-pass DST-safe `zonedWallClockToUtcIso`, `getEventDaySlotMetrics`, `buildWeekDays`, `buildYearMonthGrid`, `parseRRuleInterval`, `parseRRuleDetails`, interval support in `buildRRuleString`, `formatReminderDeliveryDisplay`, `formatReminderLabel`, `validateCalendarEventDraft`, `validatePublicBookingForm`, `isExplicitCalendarPermissionDenied`, `hasElevatedCalendarAccess`, `canOverrideSchedulingConflicts`, `isCalendarExplicitDenyError`, `isCompositeReadOnlyEvent`, and enhanced `resolveCalendarDeepLink` full-URL/scheme normalization. |
| `mobile-app/services/hrms-api.ts` | Expanded Calendar/Reminder types & 3-scope recurrence contracts; fixed `getCompositeCalendarEvents` so `RBAC_EXPLICIT_DENY` propagates; added `checkCalendarConflicts`, `previewCalendarRecurrence`, `getCalendarAuditLogs`, `getConferencingProviders`, `provisionConferencingRoom`, `getCalendarBookingTypes`, `getCalendarBookingAppointments`, `cancelCalendarBookingAppointment`, `rsvpMyMeeting`, `getMyMeetingActionItems`, `updateMyMeetingActionItem`, `getHrMeetingOverview`, `cancelHrMeeting`, and `skipAuth: true` public booking API methods. |
| `mobile-app/app/apps/calendar.tsx` | Refactored monolith to use modular `calendar-views.tsx` & `calendar-filter-sheet.tsx`; added `Week` & timezone-aware `Day`/`Month`/`Year`/`List` views; fixed `Dec 20 visibleYear-1` query boundary; added viewer IANA timezone switcher, midnight/foreground `todayKey` tick, `?eventId=` & `?date=` param handling, `.ics` export/share, `OfflineBanner` stale cache notice, and explicit DENY restricted card. |
| `mobile-app/app/sheets/calendar-event-form.tsx` | Key-hydrated `CalendarEventFormBody` eliminating `react-hooks/set-state-in-effect`; added `endDate`, overnight timing support, `CalendarTimeZoneModal`, full Recurrence + `/recurrence/preview` + 3-scope edit selector, `CalendarReminderEditor`, proactive `/check-conflicts`, canonical `canOverrideSchedulingConflicts(user)`, recipient pagination, and `/conferencing/providers` + `/conferencing/rooms` provisioning. |
| `mobile-app/app/sheets/calendar-event-detail.tsx` | Added inline Share/Revoke recipient management, full reminder delivery status list, 3-scope Delete & scoped Cancel with reason/note, `.ics` download/native share, audit log history, and differentiated 403/404/network error recovery. |
| `mobile-app/components/ess/ess-parity-panels.tsx` | Upgraded `EssMeetingsPanel` with `My Meetings` / `Action Items` tabs, RSVP filters, organizer/room/agenda details, join readiness badges, interactive RSVP + notes (`POST /v1/me/meetings/:id/rsvp`), and Action Item status updates. |
| `mobile-app/components/hr/enterprise-addon-panels.tsx` | Upgraded `HrMeetingsPanel` with `Meetings`, `Booking Pages` (links to `/book/[tenantId]/[slug]`), and `Video Hub` readiness tabs plus Jitsi room provisioning and Calendar/ESS cache invalidation. |
| `mobile-app/store/app-store.ts` | Added `pendingDeepLink` & `setPendingDeepLink` (reset cleanly on `signOut`). |
| `mobile-app/services/push-notifications.ts` | Deferred cold-start/logged-out Calendar/Meeting deep links into `pendingDeepLink` safely until auth + RBAC hydration finish; normalized external origin & `masterhrms://` links. |
| `mobile-app/app/_layout.tsx` | Registered unauthenticated `book/[tenantId]/[slug]` route outside `isProtectedPrefix`; preserved Calendar/Meeting deep-link paths before login redirect and replayed `pendingDeepLink` cleanly post-hydration. |
| `mobile-app/services/chat-realtime.ts` | Added all 10 `calendar:*` events and `leave:updated` to `SERVER_EVENTS` across Socket.IO and Pusher. |
| `mobile-app/components/chat/chat-realtime-provider.tsx` | Subscribed all 10 `calendar:*`, `leave:updated`, `meeting:upcoming:sync`, `__reconnected`, and `__foreground_resume` listeners to invalidate Calendar/Meeting/Booking queries. |
| `mobile-app/tests/calendar-event-contract.test.mjs` | Updated Stage B single-reminder assertion to assert Stage E `CalendarReminderEditor` + `validateCalendarEventDraft`. |

## 2. Added Files

| File Path | Purpose |
|---|---|
| `mobile-app/components/calendar/calendar-types.ts` | View mode constants, filter state & matcher helpers, category color resolver. |
| `mobile-app/components/calendar/calendar-filter-sheet.tsx` | Shared filter modal and searchable IANA timezone modal. |
| `mobile-app/components/calendar/calendar-views.tsx` | `MonthViewPanel`, `WeekViewPanel`, `DayViewPanel`, `YearViewPanel`, and `AgendaListViewPanel`. |
| `mobile-app/components/calendar/calendar-reminder-editor.tsx` | Multi-reminder editor with custom absolute scheduling & backend delivery badges. |
| `mobile-app/app/book/[tenantId]/[slug].tsx` | Unauthenticated Mobile Public Appointment Booking screen. |
| `mobile-app/tests/calendar-stage-e-views.test.mjs` | Automated unit & contract tests for Week/Day/Year/Month/DST timezone utilities. |
| `mobile-app/tests/calendar-stage-e-forms-and-details.test.mjs` | Automated unit & contract tests for overnight spans, RRULEs, delivery status & Form/Detail parity. |
| `mobile-app/tests/calendar-stage-e-rbac-booking-realtime.test.mjs` | Automated tests for RBAC, explicit DENY, public booking validation, deep links & realtime. |
| `docs/calendar/stage-e/*.md` (27 reports) | Complete Stage E audit, design, testing, and readiness reports. |

## 3. Deleted Files

None (`0` deletions).
