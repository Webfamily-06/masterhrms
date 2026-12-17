# MASTERHRMS Calendar Stage D — Sharing, Attendees & RSVP Report

**Date:** 2026-12-16  
**Primary Files:**
- `CMS/src/components/calendar/calendar-detail-modal.tsx`
- `CMS/src/components/calendar/calendar-event-modal.tsx`
- `CMS/src/components/calendar/organization-member-selector.tsx` (`384` LOC)
- `CMS/src/lib/calendar-helpers.ts` (`unwrapSharesResponse`)

---

## 1. Attendee & Recipient Identity Integrity

- Uses `GET /api/calendar/eligible-recipients?q=...` via `OrganizationMemberSelector`, returning canonical `User.id` identities along with human-readable display names, emails, and departments (never exposing raw UUIDs as primary labels or conflating `Employee.id` with `User.id`).
- Cross-tenant share attempts remain rejected by backend validation (`CROSS_TENANT_SHARING_FORBIDDEN`).
- No unsupported global `"all"` share target was added; organization-wide visibility uses the canonical `visibility: "organization"` field.

---

## 2. Sharing Workflows (Create, Edit, Details & Revoke)

- **During Creation:** Invitees can be attached with `"view"` (`View Only`) or `"edit"` (`Can Edit`) permissions (`sharedWith` array).
- **During Editing (New in Stage D):** `CalendarEventFormFields` renders `OrganizationMemberSelector` in Edit mode (`mode === "edit"`) as well as Create mode, closing the previous Stage D audit gap where attendees could only be managed post-save.
- **In Detail View:** `CalendarDetailModal` lists all invited attendees (`shares`), permission badges (`Can Edit` / `View Only`), RSVP status badges, inline `Share Event` controls (`POST /api/calendar/events/:id/share`), and per-recipient `Revoke` (`DELETE /api/calendar/events/:id/share/:recipientId`) restricted to authorized owners/admins (`isUserOwnerOrAdmin`).

---

## 3. Organizer View & RSVP Workflows

- **Organizer Metadata:** Displays resolved `organizerName`, `organizerEmail`, and avatar when present.
- **Interactive RSVP (`POST /api/calendar/events/:id/rsvp`):** Invited non-organizer attendees can respond `accepted`, `tentative`, or `declined` (plus backend support for `pending` and `rec-*` recurring instance materialization) directly inside `CalendarDetailModal`, `mail-utility-panel.tsx`, and `/me/meetings` (`POST /api/v1/me/meetings/:id/rsvp`).
- **ESS Security Hardening Verified (`server/src/services/meeting.service.ts`):** `MeetingService.respondRsvp` now verifies `tenantId`, active non-cancelled meeting status, valid RSVP enum (`pending | accepted | declined | tentative`), and existing meeting invitation before upserting `MeetingAttendee`.
