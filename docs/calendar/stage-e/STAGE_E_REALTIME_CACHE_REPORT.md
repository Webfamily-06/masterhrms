# MASTERHRMS Calendar Stage E — Realtime & Cache Synchronization Report

**Date:** 2026-12-17  
**Files:** `mobile-app/services/chat-realtime.ts`, `mobile-app/components/chat/chat-realtime-provider.tsx`

---

## 1. Canonical Events Bound on Socket.IO & Pusher

`SERVER_EVENTS` in `mobile-app/services/chat-realtime.ts` registers all backend Calendar and Meeting events across both Socket.IO and Pusher (`private-user-${uid}` & `private-tenant-${tid}`):
- `calendar:reminder-due` -> invalidates `['calendar-events']`, `['calendar-composite-events']`, `['calendar-event-detail', eventId]`, and `['notifications']`
- `calendar:event-shared`, `calendar:event-updated`, `calendar:event-cancelled`, `calendar:rsvp-updated` -> invalidates Calendar lists and `['calendar-event-detail', eventId]`
- `calendar:event-deleted`, `calendar:deleted`, `calendar:event-revoked`, `calendar:event-unshared` -> invalidates `['calendar-events']` and `['calendar-composite-events']`
- `calendar:synced` -> invalidates Calendar lists, detail, `['calendar-booking-appointments']`, and `['calendar-public-booking-slots']`
- `leave:updated` -> invalidates Calendar lists and `['ess-leave-overview']`
- `meeting:upcoming:sync` -> invalidates `['chat-upcoming-meetings']`, `['hr-meetings-list']`, `['ess-my-meetings']`, `['ess-my-action-items']`, and Calendar lists

## 2. Reconnect & Fallback Safety

- Both `__reconnected` and `__foreground_resume` listeners inside `ChatRealtimeProvider` proactively re-invalidate Calendar and Meeting query caches when transitioning from background or degraded connectivity.
- Workspace Pull-to-Refresh remains available in `CalendarAppScreen` and `CalendarEventDetailSheet` whenever realtime sockets are unavailable.
