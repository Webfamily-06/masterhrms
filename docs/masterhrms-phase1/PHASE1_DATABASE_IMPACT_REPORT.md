# MasterHRMS Phase 1 — Database Impact, Migration Proposals & Rollback Plan

- **Verification Date:** December 31, 2026
- **Governance Proof (`git diff --stat -- server/prisma/schema.prisma .env server/.env`):** **`0` lines modified (`0` Prisma DDL changes, `0` migrations executed, `0` production Supabase mutations).**

---

## 1. Zero-DDL Phase 1 Design Guarantee
Every single one of the **94 Phase 1 findings (`26` P0, `42` P1, `22` P2, `4` P3)** across Modules 1–7 was engineered to work **cleanly and securely at the application layer on the existing PostgreSQL schema**:
- **Module 1 (Auth):** Pending TOTP setups stored in `Setting(scope: "USER", group: "2fa_pending_setup", key: "totp")` with 15m TTL; `mfaToken` single-use `jti` enforced via bounded distributed security cache; OTP `"password_change"` purpose uses `TwoFactorOtp.codeHash` prefixing.
- **Module 2 (Tenant Isolation):** All 16 previously unclassified Prisma models registered in `tenant-models.config.ts` (`464/464` models classified, `0` DDL).
- **Module 3 (RBAC):** Distributed `rbac:pv:${userId}` / `rbac:tpv:${tenantId}` version counters stored in `getDefaultSecurityCacheStore()` alongside existing `User.permissionVersion`.
- **Module 4 (Sessions/Devices):** Refresh token reuse detection on Web cookie refreshes enabled via `${sessionId}.${rawSecret}` format hashed consistently into existing `DeviceSession.refreshTokenHash`; distributed `user_disabled` and `device_revoked` flags mirrored in security cache.
- **Module 6 (Audit Logs):** Platform/Super Admin/pre-tenant security events (`tenantId === null`) routed cleanly to `SettingAudit(scope: "PLATFORM", key: "super_audit.security.<action>")` while tenant security events write redacted payloads into `audit_logs` with safe VarChar column slicing; API/ORM immutability verified (`0` update/delete calls).
- **Module 7 (Notifications):** Counter updates use parameterized `$executeRaw` on `global_notifications` without bumping `updated_at`; unified preferences sync symmetrically across `Setting`; legacy broadcast dismissals persist in `Setting(group: "legacy_broadcast_dismissed")`; honest delivery statuses use existing `GlobalNotificationDelivery.status` string column.

---

## 2. Separately Gated Optional Additive Migrations (Prepared for Future DBA/User Approval)

**DO NOT RUN** until (1) Supabase Pro PITR or verified off-site `pg_dump` backup (`S0_REMAINING_RISKS.md` `REM-04`) is confirmed, and (2) explicit user approval is granted.

| Proposal ID | Owning Module | Affected Table(s) | Proposed Additive DDL | Risk Level | Rollback Plan |
|---|---|---|---|---|---|
| **`MIG-P1-01`** | Module 6 (`P1-AUDIT-005`) | `audit_logs` | 1) Make `tenant_id` nullable & alter FK from `ON DELETE CASCADE` to `ON DELETE SET NULL`; 2) Install `BEFORE UPDATE OR DELETE ON audit_logs` trigger raising `EXCEPTION 'audit_logs is append-only'` | Low-Medium *(brief metadata lock on `ALTER TABLE`)* | `DROP TRIGGER trg_audit_logs_immutable ON audit_logs; DROP FUNCTION prevent_audit_log_mutation();` and restore FK `ON DELETE CASCADE` if desired (only if zero `NULL` `tenant_id` rows exist) |
| **`MIG-P1-02`** | Module 6 (`P1-AUDIT-004`) | `audit_logs` | Add nullable indexed columns `outcome VARCHAR(20)`, `category VARCHAR(40)`, `severity VARCHAR(16)`, `request_id VARCHAR(128)` and widen `action` from `VARCHAR(50)` to `VARCHAR(100)` | Very Low *(instant metadata-only in Postgres 11+)* | `ALTER TABLE audit_logs DROP COLUMN IF EXISTS outcome, DROP COLUMN IF EXISTS category, DROP COLUMN IF EXISTS severity, DROP COLUMN IF EXISTS request_id;` |
| **`MIG-P1-03`** | Module 4 (`P1-SESS-001..004`) | `users`, `device_sessions` | Add `users.token_version INT NOT NULL DEFAULT 1`, `users.password_changed_at TIMESTAMPTZ`, `device_sessions.device_uid VARCHAR(180)`, `device_sessions.previous_refresh_token_hash VARCHAR(255)` + non-blocking `CREATE INDEX CONCURRENTLY` | Very Low *(additive nullable/default columns)* | Drop indexes concurrently and drop the 4 additive columns |
| **`MIG-P1-04`** | Module 7 (`P0-NOTIF-001`, `P1-NOTIF-002`, `GAP-M004`) | `notifications`, `global_notifications`, `global_notification_recipients` | Add `notifications.{idempotency_key, delivery_status, delivered_at, dismissed_at, acknowledged_at, archived_at}` + partial unique index `(tenant_id, user_id, idempotency_key) WHERE idempotency_key IS NOT NULL`; add `global_notifications.content_version INT NOT NULL DEFAULT 1`; add `global_notification_recipients.archived_at TIMESTAMPTZ` | Very Low *(additive)* | Drop partial unique index and drop additive columns |
| **`MIG-P1-05`** | Module 5 (`P1-API-009`) | `chat_media_blobs` | Formalize runtime-created `chat_media_blobs` table into `server/prisma/schema.prisma` with composite index `(tenant_id, media_id)` & `(tenant_id, file_path)` | Very Low *(table already exists in DB)* | Remove model from `schema.prisma` (non-destructive) |

---

## 3. Pre-Existing Pending Production Migrations & Infra Prerequisites (Carried From Prior Audit)
1. **7 Target 1 Migrations (`20261229010000`–`20261229070000`):** Still unapplied on production Supabase `ofzbhbcnizyegroggkxl` (`S0_REMAINING_RISKS.md` `REM-05`).
2. **Supabase PITR / Off-Site `pg_dump` Backup (`REM-04`):** Mandatory before executing ANY migration above.
3. **External Production Credentials / Infra (`FIX-017` PII Key Rotation, `FIX-068` Managed Upstash Redis, `FIX-051` `@node-saml/node-saml`, Mobile `extra.eas.projectId` in `mobile-app/app.json` for Expo Push on iOS):** Remain separately approval/account gated.
