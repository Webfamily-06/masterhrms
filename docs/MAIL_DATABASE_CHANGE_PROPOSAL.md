# MASTERHRMS — Mail Database Change Proposal

**Date:** 2026-12-17
**Status:** PROPOSAL ONLY — **no schema change, no migration, and no `prisma db push`/`migrate` was executed.**
**Decision needed:** approve/reject the Phase 2 normalized models below.

## 1. As-built (no-migration) storage

The hybrid mail implementation is fully functional on existing models:

| Need | Existing storage | Notes |
|---|---|---|
| Tenant default sender, display name, Reply-To, signature, daily quota | `Setting` (scope `TENANT`, group `mail`, key `mail.tenant_settings`, JSON) | Registered in `SETTINGS_REGISTRY`; validated on write; audited via `SettingAudit` + `AuditService` |
| Module routing | `Setting` key `mail.module_routing` (JSON) | `{ module: SenderRef }` |
| Shared mailboxes | `Setting` key `mail.shared_mailboxes` (JSON array) | References `UserEmailAccount.id`; explicit user/role authorization |
| User sender preferences | `Setting` (scope `USER`, group `mail`, key `mail.user_preferences`, JSON) | `{ defaultSenderId, moduleSenders }` |
| Delivery records + attempts + retry | `OutboxEvent` (`entityType = "MAIL_DELIVERY"`) | `eventId` (unique) for idempotency, `status`, `retryCount`, `error`, `payload` JSON, timestamps |
| Mailbox connections / credentials | `UserEmailAccount` + `UserEmailFolder/Message/...` | Existing, unchanged |
| Tenant templates | `TenantMailTemplate` (+ CMS pages / registry) | Existing, unchanged |

Why this is safe:
- `Setting` is already a tenant-isolated scoped model (`SCOPED_TENANT_MODELS`); `OutboxEvent` and `UserEmailAccount` are direct tenant models (`DIRECT_TENANT_MODELS`).
- No new model classification is required; tenant isolation extension already covers these models.
- No data migration needed; settings default to `null` and resolve via code defaults.

Limitations of the JSON/outbox approach:
- `mail.module_routing`, `mail.shared_mailboxes`, `mail.user_preferences` are not independently queryable/joins; fine for small admin-configured maps.
- `OutboxEvent` payload grows with delivery metadata (bounded body ≤ 200k chars) and is not indexed for queries by recipient/module (queries filter `tenantId + entityType` and map in memory for module filter).
- Retry is only possible when the message body was retained (attachments not stored).
- Shared mailbox user references are not FK-validated.

## 2. Proposed normalized models (future, needs approval)

Conceptual names aligned with the spec; concrete naming to follow existing Prisma conventions:

