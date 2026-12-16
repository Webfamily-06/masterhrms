-- Additive non-destructive DDL for full Enterprise Webmail capabilities
-- Zero drops, zero resets, strictly idempotent.

ALTER TABLE "user_email_accounts"
  ADD COLUMN IF NOT EXISTS "storage_used_bytes" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "storage_quota_bytes" BIGINT NOT NULL DEFAULT 16106127360,
  ADD COLUMN IF NOT EXISTS "ooo_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "ooo_subject" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "ooo_body" TEXT,
  ADD COLUMN IF NOT EXISTS "ooo_start_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "ooo_end_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "undo_send_seconds" INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS "sync_interval_minutes" INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS "blocked_senders_json" JSONB,
  ADD COLUMN IF NOT EXISTS "muted_threads_json" JSONB;

ALTER TABLE "user_email_messages"
  ADD COLUMN IF NOT EXISTS "is_important" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "is_draft" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "category" VARCHAR(30) NOT NULL DEFAULT 'primary',
  ADD COLUMN IF NOT EXISTS "snoozed_until" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "pre_snooze_folder_key" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "labels_json" JSONB,
  ADD COLUMN IF NOT EXISTS "raw_headers_text" TEXT;

CREATE INDEX IF NOT EXISTS "user_email_messages_snooze_idx"
  ON "user_email_messages" ("tenant_id", "user_id", "account_id", "snoozed_until");

CREATE INDEX IF NOT EXISTS "user_email_messages_conversation_idx"
  ON "user_email_messages" ("account_id", "conversation_id");

CREATE TABLE IF NOT EXISTS "user_email_labels" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "user_id" VARCHAR(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "account_id" VARCHAR(36) REFERENCES "user_email_accounts"("id") ON DELETE CASCADE,
  "name" VARCHAR(80) NOT NULL,
  "color" VARCHAR(32) NOT NULL DEFAULT '#6366f1',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "user_email_labels_tenant_user_idx" ON "user_email_labels" ("tenant_id", "user_id");

CREATE TABLE IF NOT EXISTS "user_email_rules" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "user_id" VARCHAR(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "account_id" VARCHAR(36) NOT NULL REFERENCES "user_email_accounts"("id") ON DELETE CASCADE,
  "name" VARCHAR(120) NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "priority" INTEGER NOT NULL DEFAULT 100,
  "conditions" JSONB NOT NULL,
  "actions" JSONB NOT NULL,
  "last_executed_at" TIMESTAMP(3),
  "match_count" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "user_email_rules_tenant_user_acc_active_idx" ON "user_email_rules" ("tenant_id", "user_id", "account_id", "is_active");

CREATE TABLE IF NOT EXISTS "user_email_signatures" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "user_id" VARCHAR(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "account_id" VARCHAR(36) NOT NULL REFERENCES "user_email_accounts"("id") ON DELETE CASCADE,
  "name" VARCHAR(120) NOT NULL,
  "html_body" TEXT NOT NULL,
  "is_default_new" BOOLEAN NOT NULL DEFAULT false,
  "is_default_reply" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "user_email_signatures_tenant_user_acc_idx" ON "user_email_signatures" ("tenant_id", "user_id", "account_id");

CREATE TABLE IF NOT EXISTS "user_email_templates" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "user_id" VARCHAR(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" VARCHAR(120) NOT NULL,
  "category" VARCHAR(60) NOT NULL DEFAULT 'General',
  "subject" VARCHAR(255) NOT NULL,
  "html_body" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "user_email_templates_tenant_user_idx" ON "user_email_templates" ("tenant_id", "user_id");

CREATE TABLE IF NOT EXISTS "user_email_contacts" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "user_id" VARCHAR(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" VARCHAR(160) NOT NULL,
  "email" VARCHAR(255) NOT NULL,
  "phone" VARCHAR(60),
  "company" VARCHAR(160),
  "job_title" VARCHAR(120),
  "group_name" VARCHAR(80),
  "notes" TEXT,
  "avatar_url" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_email_contacts_user_tenant_email_key" UNIQUE ("user_id", "tenant_id", "email")
);
CREATE INDEX IF NOT EXISTS "user_email_contacts_tenant_user_group_idx" ON "user_email_contacts" ("tenant_id", "user_id", "group_name");

CREATE TABLE IF NOT EXISTS "user_email_scheduled_sends" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "user_id" VARCHAR(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "account_id" VARCHAR(36) NOT NULL REFERENCES "user_email_accounts"("id") ON DELETE CASCADE,
  "status" VARCHAR(24) NOT NULL DEFAULT 'PENDING',
  "mode" VARCHAR(24) NOT NULL DEFAULT 'SCHEDULED',
  "scheduled_for" TIMESTAMP(3) NOT NULL,
  "payload_json" JSONB NOT NULL,
  "sent_message_id" VARCHAR(255),
  "error" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "user_email_scheduled_sends_status_sched_idx" ON "user_email_scheduled_sends" ("status", "scheduled_for");
CREATE INDEX IF NOT EXISTS "user_email_scheduled_sends_tenant_user_acc_idx" ON "user_email_scheduled_sends" ("tenant_id", "user_id", "account_id");

CREATE TABLE IF NOT EXISTS "user_email_entity_links" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "user_id" VARCHAR(36) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "account_id" VARCHAR(36) NOT NULL REFERENCES "user_email_accounts"("id") ON DELETE CASCADE,
  "external_message_id" VARCHAR(255) NOT NULL,
  "conversation_id" VARCHAR(255),
  "subject" TEXT,
  "entity_type" VARCHAR(32) NOT NULL,
  "entity_id" VARCHAR(64) NOT NULL,
  "entity_label" VARCHAR(255) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "user_email_entity_links_lookup_idx" ON "user_email_entity_links" ("tenant_id", "user_id", "account_id", "external_message_id");
