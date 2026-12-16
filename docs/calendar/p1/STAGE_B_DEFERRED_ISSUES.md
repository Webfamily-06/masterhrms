# MasterHRMS Calendar P1 — Stage B Deferred Issues & Stage Boundary Log

**Date:** 2026-12-16  
**Scope:** Items intentionally excluded from Stage B to strictly honor the Stage B authorization gate and prevent scope creep into Stages C–F.

---

## 1. Deliberately Deferred to Stage C (Reminder Scheduler & Notification Delivery)

1. **`CalendarReminderScheduler` & `POST /api/calendar/reminders/process-due`:**
   - [calendar-reminder.scheduler.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/calendar-reminder.scheduler.ts) (`line 104`) and due-reminder processing routes remain untouched in Stage B and will be audited/hardened in **Stage C** (idempotency locks, multi-instance safety, failed email retry policy, timezone-accurate custom reminders, cancelled/deleted Todo cleanup).

## 2. Deliberately Deferred to Stage D (Web CMS Consumer Updates)

2. **Web UI Adoption of `GET /api/calendar/events/:id` & Enriched Share Metadata:**
   - Updating `CMS/` Unified Calendar components to consume `GET /api/calendar/events/:id` on deep-link open, render `shares[].recipientName` / `recipientAvatarUrl` badges directly, align React Query invalidation keys across modules, and subscribe to `calendar:synced` / `calendar:deleted` realtime events belongs to **Stage D**.

## 3. Deliberately Deferred to Stage E (Mobile Consumer Updates)

3. **Mobile App Calendar Feed Parity & Deep Linking:**
   - Updating `mobile-app/` Calendar screens/hooks to leverage enriched `GET /api/calendar/events/:id`, push deep-link cold starts, and unified cache refresh belongs to **Stage E**.

## 4. Non-Blocking Secondary Leave Approval Surface Discovered During Cross-Module Scan

4. **WhatsApp ESS Direct Leave Approval ([whatsapp-ess-engine.service.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/whatsapp-ess-engine.service.ts), line 240):**
   - `whatsapp-ess-engine.service.ts` directly calls `db.leaveRequest.update` when processing a `manager_approve` WhatsApp reply without invoking `LeaveService.syncApprovedLeaveToCalendar`. Since canonical `GET /api/calendar/events` and `CalendarService.getEvents` already project all `LeaveRequest` rows (`status: "approved"`), WhatsApp-approved leaves still appear accurately in Calendar feeds; wiring `LeaveService.syncApprovedLeaveToCalendar` + real-time push there can be folded cleanly into Stage C/follow-up hardening.
   - Administrative employee termination cascade ([employees.routes.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/employees.routes.ts), line 772) performs bulk `leaveRequest.updateMany` (`cancelled`); note `CalendarSyncService.deleteLinkedCalendarEvent` could optionally mirror cancelled leave cleanup if desired, though live `LeaveRequest` feed projection already filters out `cancelled` requests.
