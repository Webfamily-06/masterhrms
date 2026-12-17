# MASTERHRMS Calendar Stage E — Public Appointment Booking Mobile Report

**Date:** 2026-12-17  
**Route:** `mobile-app/app/book/[tenantId]/[slug].tsx` (registered in `mobile-app/app/_layout.tsx`)  
**API Methods:** `mobile-app/services/hrms-api.ts` (`skipAuth: true`)

---

## 1. Unauthenticated Mobile Access & Flow

- Registered `/book/[tenantId]/[slug]` outside `isProtectedPrefix` in `app/_layout.tsx` so public visitors and unauthenticated mobile sessions load booking availability directly without redirecting to `/auth/login`.
- Zero external add-on paywalls guard built-in public booking.
- Step-by-step Mobile flow:
  1. Loads public metadata (`GET /api/calendar/public/bookings/:tenantId/:slug`), showing workspace name, title, duration, active weekdays, host name, conferencing provider summary, and searchable visitor IANA timezone switcher (`CalendarTimeZoneModal`).
  2. Date picker (`DatePickerField`) loads open slots (`GET .../slots?date=YYYY-MM-DD`) and displays daily capacity / paused / closed messages accurately.
  3. Validates visitor form inputs via `validatePublicBookingForm` and prevents duplicate submissions with `submitLockRef` + `bookMutation.isPending`.
  4. Handles `409 SLOT_ALREADY_BOOKED`, `DUPLICATE_BOOKING`, `HOST_CALENDAR_CONFLICT`, and `400 SLOT_IN_PAST` by clearing stale slot selection and refreshing live slots immediately; handles `422 PROVIDER_NOT_CONFIGURED`, `404`, and `429` cleanly.
  5. Renders actual backend confirmation (`joinUrl` only when returned), exports/shares the server-generated `.ics` invite natively via `expo-file-system/legacy` + `expo-sharing` (or browser Blob download on Web), and supports self-service cancellation via token (`POST .../cancel/:cancelToken`).
