# MASTERHRMS Calendar Stage E — Sharing, Attendees & RSVP Report

**Date:** 2026-12-17  
**Files:** `mobile-app/app/sheets/calendar-event-form.tsx`, `mobile-app/app/sheets/calendar-event-detail.tsx`, `mobile-app/services/hrms-api.ts`

---

## 1. Recipient Selection & Canonical Identity

- Uses `GET /api/calendar/eligible-recipients?q=...` returning workspace `User.id` identities (`id`, `name`, `email`, `department`, `avatarUrl`).
- Supports live search input and incremental **Load More Members** pagination (`+25` per page — no 12-item cap).
- Renders readable names and emails (`s.recipientName || s.recipientEmail || s.recipientId`) instead of raw UUIDs.
- Supports toggling per-recipient access between **`View Only` (`'view'`)** and **`Can Edit` (`'edit'`)**. No unsupported global `"all"` sharing option exists.

## 2. Inline Detail Sharing, Revocation & RSVP

- **Owner / Editor Management in Details:** `calendar-event-detail.tsx` provides an inline **Share With Member** modal (`POST /api/calendar/events/:id/share`) and per-row **Revoke** confirmation (`DELETE /api/calendar/events/:id/share/:recipientId`), invalidating event lists and detail queries immediately.
- **Invited Attendee RSVP:** Active non-owner attendees see interactive **`Accept` (`accepted`)**, **`Maybe` (`tentative`)**, and **`Decline` (`declined`)** controls backed by `POST /api/calendar/events/:id/rsvp`.
- **Composite Guardrail:** Read-only synced domain events (`leave`, `holiday`, `birthday`, `anniversary`, `meeting`) hide Calendar mutation/share controls with an explanatory source banner.
