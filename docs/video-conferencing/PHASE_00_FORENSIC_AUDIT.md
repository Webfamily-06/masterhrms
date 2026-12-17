# PHASE 0 — COMPLETE REPOSITORY FORENSIC AUDIT
**Project:** MasterHRMS Enterprise Video Conferencing Addon Ecosystem  
**Providers Audited:** Zoom Meeting, Google Meet, Zoho Meeting, Microsoft Teams  
**Date:** 2026-12-17  
**Mode:** Read-Only Discovery & Evidence Verification (Local Workspace)

---

## 1. Executive Audit Summary

The MasterHRMS repository already contains substantial partial infrastructure for video conferencing, OAuth credential storage, Zoom API CRUD + webhooks, unified catalog definitions, and HR/Employee Meeting models. However, forensic inspection identified critical architectural fragmentation, silent mock-link fallbacks on failure, missing cross-module wiring (especially Recruitment Interviews, HR Meetings, Projects, CRM, and Helpdesk), catalog slug/category mismatches, and rigid HR-only RBAC checks.

---

## 2. Backend Files & Services Inventory

| Component | Verified Path | Current Role | Audit Status |
|---|---|---|---|
| **OAuth Bridge** | `server/src/services/meeting-oauth-bridge.service.ts` | Manages `MEETING_ADDON_CATALOG`, addon entitlement checks, OAuth token retrieval/refresh, and `createLiveMeetingRoom()` for `zoom`, `google_meet`, `microsoft_teams`, `zoho_meeting`. | **CRITICAL BUG:** Lines 419, 435, 439, 443 wrap provider calls in `.catch(() => null)`, swallowing live API failures and hiding real errors from callers. |
| **Zoom API Service** | `server/src/services/zoom-meeting-api.service.ts` | Implements real Zoom OAuth + Server-to-Server OAuth token acquisition/refresh, `createZoomApiMeeting` (`POST /v2/users/me/meetings`), `updateZoomApiMeeting` (`PATCH /v2/meetings/:id`), `deleteZoomApiMeeting` (`DELETE /v2/meetings/:id`). | Working for OAuth + CRUD; lacks `getZoomApiMeeting`, multi-host user routing (`users/{email}` vs `me`), and webhook subscription health metadata. |
| **Zoom Webhook Service** | `server/src/services/zoom-webhook.service.ts` & `server/src/routes/zoom-webhook.routes.ts` | HMAC-SHA256 `x-zm-signature` verification, replay protection, and sync across `ZoomMeeting`, `Meeting`, `MeetingAttendee`, `MeetingMinute`, and `CalendarEvent`. | Production-quality foundation; isolated to Zoom and not yet connected to a shared multi-provider dispatcher or `JobCandidateInterview` sync. |
| **Booking Conferencing** | `server/src/services/booking-conferencing.service.ts` | Provisions meeting rooms for Chat Scheduled Meetings and Booking Conferencing via `BookingConferencingService.provisionMeetingRoom`. | **CRITICAL BUG:** Lines 1700-1747 fall back to generating deterministic/random **fake meeting URLs** (`https://zoom.us/j/...`, `https://meet.google.com/...`, etc., `isSimulated: true`) whenever `createLiveMeetingRoom()` returns `null`. |
| **Productivity OAuth** | `server/src/routes/tenant-productivity-oauth.routes.ts` | Tenant & User OAuth flows for `google-meet`, `microsoft-teams`, `zoho-meeting`, `zoom-meeting`, `/meetings/availability`, `/meetings/:provider/oauth/start`, `/meetings/provision`. | Solid multi-provider OAuth + AES-256 secret encryption infrastructure; needs unified disconnect/health/host selection integration with central engine. |
| **HR Meetings** | `server/src/services/meeting.service.ts`, `server/src/routes/hr-meetings.routes.ts` | Internal HR meetings (`MeetingRoom`, `MeetingType`, `Meeting`, `MeetingAttendee`, `MeetingMinute`, `MeetingActionItem`) + `/api/hr-meetings` & `/api/v1/hr-meetings`. | **BROKEN CONFERENCING:** `hr-meetings.routes.ts:891-894` hardcodes `/hr/chat/calls?meeting=...` and never invokes any external video provider. RBAC relies heavily on `actor.isAdminOrHrAdmin || actor.roles.includes("manager")` instead of flexible `meetings.*` permission overrides. |
| **HR Zoom Meetings** | `server/src/routes/hr-zoom-meetings.routes.ts` | Dedicated Zoom Meeting routes backed by `prisma.zoomMeeting`. | **CRITICAL BUG:** Lines 179-206 pre-generate a random `Math.random()` `zoomMeetingId` and fake `https://zoom.us/j/...` URL and fall back to saving the fake link if `ZoomMeetingApiService` returns `null`. |
| **Employee Meetings** | `server/src/routes/me-meetings.routes.ts` | `/api/me/meetings` — list employee's meetings, RSVP (`POST /:id/rsvp`), view/update action items. | Works for internal employees; does not aggregate linked interview/project/CRM meetings or external guest context. |
| **Recruitment Interviews** | `server/src/routes/hr-recruitment.routes.ts` (lines 1968-2220) | `JobCandidateInterview` CRUD + conflict check + scorecard/feedback (`interview_meta` in `Setting`). | **NO VIDEO ENGINE:** Stores free-text `meetingLink` only. Does not call conferencing providers on create/reschedule/cancel, does not manage external panelists, and does not send emails/ICS invitations. |
| **Other Modules** | `projects-workspace.routes.ts`, `crm.routes.ts`, `helpdesk.routes.ts`, `hr-training.routes.ts`, `hr-lifecycle.routes.ts`, `hr-performance.routes.ts` | Business domain APIs for Projects, CRM Leads/Deals/Contacts/Customers, Helpdesk Tickets, Training Sessions, Onboarding, Performance. | None currently integrate with centralized video conferencing or external guest invitation tracking. |
| **Catalog & Addons** | `server/src/seeds/canonical-133-addons.seed.ts`, `server/src/services/unified-catalog.service.ts`, `server/src/routes/addons.routes.ts`, `server/src/middleware/entitlements.ts` | Canonical addon catalog, purchase/trial lifecycle (`Addon`, `TenantAddon`), and module guards. | **MISMATCH:** `ADDON-020` (`google-meet`), `ADDON-022` (`zoom`), `ADDON-023` (`zoho`), `ADDON-024` (`microsoft-teams`) are miscategorized under `"Social Media"` with `status: "available"`, while `MeetingOAuthBridgeService` checks `zoho`/`zoho-meeting` and `zoom`/`zoom-meeting`. |
| **RBAC & Overrides** | `server/src/lib/hrm-permissions-catalog.ts`, `server/src/lib/permission-matcher.ts`, `server/src/middleware/auth.ts`, `server/src/middleware/hr-rbac.middleware.ts`, `server/src/routes/workspace.routes.ts` | Catalog defines permissions; `auth.ts` computes `effective = (rolePermissions ∪ ALLOW) \ DENY` with explicit DENY precedence! | `meetings` only has 4 actions (`manage`, `view`, `create`, `edit`), lacking granular `delete`, `manage_all`, `invite_external`, `manage_provider`, `manage_rooms`, `manage_attendees`, `cancel`, `reschedule`. |
| **Email & ICS** | `server/src/lib/email.ts`, `server/src/services/calendar-export.service.ts` | Shared SMTP/Mailer + RFC-5545 ICS generation (Stage A hardened). | Already supports attachments & RFC-5545 sanitization; ready to power external participant invitations without custom mail infrastructure. |

