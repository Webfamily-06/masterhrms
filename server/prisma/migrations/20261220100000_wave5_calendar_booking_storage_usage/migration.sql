-- Wave 5: Authorized Prisma Schema Evolution — Relational Calendar Bookings, Recurring Series Cascade, Composite Calendar Indexes & Tenant Storage Usage Metering
-- Purely additive & idempotent PostgreSQL DDL (safe for both fresh databases and live production Supabase).

-- =============================================================================
-- 1. Wave 5.1 — Relational Booking & Availability Tables (booking_types, booking_appointments)
-- =============================================================================

CREATE TABLE IF NOT EXISTS "booking_types" (
  "id" VARCHAR(64) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "slug" VARCHAR(100) NOT NULL,
  "title" VARCHAR(255) NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "host_user_id" VARCHAR(64),
  "host_name" VARCHAR(255) NOT NULL,
  "host_email" VARCHAR(255) NOT NULL DEFAULT '',
  "timezone" VARCHAR(100) NOT NULL DEFAULT 'Asia/Kolkata',
  "duration_minutes" INTEGER NOT NULL DEFAULT 30,
  "buffer_before_minutes" INTEGER NOT NULL DEFAULT 0,
  "buffer_after_minutes" INTEGER NOT NULL DEFAULT 0,
  "max_bookings_per_day" INTEGER NOT NULL DEFAULT 0,
  "conference_provider" VARCHAR(50),
  "weekly_availability" JSONB NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_by" VARCHAR(64),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "booking_types_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "booking_types_tenant_id_slug_key"
  ON "booking_types"("tenant_id", "slug");

CREATE INDEX IF NOT EXISTS "booking_types_tenant_id_is_active_idx"
  ON "booking_types"("tenant_id", "is_active");

CREATE INDEX IF NOT EXISTS "booking_types_tenant_id_host_user_id_idx"
  ON "booking_types"("tenant_id", "host_user_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'booking_types_tenant_id_fkey'
  ) THEN
    ALTER TABLE "booking_types"
      ADD CONSTRAINT "booking_types_tenant_id_fkey"
      FOREIGN KEY ("tenant_id")
      REFERENCES "tenants"("id")
      ON DELETE CASCADE
      ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "booking_appointments" (
  "id" VARCHAR(64) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "booking_type_id" VARCHAR(64),
  "booking_type_slug" VARCHAR(100) NOT NULL,
  "booking_type_title" VARCHAR(255) NOT NULL,
  "host_user_id" VARCHAR(64) NOT NULL,
  "linked_event_id" VARCHAR(36),
  "date_ymd" VARCHAR(10) NOT NULL,
  "start_time" VARCHAR(5) NOT NULL,
  "end_time" VARCHAR(5) NOT NULL,
  "start_date" TIMESTAMP(3) NOT NULL,
  "end_date" TIMESTAMP(3) NOT NULL,
  "timezone" VARCHAR(100) NOT NULL DEFAULT 'Asia/Kolkata',
  "duration_minutes" INTEGER NOT NULL DEFAULT 30,
  "buffer_before_minutes" INTEGER NOT NULL DEFAULT 0,
  "buffer_after_minutes" INTEGER NOT NULL DEFAULT 0,
  "invitee_name" VARCHAR(255) NOT NULL,
  "invitee_email" VARCHAR(255) NOT NULL,
  "notes" TEXT NOT NULL DEFAULT '',
  "status" VARCHAR(30) NOT NULL DEFAULT 'confirmed',
  "conference_provider" VARCHAR(50),
  "join_url" VARCHAR(1000),
  "room_code" VARCHAR(100),
  "passcode" VARCHAR(64),
  "cancel_token_hash" VARCHAR(128) NOT NULL,
  "cancelled_at" TIMESTAMP(3),
  "cancellation_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "booking_appointments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "booking_appointments_tenant_id_host_user_id_start_date_idx"
  ON "booking_appointments"("tenant_id", "host_user_id", "start_date");

CREATE INDEX IF NOT EXISTS "booking_appointments_tenant_id_booking_type_id_date_ymd_sta_idx"
  ON "booking_appointments"("tenant_id", "booking_type_id", "date_ymd", "status");

CREATE INDEX IF NOT EXISTS "booking_appointments_tenant_id_status_start_date_idx"
  ON "booking_appointments"("tenant_id", "status", "start_date");

CREATE INDEX IF NOT EXISTS "booking_appointments_tenant_id_cancel_token_hash_idx"
  ON "booking_appointments"("tenant_id", "cancel_token_hash");

CREATE INDEX IF NOT EXISTS "booking_appointments_linked_event_id_idx"
  ON "booking_appointments"("linked_event_id");

-- PostgreSQL partial unique index: enforces active slot uniqueness at DB level while allowing cancelled slots to be rebooked
CREATE UNIQUE INDEX IF NOT EXISTS "booking_appointments_active_slot_unique_idx"
  ON "booking_appointments"("tenant_id", "host_user_id", "start_date")
  WHERE "status" IN ('confirmed', 'pending');

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'booking_appointments_tenant_id_fkey'
  ) THEN
    ALTER TABLE "booking_appointments"
      ADD CONSTRAINT "booking_appointments_tenant_id_fkey"
      FOREIGN KEY ("tenant_id")
      REFERENCES "tenants"("id")
      ON DELETE CASCADE
      ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'booking_appointments_booking_type_id_fkey'
  ) THEN
    ALTER TABLE "booking_appointments"
      ADD CONSTRAINT "booking_appointments_booking_type_id_fkey"
      FOREIGN KEY ("booking_type_id")
      REFERENCES "booking_types"("id")
      ON DELETE SET NULL
      ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'booking_appointments_linked_event_id_fkey'
  ) THEN
    ALTER TABLE "booking_appointments"
      ADD CONSTRAINT "booking_appointments_linked_event_id_fkey"
      FOREIGN KEY ("linked_event_id")
      REFERENCES "calendar_events"("id")
      ON DELETE SET NULL
      ON UPDATE CASCADE;
  END IF;
