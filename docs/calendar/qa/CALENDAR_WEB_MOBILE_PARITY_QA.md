# MasterHRMS Unified Calendar — Web vs Mobile Parity QA Report

**Web Baseline:** `CMS/src/components/calendar/unified-calendar-app.tsx`, `hr/meetings/page.tsx`, `me/meetings/page.tsx`  
**Mobile Baseline:** `mobile-app/app/apps/calendar.tsx`, `sheets/calendar-event-detail.tsx`, `sheets/calendar-event-form.tsx`, `components/hr/enterprise-addon-panels.tsx`

---

## 1. Feature Parity Matrix

| Capability | Web (`CMS/`) | Mobile (`mobile-app/`) | Parity Status | Discrepancies & Defects |
|---|---|---|---|---|
| **Month View** | Present | Present | Partial | Web shifts UTC `startsWith(dayStr)`; Mobile misses Dec `visibleYear-1` events on Jan boundary weeks (`CAL-DEF-013`, `CAL-DEF-019`) |
| **Week View** | Present (without hourly time grid) | **Missing** | **Gap** | Absent on Mobile; Web lacks hourly slots (`CAL-DEF-019`) |
| **Day View** | Present | Agenda Panel | Partial | Web lacks hourly grid; both have TZ/midnight formatting mismatch (`CAL-DEF-013`, `CAL-DEF-017`) |
| **List View** | Present | Present | Partial | Hardcoded 11 filter chips on Mobile miss cross-module & custom categories (`CAL-DEF-017`) |
| **Year View** | **Missing** | Present | **Gap (Web behind)** | Present on Mobile only (`CAL-DEF-019`) |
| **Single Event Hydration (`GET /events/:id`)** | Not called (uses list item) | Not called (memory cache only) | Both Broken | Neither client consumes Stage B `GET /api/calendar/events/:id` (`CAL-DEF-012`, `CAL-DEF-016`) |
| **Create Event & Reminders** | Present (multiple reminders) | Present (single reminder) | Partial | Mobile truncates categories (14), recipients (12), and drops multi-reminders on edit (`CAL-DEF-017`) |
| **Edit Recurrence Scope** | No recurrence edit UI; drops `recurrenceScope` on conflict override | Hides recurrence in edit; hardcodes `this_occurrence` | Both Broken | Recurrence series cannot be safely edited end-to-end on either client (`CAL-DEF-013`, `CAL-DEF-017`) |
| **Share & Attendee Display** | Renders raw `{s.recipientId}` UUID; misses `{ data }` envelope | Truncated 12-item list without `?q=` search | Both Broken | `CAL-DEF-009`, `CAL-DEF-012`, `CAL-DEF-017` |
| **Conflict Detection Override** | Functional dialog (drops scope) | Reads wrong `conflicts` array shape + shows `"Schedule Anyway"` to non-admins | Divergent / Broken | Backend `{ attendeeConflicts, roomConflict }` shape mismatch on Mobile (`CAL-DEF-015`) |
| **Holidays & Birthdays Dates** | UTC string matching | `getEventDateKey` shifts `@db.Date` in UTC-negative TZs | Divergent / Broken | `CAL-DEF-013`, `CAL-DEF-017` |
| **Meetings (`hr/meetings`, `me/meetings`)** | `hr/meetings` & `me/meetings` pages | `HrMeetingsPanel` (TS compile error + 400 create bug) | Mobile Broken | `HrMeetingsPanel` fails `tsc` (`TS1382`) and create fails 100% (`CAL-DEF-015`) |
| **Bookings & Conferencing** | Admin tabs in `hr/meetings` (missing public `/book` page) | **Missing** | **Gap** | No Booking/Conferencing UI on Mobile; Web missing `/book/[tenantId]/[slug]` (`CAL-DEF-011`, `CAL-DEF-019`) |
| **ICS / CSV Export** | Present (vulnerable to P0 leak & injection) | **Missing** | **Gap** | Absent on Mobile (`CAL-DEF-002`, `CAL-DEF-003`, `CAL-DEF-019`) |
| **Composite Source Deduplication** | Single composite + event merge | `mergeCalendarEvents` duplicates Projects/CRM/Helpdesk (`id` vs `event-${id}`) | Mobile Broken | `CAL-DEF-016` |
| **Realtime Sync / Notifications** | Pusher partial + Socket.IO 0 listeners + Chat wrong key | Push notification routes broken (`/hr/calendar`, `/me/meetings`); no calendar invalidation | Both Broken | `CAL-DEF-014`, `CAL-DEF-016`, `CAL-DEF-019` |
