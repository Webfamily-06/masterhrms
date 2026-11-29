-- Wave 1 (A5) WhatsApp ESS Bot + Wave 2 (A6) Employee Engagement Suite
-- Purely additive & idempotent PostgreSQL migration.

CREATE TABLE IF NOT EXISTS "whatsapp_bot_configs" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL UNIQUE REFERENCES "tenants"("id") ON DELETE CASCADE,
  "provider" VARCHAR(50) NOT NULL DEFAULT 'sandbox_whatsapp_v1',
  "phone_number_id" VARCHAR(120),
  "business_account_id" VARCHAR(120),
  "verify_token" VARCHAR(120) NOT NULL DEFAULT 'masterhrms-wa-verify',
  "display_phone" VARCHAR(40),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "enabled_intents_json" JSONB,
  "welcome_message" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "whatsapp_bot_message_logs" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) REFERENCES "employees"("id") ON DELETE SET NULL,
  "from_phone" VARCHAR(50) NOT NULL,
  "direction" VARCHAR(20) NOT NULL DEFAULT 'inbound',
  "raw_message" TEXT NOT NULL,
  "parsed_intent" VARCHAR(60) NOT NULL,
  "execution_status" VARCHAR(30) NOT NULL DEFAULT 'processed',
  "reply_text" TEXT NOT NULL,
  "linked_entity_type" VARCHAR(50),
  "linked_entity_id" VARCHAR(36),
  "channel" VARCHAR(30) NOT NULL DEFAULT 'sandbox',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_wa_logs_tenant_created" ON "whatsapp_bot_message_logs"("tenant_id", "created_at");
CREATE INDEX IF NOT EXISTS "idx_wa_logs_tenant_emp" ON "whatsapp_bot_message_logs"("tenant_id", "employee_id");
CREATE INDEX IF NOT EXISTS "idx_wa_logs_tenant_intent" ON "whatsapp_bot_message_logs"("tenant_id", "parsed_intent");

CREATE TABLE IF NOT EXISTS "engagement_surveys" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "title" VARCHAR(180) NOT NULL,
  "description" TEXT,
  "survey_type" VARCHAR(40) NOT NULL DEFAULT 'enps',
  "is_anonymous" BOOLEAN NOT NULL DEFAULT true,
  "min_anonymity_count" INTEGER NOT NULL DEFAULT 3,
  "status" VARCHAR(30) NOT NULL DEFAULT 'active',
  "questions_json" JSONB NOT NULL,
  "starts_at" TIMESTAMP(3),
  "ends_at" TIMESTAMP(3),
  "created_by" VARCHAR(150),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_eng_surveys_tenant_status" ON "engagement_surveys"("tenant_id", "status");

CREATE TABLE IF NOT EXISTS "engagement_survey_responses" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "survey_id" VARCHAR(36) NOT NULL REFERENCES "engagement_surveys"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) REFERENCES "employees"("id") ON DELETE SET NULL,
  "department_id" VARCHAR(36) REFERENCES "departments"("id") ON DELETE SET NULL,
  "enps_score" INTEGER,
  "sentiment_score" DOUBLE PRECISION,
  "answers_json" JSONB NOT NULL,
  "comment" TEXT,
  "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "uq_eng_survey_response_emp" UNIQUE ("survey_id", "employee_id")
);

CREATE INDEX IF NOT EXISTS "idx_eng_resp_tenant_survey" ON "engagement_survey_responses"("tenant_id", "survey_id");
CREATE INDEX IF NOT EXISTS "idx_eng_resp_tenant_dept" ON "engagement_survey_responses"("tenant_id", "department_id");

CREATE TABLE IF NOT EXISTS "engagement_polls" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "question" VARCHAR(255) NOT NULL,
  "options_json" JSONB NOT NULL,
  "is_anonymous" BOOLEAN NOT NULL DEFAULT true,
  "status" VARCHAR(30) NOT NULL DEFAULT 'active',
  "expires_at" TIMESTAMP(3),
  "created_by" VARCHAR(150),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_eng_polls_tenant_status" ON "engagement_polls"("tenant_id", "status");

CREATE TABLE IF NOT EXISTS "engagement_poll_votes" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "poll_id" VARCHAR(36) NOT NULL REFERENCES "engagement_polls"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "option_id" VARCHAR(60) NOT NULL,
  "voted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "uq_eng_poll_vote_emp" UNIQUE ("poll_id", "employee_id")
);

CREATE INDEX IF NOT EXISTS "idx_eng_poll_votes_tenant_poll" ON "engagement_poll_votes"("tenant_id", "poll_id");

CREATE TABLE IF NOT EXISTS "social_wall_posts" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "author_employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "post_type" VARCHAR(30) NOT NULL DEFAULT 'update',
  "content" TEXT NOT NULL,
  "tags_json" JSONB,
  "likes_count" INTEGER NOT NULL DEFAULT 0,
  "liked_by_json" JSONB,
  "is_pinned" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_social_wall_tenant_created" ON "social_wall_posts"("tenant_id", "created_at");

CREATE TABLE IF NOT EXISTS "peer_kudos_transactions" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "from_employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "to_employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "points" INTEGER NOT NULL DEFAULT 25,
  "core_value" VARCHAR(60) NOT NULL DEFAULT 'Teamwork',
  "message" TEXT NOT NULL,
  "is_public" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_kudos_tenant_to" ON "peer_kudos_transactions"("tenant_id", "to_employee_id");
CREATE INDEX IF NOT EXISTS "idx_kudos_tenant_from_created" ON "peer_kudos_transactions"("tenant_id", "from_employee_id", "created_at");

CREATE TABLE IF NOT EXISTS "reward_catalog_items" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "title" VARCHAR(160) NOT NULL,
  "description" TEXT,
  "category" VARCHAR(40) NOT NULL DEFAULT 'voucher',
  "points_cost" INTEGER NOT NULL,
  "stock_count" INTEGER,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_reward_catalog_tenant_active" ON "reward_catalog_items"("tenant_id", "is_active");

CREATE TABLE IF NOT EXISTS "reward_redemptions" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "reward_item_id" VARCHAR(36) NOT NULL REFERENCES "reward_catalog_items"("id") ON DELETE CASCADE,
  "points_spent" INTEGER NOT NULL,
  "status" VARCHAR(30) NOT NULL DEFAULT 'requested',
  "fulfillment_code" VARCHAR(120),
  "fulfilled_by" VARCHAR(150),
  "fulfilled_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_reward_redemptions_tenant_emp" ON "reward_redemptions"("tenant_id", "employee_id");
CREATE INDEX IF NOT EXISTS "idx_reward_redemptions_tenant_status" ON "reward_redemptions"("tenant_id", "status");