END $$;

-- =============================================================================
-- 2. Wave 5.2 — CalendarEvent.recurring_series_id Self-Referential FK (ON DELETE CASCADE)
-- =============================================================================

-- Safely nullify any dangling orphan recurring_series_id references before enforcing FK
UPDATE "calendar_events" ce
SET "recurring_series_id" = NULL
WHERE ce."recurring_series_id" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "calendar_events" parent WHERE parent."id" = ce."recurring_series_id"
  );

-- Safely nullify any corrupted self-referencing rows
UPDATE "calendar_events"
SET "recurring_series_id" = NULL
WHERE "recurring_series_id" = "id";

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'calendar_events_recurring_series_id_fkey'
  ) THEN
    ALTER TABLE "calendar_events"
      ADD CONSTRAINT "calendar_events_recurring_series_id_fkey"
      FOREIGN KEY ("recurring_series_id")
      REFERENCES "calendar_events"("id")
      ON DELETE CASCADE
      ON UPDATE CASCADE;
  END IF;
END $$;

-- =============================================================================
-- 3. Wave 5.3 — Composite Calendar Query Indexes
-- =============================================================================

CREATE INDEX IF NOT EXISTS "calendar_events_tenant_id_start_date_end_date_idx"
  ON "calendar_events"("tenant_id", "start_date", "end_date");

CREATE INDEX IF NOT EXISTS "calendar_events_tenant_id_recurring_series_id_original_star_idx"
  ON "calendar_events"("tenant_id", "recurring_series_id", "original_start_time");

CREATE INDEX IF NOT EXISTS "calendar_events_tenant_id_room_id_start_date_end_date_idx"
  ON "calendar_events"("tenant_id", "room_id", "start_date", "end_date");

CREATE INDEX IF NOT EXISTS "calendar_event_shares_recipient_id_permission_idx"
  ON "calendar_event_shares"("recipient_id", "permission");

CREATE INDEX IF NOT EXISTS "calendar_event_shares_recipient_id_event_id_idx"
  ON "calendar_event_shares"("recipient_id", "event_id");

-- =============================================================================
-- 4. Wave 5.4 — Real Tenant Storage Quota Metering (tenant_usages)
-- =============================================================================

CREATE TABLE IF NOT EXISTS "tenant_usages" (
  "id" VARCHAR(36) NOT NULL,
  "tenant_id" VARCHAR(36) NOT NULL,
  "storage_bytes" BIGINT NOT NULL DEFAULT 0,
  "storage_mb" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "file_count" INTEGER NOT NULL DEFAULT 0,
  "measured_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "tenant_usages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "tenant_usages_tenant_id_key"
  ON "tenant_usages"("tenant_id");

CREATE INDEX IF NOT EXISTS "tenant_usages_measured_at_idx"
  ON "tenant_usages"("measured_at");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'tenant_usages_tenant_id_fkey'
  ) THEN
    ALTER TABLE "tenant_usages"
      ADD CONSTRAINT "tenant_usages_tenant_id_fkey"
      FOREIGN KEY ("tenant_id")
      REFERENCES "tenants"("id")
      ON DELETE CASCADE
      ON UPDATE CASCADE;
  END IF;
END $$;