---

## 3. Frontend & Mobile UI Inventory

| Area | Verified File Paths | Current State |
|---|---|---|
| **Addon Marketplace** | `CMS/src/components/addons/tenant-addon-storefront.tsx`, `CMS/src/app/(workspace)/addons/[slug]/page.tsx`, `CMS/src/app/(workspace)/tenant/addon/page.tsx` | Generic storefront & detail view. Does not clearly separate **Purchase/Subscription State**, **Provider OAuth Connection State**, **Platform Readiness**, and **User Permission**; lacks module usage links & future integrations showcase. |
| **Meeting Selector** | `CMS/src/components/meetings/MeetingAddonSelector.tsx` | Displays the 4 providers for booking/conferencing; lacks unified host selector, live capability badges, external guest email controls, and reusable scheduler modal for Recruitment/Projects/CRM/Helpdesk. |
| **Super Integrations** | `CMS/src/components/super/integrations/PlatformIntegrationsStudio.tsx` | Already contains `prod-google-meet`, `prod-zoom-meeting`, `prod-zoho-meeting`, `prod-microsoft-teams` configuration panels & OAuth callback URLs. |
| **Recruitment Interviews** | `CMS/src/app/(workspace)/hr/recruitment/interviews/page.tsx`, `[id]/page.tsx` | Plain text `meetingLink` `<Input>`, `virtual` / `onsite` mode only (no `hybrid`), no provider selector, no host selector, no external interviewer emails, no email/ICS invite status. |
| **HR & Employee Meetings** | `CMS/src/app/(workspace)/hr/meetings/page.tsx`, `CMS/src/app/(workspace)/me/meetings/page.tsx` | Functional internal meeting views but disconnected from Google Meet/Teams/Zoho/Zoom engine & external guest invitations. |
| **Business Modules** | `CMS/src/components/projects-addon/projects-addon-workspace.tsx`, `CMS/src/app/(workspace)/crm/page.tsx`, `CMS/src/app/(workspace)/me/helpdesk/page.tsx`, `CMS/src/app/(workspace)/tenant/roles/page.tsx`, `CMS/src/components/roles/user-permission-overrides-panel.tsx` | Projects, CRM, and Helpdesk exist with active APIs; no embedded Video Meeting scheduler/linked meetings panel yet. Roles & User Override panels exist and render catalog permissions dynamically once seeded. |
| **Mobile App** | `mobile-app/app/apps/calendar.tsx`, `mobile-app/app/sheets/calendar-event-form.tsx`, `mobile-app/app/sheets/calendar-event-detail.tsx`, `mobile-app/services/hrms-api.ts` | Calendar & event sheets work; lack connected provider selector/availability check, meeting link launch/copy, RSVP/meeting badges, and dedicated mobile meetings view. |

