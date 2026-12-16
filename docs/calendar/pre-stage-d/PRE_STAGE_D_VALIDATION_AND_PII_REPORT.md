# MasterHRMS Calendar — Pre-Stage D Validation, Public Booking Auth & PII Minimization Report (`CAL-DEF-018`)

**Date:** 2026-12-16  
**Status:** FIXED LOCALLY & VERIFIED

---

## 1. Input Validation & Race Hardening (`server/src/routes/calendar.routes.ts`)

- Added explicit type and semantic validation (`400` responses instead of `500` crashes) on `POST /events`, `PUT /events/:id`, and `POST /recurrence/preview`:
  - Validates `title` is a non-empty string before `.trim()`.
  - Enforces `endDate >= startDate` even on `allDay` events.
  - Validates IANA `timezone` strings, `recurrenceUntil` dates, and `recurrenceRule` formats cleanly.
- Updated category creation/update (`POST`/`PUT /categories`):
  - Enforces valid hex color codes and allows valid `"personal"` custom category names.
- Wrapped room creation (`POST /rooms`) to catch Prisma `P2002` unique constraint races and return structured `409` responses instead of `500`.
- Fixed case-insensitive email resolution in `/api/calendar/eligible-recipients`.

---

## 2. Public Booking Subscription Exemption & Notification Routing

- **`server/src/middleware/subscription.ts`:** Added `"/api/calendar/public"` to `SAFE_PREFIXES` so external public booking lookups/submissions are not blocked by authenticated tenant subscription middleware.
- **`server/src/routes/calendar.routes.ts`:** Replaced hardcoded `/hr/calendar` notification `actionUrl` values with role-neutral `/calendar` deep-link targets (which Web and Mobile routers resolve cleanly per user role).

---

## 3. `/me/calendar/events` PII Minimization (`server/src/services/calendar.service.ts`)

- When `isHR` is `false` (self-service feed), `CalendarService.getEvents` omits unnecessary colleague `email` fields from milestone/birthday projections and caps employee milestone projection volume cleanly.

---

## 4. Verification

- `server/src/tests/calendar-pre-d-validation.test.ts` verifies non-string `title`, invalid IANA `timezone`, invalid `allDay` endDate boundaries, hex category color validation, and P2002 room race handling.
