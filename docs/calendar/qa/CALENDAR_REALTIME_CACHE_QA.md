# MasterHRMS Unified Calendar — Realtime & Cache Synchronization QA Report

**Audit Scope:** React Query keys & invalidation (`CMS` & `mobile-app`), Socket.IO (`CMS/src/lib/socket.ts`), Pusher listeners, Push Notifications (`push-notifications.ts`, `reanimated-notifications-center.tsx`), Error handling

---

## 1. Realtime & Cache Findings

| Layer | Component / File | Finding | Impact | Defect ID |
|---|---|---|---|---|
| **Web Socket.IO** | `CMS/src/lib/socket.ts:708-722` | Binds **0 `calendar:*` event listeners** | Calendar UI receives no Socket.IO realtime updates on remote event/RSVP/share mutations | `CAL-DEF-014` |
| **Web Pusher Listener** | `CMS/src/components/calendar/unified-calendar-app.tsx` | Pusher subscription misses `["hr-calendar-composite-events"]` query key | Composite calendar feed remains stale after realtime notifications | `CAL-DEF-014` |
| **Web Chat Invalidation** | `CMS/src/components/chat/unified-chat-app.tsx:5456` | Calls `invalidateQueries` on `["calendar", "events"]`, which does not match actual Calendar query keys | Events scheduled/updated via Chat do not auto-refresh open Calendar tabs | `CAL-DEF-014` |
| **Web Error & Loading State** | `unified-calendar-app.tsx:705, 764-766` | `isLoadingPrimary` unused; primary & composite query errors (including employee `403` on `/hr/calendar/events`) are silently swallowed | Silent blank states / hidden backend errors | `CAL-DEF-014` |
| **Web Single-Event Cache** | `unified-calendar-app.tsx:1140-1166, 1039, 1056` | `openEventDetails` skips `GET /api/calendar/events/:id`; share updates check `res?.shares` missing `{ data }` envelope | Stale detail view; share list fails to update optimistically | `CAL-DEF-012` |
| **Mobile Composite Error Swallowing** | `mobile-app/services/hrms-api.ts:1000-1020` | `getCompositeCalendarEvents` catches and swallows errors | `ErrorState` in `calendar.tsx:955` is unreachable | `CAL-DEF-016` |
| **Mobile Memory-Only Detail Sheet** | `calendar-event-detail.tsx:48-51`, `calendar-event-form.tsx:97-101` | Reads event strictly from in-memory React Query list cache; never calls `GET /api/calendar/events/:id` | Cold-start push/notification deep links render missing/empty state | `CAL-DEF-016` |
| **Mobile Realtime Sync & Push Deep Links** | `push-notifications.ts:843-885`, `reanimated-notifications-center.tsx:190-310` | No realtime calendar query invalidation; push deep links navigate to unmapped `/hr/calendar` (`[module].tsx`) or `/me/meetings` (`+not-found`) | Tapping calendar/meeting push notifications lands on broken screens | `CAL-DEF-016`, `CAL-DEF-019` |