```prisma
model TenantMailSettings {
  id              String   @id @default(uuid()) @db.VarChar(36)
  tenantId        String   @unique @map("tenant_id") @db.VarChar(36)
  defaultSender   Json?    @map("default_sender") // SenderRef
  fromDisplayName String?  @map("from_display_name") @db.VarChar(120)
  replyTo         String?  @map("reply_to") @db.VarChar(320)
  signatureHtml   String?  @map("signature_html") @db.Text
  dailyQuota      Int?     @map("daily_quota")
  updatedBy       String?  @map("updated_by") @db.VarChar(36)
  createdAt       DateTime @default(now()) @map("created_at")
  updatedAt       DateTime @updatedAt @map("updated_at")
  tenant          Tenant   @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  @@map("tenant_mail_settings")
}

model ModuleMailRouting {
  id        String   @id @default(uuid()) @db.VarChar(36)
  tenantId  String   @map("tenant_id") @db.VarChar(36)
  module    String   @db.VarChar(60)
  senderRef Json     @map("sender_ref")
  updatedAt DateTime @updatedAt @map("updated_at")
  tenant    Tenant   @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  @@unique([tenantId, module])
  @@map("module_mail_routing")
}

model MailboxIdentity {
  id             String   @id @default(uuid()) @db.VarChar(36)
  tenantId       String   @map("tenant_id") @db.VarChar(36)
  accountId      String   @map("account_id") @db.VarChar(36) // UserEmailAccount.id
  email          String   @db.VarChar(255)
  displayName    String?  @map("display_name") @db.VarChar(120)
  isShared       Boolean  @default(false) @map("is_shared")
  createdAt      DateTime @default(now()) @map("created_at")
  @unique([tenantId, accountId])
  @@index([tenantId, email])
  @@map("mailbox_identities")
}

model MailboxAccess {
  id              String   @id @default(uuid()) @db.VarChar(36)
  tenantId        String   @map("tenant_id") @db.VarChar(36)
  mailboxId       String   @map("mailbox_id") @db.VarChar(36) // MailboxIdentity.id
  userId          String?  @map("user_id") @db.VarChar(36)
  roleKey         String?  @map("role_key") @db.VarChar(80)
  permissionLevel String   @default("send") @map("permission_level") @db.VarChar(20) // send | read | manage
  createdAt       DateTime @default(now()) @map("created_at")
  @@index([tenantId, mailboxId])
  @@map("mailbox_access")
}

model UserMailPreferences {
  id              String   @id @default(uuid()) @db.VarChar(36)
  tenantId        String   @map("tenant_id") @db.VarChar(36)
  userId          String   @unique @map("user_id") @db.VarChar(36)
  defaultSenderId String?  @map("default_sender_id") @db.VarChar(80)
  moduleSenders   Json?    @map("module_senders")
  updatedAt       DateTime @updatedAt @map("updated_at")
  @@map("user_mail_preferences")
}

model MailDelivery {
  id                String    @id @default(uuid()) @db.VarChar(36)
  tenantId          String    @map("tenant_id") @db.VarChar(36)
  userId            String?   @map("user_id") @db.VarChar(36)
  classification    String    @db.VarChar(20) // transactional | business
  sourceModule      String    @map("source_module") @db.VarChar(60)
  sourceResourceId  String?   @map("source_resource_id") @db.VarChar(64)
  senderId          String?   @map("sender_id") @db.VarChar(80)
  senderKind        String?   @map("sender_kind") @db.VarChar(20)
  senderEmail       String?   @map("sender_email") @db.VarChar(320)
  senderSource      String?   @map("sender_source") @db.VarChar(40)
  requestedSenderId String?   @map("requested_sender_id") @db.VarChar(80)
  fallbackApplied   Boolean   @default(false) @map("fallback_applied")
  warning           String?
  recipientsTo      Json      @map("recipients_to")
  recipientsCc      Json?     @map("recipients_cc")
  recipientsBcc     Json?     @map("recipients_bcc")
  subject           String    @db.VarChar(300)
  provider          String?   @db.VarChar(40)
  providerMessageId String?   @map("provider_message_id") @db.VarChar(255)
  status            String    @default("PENDING") @db.VarChar(20) // PENDING | SENT | FAILED
  error             String?
  retryCount        Int       @default(0) @map("retry_count")
  idempotencyKey    String?   @map("idempotency_key") @db.VarChar(120)
  createdAt         DateTime  @default(now()) @map("created_at")
  processedAt       DateTime? @map("processed_at")
  @@unique([tenantId, idempotencyKey])
  @@index([tenantId, status, createdAt])
  @@index([tenantId, sourceModule, createdAt])
  @@index([tenantId, userId, createdAt])
  @@map("mail_deliveries")
}

model MailDeliveryAttempt {
  id             String   @id @default(uuid()) @db.VarChar(36)
  deliveryId     String   @map("delivery_id") @db.VarChar(36)
  tenantId       String   @map("tenant_id") @db.VarChar(36)
  attemptNumber  Int      @map("attempt_number")
  provider       String?  @db.VarChar(40)
  status         String   @db.VarChar(20) // SENT | FAILED
  error          String?
  providerMessageId String? @map("provider_message_id") @db.VarChar(255)
  createdAt      DateTime @default(now()) @map("created_at")
  delivery       MailDelivery @relation(fields: [deliveryId], references: [id], onDelete: Cascade)
  @@index([deliveryId])
  @@map("mail_delivery_attempts")
}

model MailTemplate {
  // Could unify TenantMailTemplate + CMS templates; requires migration plan
}
```

`MailAttachmentReference` is intentionally **not** proposed as a new table initially: attachments are transient Buffers and are not persisted by the engine (only `attachmentMeta` — filename/size/contentType — is stored in delivery payload).

## 3. Tenant isolation review (required before implementation)

If approved, each model must be classified in `server/src/config/tenant-models.config.ts`:
- `TenantMailSettings`, `ModuleMailRouting`, `MailboxIdentity`, `MailboxAccess`, `UserMailPreferences`, `MailDelivery`, `MailDeliveryAttempt` → direct tenant models (`tenantId`) or child-dependent (`MailDeliveryAttempt` → parent `MailDelivery`) — must pass `validateTenantModelClassifications()` startup check.
- Indexes above assume tenant scoping; access via dynamic Prisma proxy under `resolveTenantContext`.

## 4. Backward compatibility & migration strategy (proposal)

1. Deploy code that reads/writes new tables **in addition to** `Setting`/`OutboxEvent` (dual-write/backfill).
2. Backfill job per tenant: read `Setting` group `mail` keys → insert normalized rows; read `OutboxEvent` (`MAIL_DELIVERY`) → insert `MailDelivery` (+ attempts).
3. Switch reads to new tables; keep `Setting` fallback for one release.
4. Drop legacy JSON writes; keep outbox rows untouched (other outbox features use `OutboxEvent`).

## 5. Rollback strategy (proposal)

- Additive tables only; no existing columns changed.
- Feature flag / dual-read fallback to `Setting` + `OutboxEvent`.
- Rollback = revert application reads to Settings/OutboxEvent; no data loss to existing tables. Backfilled tables may remain unused.

## 6. Conclusion

**Not required for current implementation.** Current design reuses existing schema with no migration. Normalized models are recommended when delivery volume/querying/auditing needs outgrow JSON storage — requires explicit approval before any schema change.
