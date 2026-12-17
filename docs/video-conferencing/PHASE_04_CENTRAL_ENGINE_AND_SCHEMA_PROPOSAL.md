# PHASE 4 & 12 — CENTRALIZED VIDEO CONFERENCING ENGINE & SCHEMA GOVERNANCE

## 1. Central Engine Service Architecture

Located under `server/src/services/video-conferencing/`:

- `types.ts`: Normalized provider contracts (`VideoProviderId`, `ProviderCapabilities`, `ProviderConnectionStatus`, `CanonicalVideoMeetingRecord`, `ExternalInvitationRecord`, `VideoConferenceError`, `VideoConferenceProviderAdapter`).
- `provider-registry.ts`: `VideoConferenceProviderRegistry` registering the 4 active adapters dynamically plus `FUTURE_VIDEO_PROVIDERS` (`jitsi-meet`, `whereby`, `livestorm`, `webex`, `goto-meeting`) and `VERIFIED_CONFERENCING_MODULE_ROUTES`.
- `conferencing-token.service.ts`: Encrypted OAuth token resolution/refresh (`encryptSecret` / `decryptSecret`), tenant disconnect, and delegate host management (`tenant_conferencing_hosts`).
- `conferencing-entitlement.service.ts`: Strict addon purchase/trial/override verification (`TenantAddon` + `Addon` status + `renewsAt`/`trialEndsAt` checks).
- `conferencing-rbac.service.ts`: Granular `meetings.*` permission evaluation (`Effective = (Role ∪ ALLOW) \ DENY`) with explicit DENY precedence and viewer sanitization (`hostUrl` stripped for unauthorized viewers).
- `conferencing-invitation.service.ts`: SMTP + RFC-5545 ICS invitation dispatcher (`MailerFactory` + `CalendarExportService.generateIcs`), internal notification dispatch (`NotificationService`), and public token RSVP support. **Security invariant:** `hostUrl` and internal notes are never sent to external guests.
- `conferencing-sync.service.ts`: Tenant-scoped persistence (`video_conference_meetings`), duplicate-submission idempotency lookup (`idempotencyKey`), retry queue (`video_conference_retry_queue`) with exponential backoff, and bidirectional `CalendarEvent` + realtime socket sync.
- `conferencing-webhook.service.ts`: Unified webhook normalization & event-ID deduplication delegating Zoom HMAC verification to `ZoomWebhookService`.
- `conferencing-audit.service.ts`: Redacted audit logging via `AuditService.logMutation` for all connect/disconnect, host, meeting CRUD, invite, RSVP, failure, and access-denied events.
- `conferencing-orchestrator.service.ts`: Single entry point consumed by Recruitment, HR Meetings, Projects, CRM, Helpdesk, Calendar, and Web/Mobile APIs (`server/src/routes/video-conferencing.routes.ts` mounted at `/api/video-conferencing` & `/api/v1/video-conferencing`).

---

## 2. Schema Governance & Proposed Additive Migration (Not Applied)

Per repository governance (`No Prisma schema modifications or migrations executed during this task`), all new normalized conferencing state is stored safely inside tenant-isolated `prisma.setting` stores (`video_conference_meetings`, `tenant_conferencing_hosts`, `video_conference_retry_queue`, `video_conference_webhook_logs`, `interview_meta`) with audit logging via `AuditLog`.

If authorized in a future release window, the following **additive** Prisma models can normalize those JSON stores into PostgreSQL tables with zero breaking changes:

```prisma
model VideoConferenceMeeting {
  id                String   @id @default(cuid())
  tenantId          String
  title             String
  sourceModule      String
  sourceRecordId    String?
  mode              String   // online | in_person | hybrid
  providerId        String?
  externalMeetingId String?
  joinUrl           String?
  hostUrlEncrypted  String?
  startIso          DateTime
  endIso            DateTime
  durationMinutes   Int
  timezone          String   @default("UTC")
  status            String   @default("scheduled")
  syncStatus        String   @default("synced")
  syncError         String?
  createdByUserId   String
  hostUserId        String?
  idempotencyKey    String?
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt

  invitations       VideoConferenceInvitation[]

  @@index([tenantId, sourceModule, sourceRecordId])
  @@unique([tenantId, idempotencyKey])
}

model VideoConferenceInvitation {
  id             String   @id @default(cuid())
  tenantId       String
  meetingId      String
  email          String
  name           String?
  role           String   @default("guest")
  rsvpToken      String   @unique
  deliveryStatus String   @default("pending") // pending | sent | failed | accepted | declined | cancelled
  rsvpStatus     String   @default("pending")
  sentAt         DateTime?
  respondedAt    DateTime?
  lastError      String?

  meeting        VideoConferenceMeeting @relation(fields: [meetingId], references: [id], onDelete: Cascade)

  @@index([tenantId, meetingId])
}
```
