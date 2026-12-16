# MasterHRMS Calendar — Pre-Stage D Realtime & Cache Synchronization Report (`CAL-DEF-014`, `019`)

**Date:** 2026-12-16  
**Scope:** Web Socket.IO, Pusher & Cross-Module React Query Invalidation  
**Status:** FIXED LOCALLY & VERIFIED

---

## 1. Identified Synchronization Defects

1. **Socket.IO Missing Calendar Bindings (`CMS/src/lib/socket.ts`):**
   - Pusher bound `calendar:reminder-due`, `calendar:event-shared`, `calendar:event-updated`, `calendar:event-cancelled`, and `calendar:rsvp-updated`, whereas Socket.IO had zero `calendar:*` listeners bound or cleaned up.
2. **Stale Composite Query Cache on Pusher Events (`CMS/src/lib/socket.ts`):**
   - Pusher calendar callbacks only invalidated `["calendar-events"]` and omitted `["hr-calendar-composite-events"]`, and lacked `calendar:event-deleted` and `calendar:synced` handlers.
3. **Chat Invalidating Wrong Calendar Query Key (`CMS/src/components/chat/unified-chat-app.tsx`):**
   - Scheduling or updating meetings from Chat invalidated `["calendar", "events"]` instead of the active keys `["calendar-events"]` and `["hr-calendar-composite-events"]`.

---

## 2. Implemented Remediation

- **`CMS/src/lib/socket.ts`:**
  - Defined shared `invalidateCalendarQueries()` invalidating both `["calendar-events"]` and `["hr-calendar-composite-events"]`.
  - Registered unified handlers for all 7 calendar realtime events (`calendar:reminder-due`, `calendar:event-shared`, `calendar:event-updated`, `calendar:event-cancelled`, `calendar:event-deleted`, `calendar:rsvp-updated`, `calendar:synced`) across **both** Socket.IO (`socket.on` / `socket.off` cleanup) and Pusher `userChannel` (`directlyHandled` set + `userChannel.bind`).
- **`CMS/src/components/chat/unified-chat-app.tsx`:**
  - Replaced `["calendar", "events"]` invalidation with both `["calendar-events"]` and `["hr-calendar-composite-events"]`.

---

## 3. Verification

- `CMS/src/tests/calendar-cache-invalidation.test.ts` (2 tests) verifies:
  - All 7 `calendar:*` Socket.IO `socket.on` and `socket.off` cleanup bindings exist in `socket.ts` alongside `["hr-calendar-composite-events"]` invalidation.
  - `unified-chat-app.tsx` invalidates canonical `["calendar-events"]` and `["hr-calendar-composite-events"]` keys.
