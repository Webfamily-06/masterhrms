-- Additive non-destructive migration for Microsoft Graph OAuth Mail lifecycle & persistent mailbox sync

ALTER TABLE "user_email_accounts"
  ADD COLUMN IF NOT EXISTS "auth_mode" VARCHAR(30) NOT NULL DEFAULT 'PASSWORD',
  ADD COLUMN IF NOT EXISTS "provider" VARCHAR(30),
  ADD COLUMN IF NOT EXISTS "authority" VARCHAR(128),
  ADD COLUMN IF NOT EXISTS "granted_scopes" TEXT,
  ADD COLUMN IF NOT EXISTS "external_subject_id" VARCHAR(128),
  ADD COLUMN IF NOT EXISTS "verified_mailbox_email" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "token_expires_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "last_synced_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "sync_cursor" TEXT,
  ADD COLUMN IF NOT EXISTS "last_error_code" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "last_error_detail" TEXT,
  ADD COLUMN IF NOT EXISTS "last_error_request_id" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "last_error_at" TIMESTAMP(3);

ALTER TABLE "user_email_accounts"
  ALTER COLUMN "incoming_protocol" TYPE VARCHAR(15);

CREATE TABLE IF NOT EXISTS "user_email_folders" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "user_id" VARCHAR(36) NOT NULL,
  "account_id" VARCHAR(36) NOT NULL,
  "remote_folder_id" VARCHAR(255) NOT NULL,
  "well_known_name" VARCHAR(64),
  "folder_key" VARCHAR(64) NOT NULL,
  "display_name" VARCHAR(255) NOT NULL,
  "unread_count" INTEGER NOT NULL DEFAULT 0,
  "total_count" INTEGER NOT NULL DEFAULT 0,
  "delta_link" TEXT,
  "last_synced_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "user_email_folders_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "user_email_folders_account_id_remote_folder_id_key"
  ON "user_email_folders"("account_id", "remote_folder_id");

CREATE INDEX IF NOT EXISTS "user_email_folders_tenant_id_user_id_account_id_idx"
  ON "user_email_folders"("tenant_id", "user_id", "account_id");

CREATE INDEX IF NOT EXISTS "user_email_folders_account_id_folder_key_idx"
  ON "user_email_folders"("account_id", "folder_key");

CREATE TABLE IF NOT EXISTS "user_email_messages" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "user_id" VARCHAR(36) NOT NULL,
  "account_id" VARCHAR(36) NOT NULL,
  "folder_id" VARCHAR(36),
  "folder_key" VARCHAR(64) NOT NULL,
  "external_message_id" VARCHAR(255) NOT NULL,
  "internet_message_id" VARCHAR(512),
  "conversation_id" VARCHAR(255),
  "subject" TEXT NOT NULL DEFAULT '(No Subject)',
  "from_name" VARCHAR(255),
  "from_address" VARCHAR(255),
  "from_formatted" VARCHAR(512) NOT NULL,
  "to_recipients" JSONB,
  "cc_recipients" JSONB,
  "received_at" TIMESTAMP(3),
  "sent_at" TIMESTAMP(3),
  "is_read" BOOLEAN NOT NULL DEFAULT true,
  "has_attachments" BOOLEAN NOT NULL DEFAULT false,
  "importance" VARCHAR(30),
  "snippet" TEXT,
  "body_text" TEXT,
  "body_html" TEXT,
  "is_deleted" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "user_email_messages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "user_email_messages_account_id_external_message_id_key"
  ON "user_email_messages"("account_id", "external_message_id");

CREATE INDEX IF NOT EXISTS "user_email_messages_tenant_id_user_id_account_id_folder_key_received_at_idx"
  ON "user_email_messages"("tenant_id", "user_id", "account_id", "folder_key", "received_at");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_email_folders_account_id_fkey') THEN
    ALTER TABLE "user_email_folders"
      ADD CONSTRAINT "user_email_folders_account_id_fkey"
      FOREIGN KEY ("account_id") REFERENCES "user_email_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_email_folders_user_id_fkey') THEN
    ALTER TABLE "user_email_folders"
      ADD CONSTRAINT "user_email_folders_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_email_folders_tenant_id_fkey') THEN
    ALTER TABLE "user_email_folders"
      ADD CONSTRAINT "user_email_folders_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_email_messages_account_id_fkey') THEN
    ALTER TABLE "user_email_messages"
      ADD CONSTRAINT "user_email_messages_account_id_fkey"
      FOREIGN KEY ("account_id") REFERENCES "user_email_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_email_messages_folder_id_fkey') THEN
    ALTER TABLE "user_email_messages"
      ADD CONSTRAINT "user_email_messages_folder_id_fkey"
      FOREIGN KEY ("folder_id") REFERENCES "user_email_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_email_messages_user_id_fkey') THEN
    ALTER TABLE "user_email_messages"
      ADD CONSTRAINT "user_email_messages_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_email_messages_tenant_id_fkey') THEN
    ALTER TABLE "user_email_messages"
      ADD CONSTRAINT "user_email_messages_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Repair legacy Microsoft OAuth metadata (no longer falsely present Microsoft Graph accounts as IMAP outlook.office365.com:993)
UPDATE "user_email_accounts"
SET
  "auth_mode" = 'MICROSOFT_GRAPH',
  "provider" = 'microsoft',
  "incoming_protocol" = 'GRAPH',
  "incoming_host" = 'graph.microsoft.com',
  "incoming_port" = 443,
  "incoming_security" = 'HTTPS',
  "smtp_host" = 'graph.microsoft.com',
  "smtp_port" = 443,
  "smtp_security" = 'HTTPS'
WHERE "status_message" ILIKE '%MICROSOFT OAuth%'
   OR "incoming_host" = 'outlook.office365.com';

-- Flag legacy #EXT# guest accounts without Exchange Online mailboxes as REAUTH_REQUIRED instead of falsely CONNECTED
UPDATE "user_email_accounts"
SET
  "status" = 'REAUTH_REQUIRED',
  "last_error_code" = 'MICROSOFT_EXT_GUEST_NO_MAILBOX',
  "last_error_detail" = 'Signed-in identity resolved as an Entra B2B external guest (#EXT#) with no Exchange Online mailbox (Graph returned 401 Unauthorized on /me/mailFolders). Disconnect and reconnect using the Microsoft common authority.',
  "status_message" = 'Re-authentication required: external guest (#EXT#) identity has no Exchange Online mailbox in the single-tenant directory.',
  "last_error_at" = CURRENT_TIMESTAMP
WHERE "auth_mode" = 'MICROSOFT_GRAPH'
  AND LOWER("email") LIKE '%#ext#@%'
  AND "status" = 'CONNECTED';
