# MasterHRMS — Global Notification Security Audit

**Verification Run:** `server/tests/global-notifications-e2e.test.ts` (**8/8 PASS, 0 FAIL**)

## 1. Role-Based Authorization Matrix

| Role | `/api/v1/super/notifications/*` | `/api/v1/platform/notifications/*` | Verified HTTP Behavior |
| --- | --- | --- | --- |
| Unauthenticated | Denied | Denied | `401 Unauthorized` (verified on live port `4000` & test harness) |
| Employee | Denied | Own tenant + own userId only | `403 Forbidden` on super routes; `200 OK` on own active popups |
| HR / Manager | Denied | Own tenant + own userId only | `403 Forbidden` on super routes |
| Super Admin | Allowed (with `superAuditMiddleware`) | N/A (excluded from tenant broadcast targets) | `200 / 201 / 202` with full audit logging |

## 2. Mandatory Security Controls Verified

1. **Server-Side Authorization & Authoritative Session Check:** Every route enforces `requireAuth` (JWT + ML-DSA-65 PQC verification + active `DeviceSession` DB verification). Super Admin endpoints additionally enforce `requireSuperAdmin` and `superAuditMiddleware("global-notifications")`.
2. **Multi-Tenant Isolation & Zero Cross-Tenant IDOR:**
   - `AudienceResolverService` validates every tenant/user/role/department/branch link against PostgreSQL and supports `enforcedTenantId` boundaries.
   - `GlobalNotificationService.getRecipientNotificationDetail(id, userId, tenantId)` returns `null` (`404`) if a user in Tenant B probes a notification ID created for Tenant A (`SEC-03 PASS`).
   - Personal automated wishes (`TenantWishesSetting`) default to `enabled = false` and query employees strictly within `WHERE tenantId = cfg.tenantId`.
3. **XSS & Safe URL Validation:**
   - `sanitizePlainText` strips `<script>`, `<style>`, arbitrary HTML tags, `javascript:`, `vbscript:`, and `data:text/html`.
   - `renderSafeTemplate` substitutes only 9 whitelisted `{{placeholder}}` tokens; unknown placeholders remain inert text (`SEC-01 PASS`).
   - Outbound HTML emails escape all dynamic values via `escapeHtml()`.
   - `sanitizeSafeUrl` rejects `javascript:`, `vbscript:`, `data:`, and protocol-relative `//` URLs.
4. **Secure Media Upload:**
   - `/upload-image` enforces 6 MB Multer limit + magic-byte validation (`MediaService.validateImageBuffer`) for PNG/JPG/JPEG/WebP only; generates random hex storage keys under `platform/broadcasts/` persisted to disk + DB blob fallback (never stored as raw binary blobs in `global_notifications`).
   - `/upload-attachment` enforces 8 MB limit + `%PDF` header or validated image magic bytes.
5. **CSV Formula Injection Protection:** Export endpoint prefixes leading `=`, `+`, `-`, `@` cells with `'`.
6. **Publish Rate Limiting:** Per-actor sliding window (`20/min`) protects against accidental global broadcast storms (`HTTP 429`).
7. **Zero Sensitive PII in Push Payloads:** Mobile and Web Push payloads carry only compact versioned IDs, title, short summary, optional public image URL, priority, action path, and `tenantContext`.
8. **Maintenance Lockout Protection:** Creating, scheduling, or activating a Maintenance Announcement NEVER mutates `system.maintenance_mode` HTTP 503 lockout (`FUNC-04 PASS`).
