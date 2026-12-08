---
phase: 4
plan: 3
wave: 1
depends_on: []
files_modified:
  - server/src/services/booking-conferencing.service.ts
  - server/src/routes/calendar.routes.ts
  - server/src/services/__tests__/booking-conferencing.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "Appointment/Booking slot engine computes deterministic open slots from host availability windows minus confirmed bookings and before/after buffers, and rejects double-bookings with HTTP 409 SLOT_ALREADY_BOOKED"
    - "Unified Video Conferencing Hub supports all 6 WorkDo video providers (zoom, google_meet, jitsi, zoho_meeting, livestorm, whereby) with CredentialVaultService AES-256-GCM secret encryption (masked reads) and SSRF validation on custom server URLs"
    - "Public booking pages (/api/calendar/public/bookings/:tenantId/:slug/slots and /book) operate cleanly without JWT while preserving authentication on all existing /api/calendar/* endpoints"
  artifacts:
    - "server/src/services/booking-conferencing.service.ts exists and exports BookingConferencingService and VIDEO_CONFERENCING_PROVIDERS"
    - "server/src/routes/calendar.routes.ts exposes /public/bookings/* (before requireAuth) plus authenticated /bookings/* and /conferencing/* routes while preserving all existing calendar routes"
    - "server/src/services/__tests__/booking-conferencing.test.ts passes under vitest"
  key_links:
    - "booking-conferencing.service.ts uses CredentialVaultService from ./security/credential-vault.service and assertSafeOutboundUrl from ./security/ssrf-guard.service"
    - "calendar.routes.ts delegates slot calculation, booking creation/cancellation, and 6-provider conferencing config/provisioning to BookingConferencingService"
---

# Plan 4.3: Appointment / Bookings Slot Engine & Unified 6-Provider Video Conferencing Hub

<objective>
Consolidate WorkDo's `Appointment`, `Bookings`, `Meeting Hub`, `Zoom`, `Google Meet`, `Jitsi`, `Zoho Meeting`, `Livestorm`, and `Whereby` add-ons into one timezone-safe Appointment Booking Slot Engine and an abstract 6-Provider Video Conferencing Hub wired into `calendar.routes.ts`.

Purpose: Eliminate double-booked external appointments and 6 separate video-meeting plugins by providing unified slot calculation, buffer enforcement, Vault-encrypted conferencing credentials, and instant room provisioning + `.ics` calendar export.
Output: `BookingConferencingService`, extended `calendar.routes.ts`, and passing Vitest suite (`booking-conferencing.test.ts`).
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- server/src/services/security/credential-vault.service.ts
- server/src/services/security/ssrf-guard.service.ts
- server/src/routes/calendar.routes.ts
- server/src/services/calendar-conflict.service.ts
</context>

<tasks>

