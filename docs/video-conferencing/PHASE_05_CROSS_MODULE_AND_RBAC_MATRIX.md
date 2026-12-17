# PHASE 5–11 — CROSS-MODULE WIRING, RBAC & EXTERNAL INVITATION SECURITY

## 1. Granular RBAC & User Permission Overrides (`server/src/lib/hrm-permissions-catalog.ts` & `permission-matcher.ts`)

Added symmetric resolution between standalone `meetings.<action>` codes and `hrm.meetings.<action>` codes:
- `meetings.view`
- `meetings.create`
- `meetings.edit`
- `meetings.reschedule`
- `meetings.cancel`
- `meetings.delete`
- `meetings.manage_all`
- `meetings.invite_external`
- `meetings.manage_attendees`
- `meetings.manage_rooms`
- `meetings.manage_provider`

**Precedence Rule Enforced (`Effective = (Role ∪ ALLOW) \ DENY`):**
- Non-HR employees (e.g., Recruiters, Project Leads, Sales Reps, Support Engineers) granted `meetings.create` + module access can schedule video meetings across their modules.
- Any user with an active `UserPermissionOverride` set to `DENY` (e.g., `DENY meetings.create` or `DENY meetings.invite_external`) is strictly blocked even if their role or `Tenant Admin` privileges would normally permit it.
- Explicit deny checks return `403` with `RBAC_EXPLICIT_DENY` or `RBAC_PERMISSION_DENIED`.

---

## 2. Priority Business Module Integrations

### A. Recruitment Online Interviews (`server/src/routes/hr-recruitment.routes.ts` & `CMS/src/app/(workspace)/hr/recruitment/interviews/page.tsx`)
- Supports **Online (`virtual`)**, **Hybrid (`hybrid`)**, and **In-Person (`onsite`)** interview formats.
- Recruiter/HR selects an entitled & OAuth-connected provider (`Zoom`, `Google Meet`, `Zoho Meeting`, `Microsoft Teams`), optional delegate host, internal interviewer panel, and external panelist emails.
- Provisions real external meeting room BEFORE creating/sending interview invitations — aborts loudly if provider fails (never emits fake links).
- Rescheduling (`PUT /interviews/:id`) or cancelling (`POST /interviews/:id/cancel`) updates the connected video provider and sends updated ICS notices.

### B. HR & Employee Meetings (`hr-meetings.routes.ts`, `me-meetings.routes.ts`, `CMS/src/app/(workspace)/hr/meetings/page.tsx`)
- Removed hardcoded `/hr/chat/calls?meeting=...` fallback URLs.
- Replaced HR-role-only write gates with `ConferencingRbacService` + explicit DENY enforcement.
- Added Format (`online`/`hybrid`/`in_person`), Video Provider selector, and External Guest invite support.
- `GET /api/me/meetings` now merges internal HR meetings (`prisma.meeting`) with authorized cross-module `CanonicalVideoMeetingRecord` entries where the employee is organizer, host, or participant.

### C. Projects Workspace (`projects-workspace.routes.ts` & `CMS/src/components/projects-addon/projects-addon-workspace.tsx`)
- Added `GET /api/projects/:projectId/meetings` & `POST /api/projects/:projectId/meetings`.
- Added **Video Meetings** tab inside `ProjectsAddonWorkspace` supporting Kickoff, Sprint Planning, Sprint Review, Stand-up, Client Review, and Retrospective meetings with external client attendees.

### D. CRM (`crm.routes.ts` & `CMS/src/app/(workspace)/crm/page.tsx`)
- Added `GET /api/crm/meetings` & `POST /api/crm/meetings` scoped cleanly to Leads, Deals, Contacts, or Customers.
- Added **Video Calls** tab in CRM UI (`discovery_call`, `product_demo`, `proposal_review`, `negotiation`).
- **Privacy Filter:** Guest invitations contain only public agenda/title and join URL — internal deal amounts, stages, and internal notes are stripped.

### E. Helpdesk Support (`helpdesk.routes.ts` & `CMS/src/app/(workspace)/me/helpdesk/page.tsx`)
- Added `GET /api/helpdesk/tickets/:id/meetings` & `POST /api/helpdesk/tickets/:id/meetings`.
- Added **Support Calls** tab in Helpdesk UI (`support_troubleshooting`, `escalation_review`).

### F. Mobile App (`mobile-app/`)
- Upgraded `mobile-app/services/hrms-api.ts` to read `/api/video-conferencing/marketplace`, schedule real rooms via `POST /api/video-conferencing/meetings`, list/cancel meetings via `/api/video-conferencing/meetings`.
- Upgraded `mobile-app/app/sheets/calendar-event-form.tsx` and `calendar-event-detail.tsx` to show honest entitlement/connection badges (`Ready`, `Locked`, `Connect in Web`), remove simulated-link messaging, and display provider-identified 44pt Join controls.
