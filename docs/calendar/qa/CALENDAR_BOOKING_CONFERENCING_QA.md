# MasterHRMS Unified Calendar — Booking & Conferencing QA Report

**Audit Scope:** `server/src/services/booking-conferencing.service.ts`, `server/src/routes/calendar.routes.ts:157-236, 4076-4196`, `CMS/src/app/(workspace)/hr/meetings/page.tsx`, `server/src/services/unified-catalog.service.ts:3878`

---

## 1. Booking Subsystem QA (`CAL-DEF-006`, `CAL-DEF-011`, `CAL-DEF-018`)

| Component / Flow | Observed Behavior | QA Status | Defects |
|---|---|---|---|
| **Booking Persistence Model** | Stored in two `Setting` JSON blobs (`BookingType` & `AppointmentBooking`) instead of normalized relational tables | **FAIL** | `CAL-DEF-006`, `CAL-DEF-020` |
| **Concurrent Slot Booking Lock** | Uses an in-memory JavaScript `Map` lock (`tenantLocks`) (`booking-conferencing.service.ts:906, 925-942, 1812-1822`) | **FAIL** | Serverless/multi-instance requests bypass the in-memory lock, allowing double-booking and JSON blob overwrites (`CAL-DEF-006`) |
| **Calendar Conflict & Event Creation** | `bookAppointment` does **not** check `CalendarConflictService` against `CalendarEvent` or `Meeting` and creates **no `CalendarEvent` or `Notification`** | **FAIL** | Double-books host vs internal meetings/events (`CAL-DEF-006`) |
| **Public Booking Web UI (`/book/[tenantId]/[slug]`)** | **Zero `/book/[tenantId]/[slug]` Next.js page exists** in `CMS/src/app`; `hr/meetings/page.tsx:1460-1461` copies `/api/calendar/public/bookings/...` (raw JSON endpoint) | **FAIL / MISSING** | Clicking or sharing copied link serves raw API path instead of a booking UI (`CAL-DEF-011`) |
| **Public Route Subscription Middleware** | `requireActiveSubscription` (`index.ts:749`, `subscription.ts:7-20`) exempts `/api/public` & `/api/v1/public`, missing `/api/calendar/public` | **FAIL** | Authenticated expired-tenant visitor receives `402` (`CAL-DEF-018`) |

---

## 2. Conferencing Subsystem QA (`CAL-DEF-004`, `CAL-DEF-019`)

| Component / Flow | Observed Behavior | QA Status | Defects |
|---|---|---|---|
| **Meeting Room URL Provisioning (`provisionMeetingRoom`)** | `booking-conferencing.service.ts:1225-1287, 1321` returns deterministic fake URLs (Zoom, Google Meet, Zoho Meeting, Livestorm, Whereby) with zero real API calls, even when unconfigured (`unified-catalog.service.ts:3878` `readiness: "planned"`) | **FAIL (Simulated)** | Generates non-functional meeting links (`CAL-DEF-004`) |
| **`POST /api/calendar/conferencing/rooms` Authorization** | `calendar.routes.ts:4196` has **no admin RBAC guard** | **FAIL** | Any authenticated tenant user can invoke room provisioning (`CAL-DEF-004`) |
| **Mobile Conferencing & Booking UI** | Not present on `mobile-app/` | **MISSING** | Mobile parity gap (`CAL-DEF-019`) |