---

## 4. Confirmed Provider OAuth Scopes & Strategy Decisions

1. **Zoom Meeting (`zoom`, alias `zoom-meeting`):**
   - **OAuth Strategy:** Zoom OAuth 2.0 (`meeting:write`, `meeting:read`, `user:read`) + optional tenant Server-to-Server OAuth.
   - **Lifecycle:** Real `POST /v2/users/{host}/meetings`, `GET /v2/meetings/{id}`, `PATCH /v2/meetings/{id}`, `DELETE /v2/meetings/{id}` + existing `ZoomWebhookService` HMAC verification.
2. **Google Meet (`google-meet`):**
   - **OAuth Strategy Decision:** Retain Google Calendar API v3 (`https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1` with `conferenceData.createRequest.conferenceSolutionKey.type = "hangoutsMeet"` and `calendar.events` / `calendar.readonly` scopes) as primary scheduling transport because Google Calendar v3 natively binds `conferenceData` join URIs (`hangoutLink`), event schedule updates (`PATCH`), cancellations (`DELETE`), and optional attendee synchronization in a single API call without requiring separate Google Meet REST v2 domain-wide `meetings.space.created` re-consent on existing tenant OAuth apps.
3. **Zoho Meeting (`zoho`, alias `zoho-meeting`):**
   - **OAuth Strategy:** Zoho Accounts multi-DC OAuth (`com`, `in`, `eu`, `com.au`, `jp`, `ca`) with `ZohoMeeting.meeting.ALL` / `ZohoMeeting.user.READ`.
   - **Lifecycle Upgrade Needed:** Add `getMeeting`, `updateMeeting`, and `cancelMeeting` against regional Zoho Meeting REST endpoints alongside verified `startTime` formatting (`MMM d, yyyy hh:mm a`), plus structured provider error propagation.
4. **Microsoft Teams (`microsoft-teams`):**
   - **OAuth Strategy:** Microsoft Identity v2.0 (`OnlineMeetings.ReadWrite`, `Calendars.ReadWrite`, `User.Read`, `offline_access`).
   - **Lifecycle Upgrade Needed:** Support `GET`, `PATCH`, `DELETE` on `https://graph.microsoft.com/v1.0/me/onlineMeetings/{id}` AND optional Graph Calendar event synchronization when external invitees/calendar updates are requested (plus honest capability declaration when app SMTP+ICS sends external guest emails).

---

## 5. Schema Strategy (Governance Compliant)

Per repository governance:
- **No `prisma db push` or schema mutations are executed in this phase.**
- Normalized relational metadata (canonical `VideoConferenceMeeting`, `ExternalParticipantInvitation`, `ConferencingWebhookEvent`, `ConferencingRetryJob`, `HostConnectionMetadata`) will be persisted safely inside tenant-isolated `prisma.setting` stores (matching the existing `interview_meta` & `tenant_productivity_oauth` architectural pattern) linked cleanly to `Meeting`, `JobCandidateInterview`, `CalendarEvent`, and `ZoomMeeting`, while `AuditService` logs every conferencing action.
- A proposed additive PostgreSQL/Prisma migration specification will be documented separately in `docs/video-conferencing/PHASE_04_CENTRAL_ENGINE_AND_SCHEMA_PROPOSAL.md` for future authorized execution.

---

## 6. Verified Module Routes for Marketplace Navigation

Verified directly in `CMS/src/app/(workspace)/` and `CMS/src/lib/navigation-registry.ts`:
- Recruitment Interviews: `/hr/recruitment/interviews`
- HR Meetings: `/hr/meetings`, `/hr/meetings/rooms`, `/hr/meetings/types`, `/hr/meetings/action-items`
- Employee Meetings: `/me/meetings`, `/me/meetings/action-items`
- Unified Calendar: `/hr/calendar`, `/me/calendar`
- Projects: `/projects`, `/project/[id]`, `/me/projects`
- CRM: `/crm`
- Helpdesk: `/me/helpdesk`
- Training: `/hr/training/sessions`
- Onboarding: `/hr/recruitment/onboarding`
- Performance: `/hr/performance/reviews`
- Roles & Permission Overrides: `/tenant/roles`
- Addon Marketplace: `/tenant/addon`, `/addons/[slug]`
