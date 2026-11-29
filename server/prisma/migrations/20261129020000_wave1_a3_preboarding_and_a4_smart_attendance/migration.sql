-- Wave 1 (A3 & A4): Enterprise Pre-boarding/KYC/BGV + Smart Attendance (Selfie, Geofence, Field Force, Kiosk)
-- Purely additive & idempotent PostgreSQL migration (safe for live Supabase DB).

CREATE TABLE IF NOT EXISTS "preboarding_cases" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "candidate_id" VARCHAR(36),
  "offer_id" VARCHAR(36),
  "onboarding_id" VARCHAR(36),
  "converted_employee_id" VARCHAR(36),
  "portal_token" VARCHAR(96) NOT NULL UNIQUE,
  "token_expires_at" TIMESTAMP(3),
  "candidate_name" VARCHAR(180) NOT NULL,
  "candidate_email" VARCHAR(255) NOT NULL,
  "candidate_phone" VARCHAR(50),
  "designation_title" VARCHAR(150),
  "department_id" VARCHAR(36) REFERENCES "departments"("id") ON DELETE SET NULL,
  "branch_id" VARCHAR(36) REFERENCES "branches"("id") ON DELETE SET NULL,
  "employment_type" VARCHAR(30) NOT NULL DEFAULT 'full_time',
  "joining_date" DATE NOT NULL,
  "annual_ctc" DECIMAL(12,2),
  "status" VARCHAR(40) NOT NULL DEFAULT 'invited',
  "progress_pct" INTEGER NOT NULL DEFAULT 0,
  "personal_details_json" JSONB,
  "kyc_profile_json" JSONB,
  "appointment_letter_number" VARCHAR(80),
  "appointment_letter_html" TEXT,
  "appointment_letter_id" VARCHAR(36),
  "esign_status" VARCHAR(30) NOT NULL DEFAULT 'pending',
  "esign_signed_at" TIMESTAMP(3),
  "esign_provider" VARCHAR(50),
  "esign_ip" VARCHAR(100),
  "bgv_vendor" VARCHAR(50),
  "bgv_order_ref" VARCHAR(100),
  "bgv_status" VARCHAR(40) NOT NULL DEFAULT 'not_ordered',
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_preboarding_cases_tenant_status" ON "preboarding_cases"("tenant_id", "status");
CREATE INDEX IF NOT EXISTS "idx_preboarding_cases_tenant_joining" ON "preboarding_cases"("tenant_id", "joining_date");
CREATE INDEX IF NOT EXISTS "idx_preboarding_cases_candidate" ON "preboarding_cases"("candidate_id");
CREATE INDEX IF NOT EXISTS "idx_preboarding_cases_offer" ON "preboarding_cases"("offer_id");

CREATE TABLE IF NOT EXISTS "candidate_verification_checks" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "preboarding_case_id" VARCHAR(36) NOT NULL REFERENCES "preboarding_cases"("id") ON DELETE CASCADE,
  "check_type" VARCHAR(50) NOT NULL,
  "provider" VARCHAR(60) NOT NULL DEFAULT 'sandbox_kyc_v1',
  "input_summary" VARCHAR(180),
  "status" VARCHAR(30) NOT NULL DEFAULT 'pending',
  "external_ref_id" VARCHAR(120),
  "confidence_score" DOUBLE PRECISION,
  "result_json" JSONB,
  "remarks" TEXT,
  "verified_by" VARCHAR(150),
  "verified_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_cand_verif_checks_tenant_case" ON "candidate_verification_checks"("tenant_id", "preboarding_case_id");
CREATE INDEX IF NOT EXISTS "idx_cand_verif_checks_tenant_type_status" ON "candidate_verification_checks"("tenant_id", "check_type", "status");

CREATE TABLE IF NOT EXISTS "preboarding_documents" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "preboarding_case_id" VARCHAR(36) NOT NULL REFERENCES "preboarding_cases"("id") ON DELETE CASCADE,
  "doc_type" VARCHAR(50) NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "file_name" VARCHAR(255),
  "file_url" TEXT,
  "is_mandatory" BOOLEAN NOT NULL DEFAULT true,
  "status" VARCHAR(30) NOT NULL DEFAULT 'pending',
  "rejection_reason" TEXT,
  "uploaded_at" TIMESTAMP(3),
  "verified_by" VARCHAR(150),
  "verified_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_preboarding_docs_tenant_case" ON "preboarding_documents"("tenant_id", "preboarding_case_id");

