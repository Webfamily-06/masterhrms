-- Additive non-destructive columns for Enterprise Mailbox sync pagination, avatars, starred state & attachments metadata

ALTER TABLE "user_email_accounts"
  ADD COLUMN IF NOT EXISTS "avatar_url" TEXT;

ALTER TABLE "user_email_folders"
  ADD COLUMN IF NOT EXISTS "remote_total_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "oldest_synced_uid" INTEGER,
  ADD COLUMN IF NOT EXISTS "next_page_token" TEXT;

ALTER TABLE "user_email_messages"
  ADD COLUMN IF NOT EXISTS "bcc_recipients" JSONB,
  ADD COLUMN IF NOT EXISTS "is_starred" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "attachment_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "attachments_json" JSONB,
  ADD COLUMN IF NOT EXISTS "external_uid" INTEGER;

CREATE INDEX IF NOT EXISTS "user_email_messages_tenant_user_acc_folder_del_rec_idx"
  ON "user_email_messages" ("tenant_id", "user_id", "account_id", "folder_key", "is_deleted", "received_at");
