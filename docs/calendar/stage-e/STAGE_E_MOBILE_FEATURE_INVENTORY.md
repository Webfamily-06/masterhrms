# MASTERHRMS Calendar Stage E — Mobile Feature Inventory

**Date:** 2026-12-17  
**Workspace:** `mobile-app/`  
**Classification Legend:** `Working` | `Partial` | `Missing` | `Contract Mismatch` | `Security Gap` | `Deferred External`

| Area / Capability | Current Mobile State | Stage E Status | Exact File / Evidence |
|---|---|---|---|
| **Navigation & Workspace Routes (`/apps/calendar`, `/sheets/*`)** | Stack screens registered; `/sheets` behind auth | **Partial** (no `/book/[tenantId]/[slug]`, no `?eventId=`/`?date=` handling, drops deep link when logged out) | `mobile-app/app/_layout.tsx`, `app/apps/calendar.tsx` |
| **Month View & Mini Scroller** | 7-col grid + horizontal day strip + category dots | **Partial** (`Jan` boundary excludes Dec `year-1` events; 3-dot cap hides `+N`; grid tap exits Month view) | `mobile-app/app/apps/calendar.tsx:105, 745` |
| **Week View (Hourly Timeline)** | Does not exist | **Missing** | `mobile-app/app/apps/calendar.tsx:50` |
| **Day View (24h Hourly Timeline)** | Flat grouped cards only | **Partial** (needs 24h timeline, All-Day rail, now line, overnight bounds, tap-hour-to-create) | `mobile-app/app/apps/calendar.tsx:265` |
| **Year View (12-Month Overview)** | 12-month grid + density bar + month drilldown | **Partial** (year boundary event expansion needs edge fix + tap-to-date drilldown) | `mobile-app/app/apps/calendar.tsx:503-656` |
| **Agenda / List View** | Upcoming + previous chronological grouping + pagination | **Partial** (needs timezone-aware time range formatting, RSVP badge, organizer label) | `mobile-app/app/apps/calendar.tsx:274, 1056` |
| **Search & Multi-Dimensional Filters** | Search box + Category filter chips | **Partial** (missing Filter sheet for Status, Source Domain, Organizer/Participant, Visibility, Viewer Timezone switcher) | `mobile-app/app/apps/calendar.tsx:921-986` |
| **Create & Edit Form (Multi-Day, Overnight, IANA TZ)** | Single `date` only; `endTime <= startTime` rejected; no TZ picker | **Partial / Contract Mismatch** | `mobile-app/app/sheets/calendar-event-form.tsx:149, 393` |
| **Proactive Conflict Check & Override Auth** | Reactive `409` only; `canOverrideConflicts` true for Employees on Create (`!isEditMode`) | **Security Gap / Missing** (`check-conflicts` absent, Create override exposed to employees) | `mobile-app/app/sheets/calendar-event-form.tsx:296` |
| **Recurrence Config, Preview & 3-Scope Mutations** | `DAILY/WEEKLY/MONTHLY/YEARLY` + `COUNT`; 2 scopes (`this_occurrence`, `all_occurrences`) | **Partial** (missing `INTERVAL`, `UNTIL`, `/recurrence/preview`, and `this_and_following` / `entire_series`) | `mobile-app/app/sheets/calendar-event-form.tsx`, `calendar-event-detail.tsx` |
| **Multiple Reminders & Channel Status** | Edits `reminders[0]` only, silently keeping `reminders[1..]` | **Partial** (no UI to add/remove multiple reminders, custom `customScheduledAt`, or view delivery status) | `mobile-app/app/sheets/calendar-event-form.tsx:175, 916`, `utils/calendar.ts:395` |
| **Sharing, Recipients & RSVP** | Create/Edit share toggle (`?q=`, progressive limit); Detail lists shares + attendee RSVP | **Partial** (no post-save Share/Revoke controls inside Details; no RSVP notes option) | `mobile-app/app/sheets/calendar-event-detail.tsx:394-464` |
| **Conferencing Hub & Provisioning** | Raw `meetingLink` input only in Event Form | **Missing** (needs `/conferencing/providers`, `/conferencing/rooms`, honest `PROVIDER_NOT_CONFIGURED` / `isSimulated` badges) | `mobile-app/app/sheets/calendar-event-form.tsx:669` |
| **ICS Export & Share** | Google Calendar URL template only | **Partial** (no single-event / feed `.ics` download & native share via `expo-sharing`) | `mobile-app/app/sheets/calendar-event-detail.tsx:488` |
| **ESS Meetings & Action Items** | `EssMeetingsPanel` read-only list (`title`, `location`, `status`) | **Partial** (missing RSVP, agenda, join URL readiness, Action Items tab & status updates) | `mobile-app/components/ess/ess-parity-panels.tsx:151-192` |
| **HR Meetings & Booking Management** | `HrMeetingsPanel` simple create & list only | **Partial** (missing rooms/types/action-items/booking pages/appointments & conferencing readiness + calendar cache invalidation) | `mobile-app/components/hr/enterprise-addon-panels.tsx:21-113` |
| **Public Booking Mobile Screen (`/book/[tenantId]/[slug]`)** | Absent | **Missing** | No route in `mobile-app/app/book/` |
| **Push Notification Deep Links & Cold Start** | Warm route mapping implemented via `resolveCalendarDeepLink` | **Partial** (cold/logged-out redirect drops target route; `?eventId=` not opened on `/apps/calendar`) | `mobile-app/services/push-notifications.ts`, `app/_layout.tsx` |
| **Realtime Sync (`Socket.IO` & `Pusher`)** | Only `meeting:upcoming:sync` subscribed | **Missing** (no `calendar:*` or `leave:updated` bindings in `chat-realtime.ts` or `chat-realtime-provider.tsx`) | `mobile-app/services/chat-realtime.ts:96`, `chat-realtime-provider.tsx:484` |
| **External Google/Outlook/iOS OAuth Sync** | Not implemented (out of Stage E scope) | **Deferred External** | Google render URL only (`buildGoogleCalendarUrl`) |