<task type="auto">
  <name>Build BookingConferencingService with availability slot calculation, double-booking 409 lock, and 6-provider Video Conferencing Hub</name>
  <files>server/src/services/booking-conferencing.service.ts, server/src/services/__tests__/booking-conferencing.test.ts</files>
  <action>
    1. Create `server/src/services/booking-conferencing.service.ts`:
       - Define `VIDEO_CONFERENCING_PROVIDERS` for all 6 exact WorkDo providers:
         1. `zoom` (Zoom Meetings — OAuth Server-to-Server `accountId`, `clientId`, `clientSecret`)
         2. `google_meet` (Google Meet — Workspace OAuth `clientId`, `clientSecret`, `calendarId`)
         3. `jitsi` (Jitsi Meet — `serverUrl` validated via `assertSafeOutboundUrl`, optional `jwtAppId`, `jwtSecret`)
         4. `zoho_meeting` (Zoho Meeting — `clientId`, `clientSecret`, `orgId`, `dataCenter`)
         5. `livestorm` (Livestorm Webinars — `apiToken`, `defaultOwnerEmail`)
         6. `whereby` (Whereby Embedded Rooms — `apiKey`, `roomMode`)
       - Conferencing Hub methods:
         - `listProviders(tenantId)`: returns all 6 providers with live configured/enabled status and masked secrets (`****xxxx`, never plaintext).
         - `saveProviderConfig(tenantId, providerId, input, actor)`: validates custom URLs (`serverUrl` / `webhookUrl`) via `assertSafeOutboundUrl`, encrypts sensitive fields via `CredentialVaultService.encryptJson` with tenant AAD, persists in tenant `Setting`, and returns masked config.
         - `provisionMeetingRoom(tenantId, { providerId, title, startIso, durationMinutes, hostEmail?, passcodeProtected? })`: generates deterministic provider-formatted `joinUrl`, `hostUrl`, `roomCode`, `passcode`, and RFC-5545 `.ics` string for calendar import.
       - Booking / Appointment Slot Engine methods:
         - `saveBookingType(tenantId, input)` / `listBookingTypes(tenantId)` / `getPublicBookingType(tenantId, slug)`: manages booking types (`slug`, `title`, `hostName`, `hostEmail`, `timezone`, `durationMinutes`, `bufferBeforeMinutes`, `bufferAfterMinutes`, `maxBookingsPerDay`, `conferenceProvider`, `weeklyAvailability: Record<0..6, Array<{ start: "HH:mm", end: "HH:mm" }>>`, `isActive`).
         - `computeAvailableSlots(tenantId, bookingTypeIdOrSlug, dateYmd)`: parses YYYY-MM-DD, computes weekday availability windows, slices candidate slots by `durationMinutes`, filters out any slot overlapping an existing `confirmed` booking expanded by `[bufferBeforeMinutes, bufferAfterMinutes]`, enforces `maxBookingsPerDay`, and returns open slots `{ startTime, endTime, startIso, endIso }`.
         - `bookAppointment(tenantId, bookingTypeIdOrSlug, { dateYmd, startTime, inviteeName, inviteeEmail, notes? })`: verifies slot is currently open (throws HTTP `409` `SLOT_ALREADY_BOOKED` on overlap or daily limit exceeded), auto-provisions meeting link via `provisionMeetingRoom` when a video provider is set, generates a secure `cancelToken` (stored hashed or opaque token), saves appointment, and returns confirmation + `.ics` invite.
         - `cancelAppointment(tenantId, bookingIdOrToken, reason?)` & `listBookings(tenantId, filters?)`: frees the slot immediately upon cancellation so `computeAvailableSlots` exposes it again.
       - Persist cleanly in tenant Prisma `Setting` (`scope: "TENANT"`, `group: "booking_conferencing"`) + injectable `InMemoryBookingConferencingStore` for deterministic Vitest tests.
    2. Create `server/src/services/__tests__/booking-conferencing.test.ts` testing:
       - Exact 6-provider catalog (`zoom`, `google_meet`, `jitsi`, `zoho_meeting`, `livestorm`, `whereby`), Vault encryption & masked reads, and SSRF blocking on self-hosted Jitsi URLs (`http://169.254.169.254`, `http://127.0.0.1`).
       - Availability slot slicing, buffer subtraction, double-booking rejection with HTTP 409 `SLOT_ALREADY_BOOKED`, auto-provisioned video join URL + `.ics`, slot release on cancellation, and cross-tenant isolation.
    AVOID: Returning decrypted provider secrets on any GET/PUT response or mutating existing calendar event models destructively.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/booking-conferencing.test.ts && npm run typecheck:server</verify>
  <done>All booking & video conferencing unit tests pass and TypeScript check exits 0.</done>
</task>

<task type="auto">
  <name>Mount public booking pages and authenticated booking/conferencing endpoints in calendar.routes.ts</name>
  <files>server/src/routes/calendar.routes.ts, server/src/services/__tests__/booking-conferencing.test.ts</files>
  <action>
    1. Inspect `server/src/routes/calendar.routes.ts` around line 24 (`calendarRouter.use(requireAuth, resolveTenantContext);`).
    2. Mount unauthenticated public booking endpoints BEFORE `calendarRouter.use(requireAuth, resolveTenantContext)`:
       - `GET /public/bookings/:tenantId/:slug` (public booking type metadata — zero internal PII/secrets)
       - `GET /public/bookings/:tenantId/:slug/slots?date=YYYY-MM-DD`
       - `POST /public/bookings/:tenantId/:slug/book` (returns 201 with booking + joinUrl + ics, or 409 on double-booking)
       - `POST /public/bookings/:tenantId/cancel/:cancelToken`
    3. Mount authenticated tenant-scoped endpoints AFTER `requireAuth, resolveTenantContext`:
       - `GET /bookings/types`, `POST /bookings/types`, `PUT /bookings/types/:id`, `DELETE /bookings/types/:id`
       - `GET /bookings/appointments`, `POST /bookings/appointments/:id/cancel`
       - `GET /conferencing/providers`, `PUT /conferencing/providers/:providerId`, `POST /conferencing/rooms`
    4. Extend `server/src/services/__tests__/booking-conferencing.test.ts` with Express HTTP tests verifying unauthenticated `/api/calendar/public/bookings/:tenantId/:slug/book` (201 + 409 conflict), authenticated `/api/calendar/conferencing/providers` (401 without JWT, 200 masked with JWT, 400 SSRF on malicious Jitsi URL), and zero regressions on existing `/api/calendar/categories` auth protection.
    AVOID: Leaving any existing `/api/calendar/*` route unprotected by `requireAuth`.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/booking-conferencing.test.ts && npm run typecheck:server</verify>
  <done>All calendar booking & conferencing router tests pass and typecheck:server exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/booking-conferencing.test.ts` passes
- [ ] `npm run typecheck:server` exits 0
- [ ] Double-booking returns HTTP 409, SSRF Jitsi URLs return HTTP 400, and all 6 video providers store secrets encrypted via Vault
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
