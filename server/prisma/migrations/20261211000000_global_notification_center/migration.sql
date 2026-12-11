-- MasterHRMS Global Notification & Communication Center
-- Safe forward-only migration (does not touch existing tables)

CREATE TABLE IF NOT EXISTS "global_notifications" (
    "id" VARCHAR(36) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "short_description" VARCHAR(320),
    "message" TEXT NOT NULL,
    "category" VARCHAR(60) NOT NULL DEFAULT 'general_announcement',
    "custom_category" VARCHAR(80),
    "priority" VARCHAR(20) NOT NULL DEFAULT 'normal',
    "icon" VARCHAR(80),
    "image_url" VARCHAR(1000),
    "attachment_metadata" JSONB,
    "action_label" VARCHAR(80),
    "action_url" VARCHAR(1000),
    "audience_type" VARCHAR(40) NOT NULL DEFAULT 'global',
    "audience_config_json" JSONB,
    "channels_json" JSONB,
    "display_config_json" JSONB,
    "maintenance_json" JSONB,
    "is_recurring" BOOLEAN NOT NULL DEFAULT false,
    "recurrence_rule" VARCHAR(120),
    "template_id" VARCHAR(36),
    "status" VARCHAR(30) NOT NULL DEFAULT 'draft',
    "scheduled_at" TIMESTAMP(3),
    "published_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "target_tenant_count" INTEGER NOT NULL DEFAULT 0,
    "target_user_count" INTEGER NOT NULL DEFAULT 0,
    "delivered_count" INTEGER NOT NULL DEFAULT 0,
    "failed_count" INTEGER NOT NULL DEFAULT 0,
    "pending_count" INTEGER NOT NULL DEFAULT 0,
    "read_count" INTEGER NOT NULL DEFAULT 0,
    "acknowledged_count" INTEGER NOT NULL DEFAULT 0,
    "created_by" VARCHAR(36) NOT NULL,
    "created_by_email" VARCHAR(255),
    "tenant_scope_id" VARCHAR(36),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "global_notifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "global_notification_audiences" (
    "id" VARCHAR(36) NOT NULL,
    "notification_id" VARCHAR(36) NOT NULL,
    "target_type" VARCHAR(50) NOT NULL,
    "target_reference" VARCHAR(120),
    "tenant_scope" VARCHAR(36),
    "role_scope" VARCHAR(80),
    "department_scope" VARCHAR(36),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "global_notification_audiences_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "global_notification_recipients" (
    "id" VARCHAR(36) NOT NULL,
    "notification_id" VARCHAR(36) NOT NULL,
    "user_id" VARCHAR(36) NOT NULL,
    "tenant_id" VARCHAR(36) NOT NULL,
    "user_email" VARCHAR(255),
    "user_name" VARCHAR(200),
    "user_role" VARCHAR(80),
    "in_app_notification_id" VARCHAR(36),
    "delivery_status" VARCHAR(30) NOT NULL DEFAULT 'pending',
    "read_at" TIMESTAMP(3),
    "acknowledged_at" TIMESTAMP(3),
    "dismissed_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),
    "popup_shown_count" INTEGER NOT NULL DEFAULT 0,
    "last_popup_shown_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "global_notification_recipients_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "global_notification_deliveries" (
    "id" VARCHAR(36) NOT NULL,
    "notification_id" VARCHAR(36) NOT NULL,
    "recipient_id" VARCHAR(36) NOT NULL,
    "tenant_id" VARCHAR(36) NOT NULL,
    "user_id" VARCHAR(36) NOT NULL,
    "channel" VARCHAR(30) NOT NULL,
    "provider" VARCHAR(30) NOT NULL DEFAULT 'internal',
    "device_platform" VARCHAR(20),
    "provider_message_id" VARCHAR(255),
    "idempotency_key" VARCHAR(128) NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'queued',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 4,
    "next_retry_at" TIMESTAMP(3),
    "last_attempt_at" TIMESTAMP(3),
    "delivered_at" TIMESTAMP(3),
    "failure_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "global_notification_deliveries_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "global_notification_templates" (
    "id" VARCHAR(36) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "category" VARCHAR(60) NOT NULL DEFAULT 'general_announcement',
    "title" VARCHAR(200) NOT NULL,
    "short_description" VARCHAR(320),
    "message" TEXT NOT NULL,
    "default_image_url" VARCHAR(1000),
    "default_priority" VARCHAR(20) NOT NULL DEFAULT 'normal',
    "default_channels_json" JSONB,
    "default_popup_config_json" JSONB,
    "default_cta_label" VARCHAR(80),
    "default_cta_url" VARCHAR(1000),
    "language" VARCHAR(16) NOT NULL DEFAULT 'en',
    "status" VARCHAR(20) NOT NULL DEFAULT 'active',
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_by" VARCHAR(36),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "global_notification_templates_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "tenant_wishes_settings" (
    "id" VARCHAR(36) NOT NULL,
    "tenant_id" VARCHAR(36) NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "birthday_enabled" BOOLEAN NOT NULL DEFAULT true,
    "work_anniversary_enabled" BOOLEAN NOT NULL DEFAULT true,
    "festival_enabled" BOOLEAN NOT NULL DEFAULT true,
    "company_anniversary_enabled" BOOLEAN NOT NULL DEFAULT false,
    "company_founded_date" DATE,
    "audience_scope" VARCHAR(40) NOT NULL DEFAULT 'recipient_only',
    "send_time_utc" VARCHAR(10) NOT NULL DEFAULT '09:00',
    "channels_json" JSONB,
    "birthday_template_id" VARCHAR(36),
    "anniversary_template_id" VARCHAR(36),
    "festival_template_id" VARCHAR(36),
    "last_run_date" VARCHAR(20),
    "updated_by" VARCHAR(36),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_wishes_settings_pkey" PRIMARY KEY ("id")
);

-- Unique constraints
CREATE UNIQUE INDEX IF NOT EXISTS "global_notification_recipients_notification_id_user_id_tenant_id_key"
    ON "global_notification_recipients"("notification_id", "user_id", "tenant_id");

CREATE UNIQUE INDEX IF NOT EXISTS "global_notification_deliveries_idempotency_key_key"
    ON "global_notification_deliveries"("idempotency_key");

CREATE UNIQUE INDEX IF NOT EXISTS "tenant_wishes_settings_tenant_id_key"
    ON "tenant_wishes_settings"("tenant_id");

-- Query performance indexes
CREATE INDEX IF NOT EXISTS "global_notifications_status_scheduled_at_idx" ON "global_notifications"("status", "scheduled_at");
CREATE INDEX IF NOT EXISTS "global_notifications_status_expires_at_idx" ON "global_notifications"("status", "expires_at");
CREATE INDEX IF NOT EXISTS "global_notifications_category_status_idx" ON "global_notifications"("category", "status");
CREATE INDEX IF NOT EXISTS "global_notifications_priority_status_idx" ON "global_notifications"("priority", "status");
CREATE INDEX IF NOT EXISTS "global_notifications_tenant_scope_id_status_idx" ON "global_notifications"("tenant_scope_id", "status");
CREATE INDEX IF NOT EXISTS "global_notifications_created_at_idx" ON "global_notifications"("created_at");

CREATE INDEX IF NOT EXISTS "global_notification_audiences_notification_id_target_type_idx" ON "global_notification_audiences"("notification_id", "target_type");
CREATE INDEX IF NOT EXISTS "global_notification_audiences_tenant_scope_idx" ON "global_notification_audiences"("tenant_scope");

CREATE INDEX IF NOT EXISTS "global_notification_recipients_user_id_tenant_id_read_at_idx" ON "global_notification_recipients"("user_id", "tenant_id", "read_at");
CREATE INDEX IF NOT EXISTS "global_notification_recipients_user_id_tenant_id_dismissed_at_idx" ON "global_notification_recipients"("user_id", "tenant_id", "dismissed_at");
CREATE INDEX IF NOT EXISTS "global_notification_recipients_user_id_tenant_id_acknowledged_at_idx" ON "global_notification_recipients"("user_id", "tenant_id", "acknowledged_at");
CREATE INDEX IF NOT EXISTS "global_notification_recipients_notification_id_delivery_status_idx" ON "global_notification_recipients"("notification_id", "delivery_status");
CREATE INDEX IF NOT EXISTS "global_notification_recipients_tenant_id_created_at_idx" ON "global_notification_recipients"("tenant_id", "created_at");

CREATE INDEX IF NOT EXISTS "global_notification_deliveries_status_next_retry_at_idx" ON "global_notification_deliveries"("status", "next_retry_at");
CREATE INDEX IF NOT EXISTS "global_notification_deliveries_notification_id_channel_status_idx" ON "global_notification_deliveries"("notification_id", "channel", "status");
CREATE INDEX IF NOT EXISTS "global_notification_deliveries_recipient_id_channel_idx" ON "global_notification_deliveries"("recipient_id", "channel");
CREATE INDEX IF NOT EXISTS "global_notification_deliveries_tenant_id_created_at_idx" ON "global_notification_deliveries"("tenant_id", "created_at");

CREATE INDEX IF NOT EXISTS "global_notification_templates_category_status_idx" ON "global_notification_templates"("category", "status");
CREATE INDEX IF NOT EXISTS "global_notification_templates_language_status_idx" ON "global_notification_templates"("language", "status");

CREATE INDEX IF NOT EXISTS "tenant_wishes_settings_enabled_idx" ON "tenant_wishes_settings"("enabled");

-- Foreign keys (idempotent guard)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'global_notification_audiences_notification_id_fkey') THEN
        ALTER TABLE "global_notification_audiences"
            ADD CONSTRAINT "global_notification_audiences_notification_id_fkey"
            FOREIGN KEY ("notification_id") REFERENCES "global_notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'global_notification_recipients_notification_id_fkey') THEN
        ALTER TABLE "global_notification_recipients"
            ADD CONSTRAINT "global_notification_recipients_notification_id_fkey"
            FOREIGN KEY ("notification_id") REFERENCES "global_notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'global_notification_deliveries_notification_id_fkey') THEN
        ALTER TABLE "global_notification_deliveries"
            ADD CONSTRAINT "global_notification_deliveries_notification_id_fkey"
            FOREIGN KEY ("notification_id") REFERENCES "global_notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'global_notification_deliveries_recipient_id_fkey') THEN
        ALTER TABLE "global_notification_deliveries"
            ADD CONSTRAINT "global_notification_deliveries_recipient_id_fkey"
            FOREIGN KEY ("recipient_id") REFERENCES "global_notification_recipients"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