CREATE TABLE IF NOT EXISTS "employee_face_profiles" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) NOT NULL UNIQUE REFERENCES "employees"("id") ON DELETE CASCADE,
  "enrolled_photo_url" TEXT NOT NULL,
  "face_signature_hash" VARCHAR(128) NOT NULL,
  "provider" VARCHAR(50) NOT NULL DEFAULT 'sandbox_face_v1',
  "status" VARCHAR(30) NOT NULL DEFAULT 'active',
  "enrolled_by" VARCHAR(150),
  "enrolled_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_emp_face_profiles_tenant_status" ON "employee_face_profiles"("tenant_id", "status");

CREATE TABLE IF NOT EXISTS "attendance_kiosk_devices" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "branch_id" VARCHAR(36) REFERENCES "branches"("id") ON DELETE SET NULL,
  "name" VARCHAR(150) NOT NULL,
  "kiosk_code" VARCHAR(40) NOT NULL,
  "pin_hash" VARCHAR(128) NOT NULL,
  "location_label" VARCHAR(200),
  "require_selfie" BOOLEAN NOT NULL DEFAULT true,
  "allow_offline_queue" BOOLEAN NOT NULL DEFAULT true,
  "status" VARCHAR(30) NOT NULL DEFAULT 'active',
  "last_heartbeat_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "uq_kiosk_tenant_code" UNIQUE ("tenant_id", "kiosk_code")
);

CREATE INDEX IF NOT EXISTS "idx_att_kiosks_tenant_status" ON "attendance_kiosk_devices"("tenant_id", "status");

CREATE TABLE IF NOT EXISTS "smart_attendance_punches" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "attendance_id" VARCHAR(36),
  "branch_id" VARCHAR(36) REFERENCES "branches"("id") ON DELETE SET NULL,
  "kiosk_id" VARCHAR(36) REFERENCES "attendance_kiosk_devices"("id") ON DELETE SET NULL,
  "punch_type" VARCHAR(20) NOT NULL,
  "capture_mode" VARCHAR(30) NOT NULL DEFAULT 'selfie_mobile',
  "punch_time" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "latitude" DOUBLE PRECISION,
  "longitude" DOUBLE PRECISION,
  "accuracy_meters" DOUBLE PRECISION,
  "distance_from_branch_meters" DOUBLE PRECISION,
  "geofence_status" VARCHAR(30) NOT NULL DEFAULT 'unknown',
  "selfie_photo_url" TEXT,
  "face_match_score" DOUBLE PRECISION,
  "face_match_status" VARCHAR(30) NOT NULL DEFAULT 'not_enrolled',
  "liveness_passed" BOOLEAN NOT NULL DEFAULT true,
  "offline_client_uuid" VARCHAR(80),
  "synced_at" TIMESTAMP(3),
  "verification_status" VARCHAR(30) NOT NULL DEFAULT 'verified',
  "flag_reason" TEXT,
  "reviewed_by" VARCHAR(150),
  "reviewed_at" TIMESTAMP(3),
  "device_info" VARCHAR(255),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "uq_smart_punch_tenant_offline_uuid" UNIQUE ("tenant_id", "offline_client_uuid")
);

CREATE INDEX IF NOT EXISTS "idx_smart_punches_tenant_time" ON "smart_attendance_punches"("tenant_id", "punch_time");
CREATE INDEX IF NOT EXISTS "idx_smart_punches_tenant_emp_time" ON "smart_attendance_punches"("tenant_id", "employee_id", "punch_time");
CREATE INDEX IF NOT EXISTS "idx_smart_punches_tenant_verif" ON "smart_attendance_punches"("tenant_id", "verification_status");

CREATE TABLE IF NOT EXISTS "field_visit_logs" (
  "id" VARCHAR(36) PRIMARY KEY,
  "tenant_id" VARCHAR(36) NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "employee_id" VARCHAR(36) NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
  "client_name" VARCHAR(180) NOT NULL,
  "site_address" VARCHAR(300),
  "purpose" VARCHAR(255),
  "status" VARCHAR(30) NOT NULL DEFAULT 'checked_in',
  "check_in_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "check_in_lat" DOUBLE PRECISION,
  "check_in_lng" DOUBLE PRECISION,
  "check_in_selfie_url" TEXT,
  "check_out_at" TIMESTAMP(3),
  "check_out_lat" DOUBLE PRECISION,
  "check_out_lng" DOUBLE PRECISION,
  "distance_km" DOUBLE PRECISION,
  "outcome_notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_field_visits_tenant_emp_checkin" ON "field_visit_logs"("tenant_id", "employee_id", "check_in_at");
CREATE INDEX IF NOT EXISTS "idx_field_visits_tenant_status" ON "field_visit_logs"("tenant_id", "status");
