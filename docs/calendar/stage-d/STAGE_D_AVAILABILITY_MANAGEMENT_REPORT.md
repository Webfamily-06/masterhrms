# MASTERHRMS Calendar Stage D — Availability & Booking Management Report

**Date:** 2026-12-16  
**Primary Files:**
- `CMS/src/app/(workspace)/hr/meetings/page.tsx` (`3,010` LOC)
- `server/src/services/booking-conferencing.service.ts`

---

## 1. Authorized Tenant-Side Booking Configuration UI

`CMS/src/app/(workspace)/hr/meetings/page.tsx` provides three integrated workspace tabs (`Meetings Schedule`, `Booking Pages & Appointments`, `Video Conferencing Hub (6 Providers)`):

- **Tab Visibility Fix (`sidebarMenu={false}`):** Fixed a Next.js App Router / `PageTabsMenu` mount-ordering defect where static-label `Video Conferencing Hub` was excluded from the hoisted sidebar menu while the inline `TabsList` was hidden. Passing `sidebarMenu={false}` restores the intended single-row underlined tab bar with all 3 workspaces visible.
- **Booking Page Configuration (`Booking Pages & Appointments`):**
  - Create, edit, toggle active/paused status, and delete booking pages (`GET`/`POST`/`PUT`/`DELETE /api/calendar/bookings/types`).
  - Configure duration (minutes), pre/post buffer windows (`bufferBeforeMinutes`, `bufferAfterMinutes`), max daily bookings (`maxBookingsPerDay`), conference provider, weekly weekday time windows (`sun`..`sat`), and searchable IANA timezone `<Select>` (replacing plain `<Input>` and eliminating the hardcoded `"Asia/Kolkata"` fallback via `resolveEffectiveTimeZone`).
  - Direct **"Open"** `<Link href={/book/${tenantId}/${bt.slug}}>` button alongside **"Copy URL"** and **"Live Slots"** preview (`GET /api/calendar/public/bookings/:tenantId/:slug/slots`).
- **Appointment Cancellation & Cross-Module Cache Invalidation:**
  - Cancelling an external appointment (`POST /api/calendar/bookings/appointments/:id/cancel`) now invalidates `["calendar-booking-appointments", tenantId]`, `["calendar-public-booking-slots"]`, `["calendar-events"]`, and `["hr-calendar-composite-events"]`.
  - Internal meeting Save/Status/Delete mutations also invalidate `["ess-my-meetings"]`, `["calendar-events"]`, and `["hr-calendar-composite-events"]`.
  - Resolved 2 `@next/next/no-img-element` ESLint warnings by converting raw `<img>` elements to Next `<Image unoptimized>` (`L1149`, `L1254`).

---

## 2. Backend Scalability & Schema Notes

Booking types and external appointments remain persisted inside tenant-scoped `Setting` JSON arrays protected by `pg_advisory_xact_lock` rather than normalized SQL tables. Advance booking window fields beyond per-date slot queries remain governed by backend JSON rules without altering `schema.prisma`.
