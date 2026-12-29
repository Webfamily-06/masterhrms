# 13 — SECURITY & MULTI-TENANCY AUDIT (PHASE 9)

> **Note:** Combines Phase 9 infrastructure/auth/tenant-isolation/crypto findings with P0 cross-tenant and intra-tenant IDOR discoveries verified in Phases 2, 3, and 4 (`employee.service.ts:929-930`, `hr-employees.routes.ts:260-289`, `figma-suite.routes.ts:1663-1704`, `documents.routes.ts:945-961`, `hr-recruitment.routes.ts:2761-2768`). Zero production PII or real secrets were accessed or exposed.

---

## 3. Phase 9 – Security & Multi-Tenant Audit

### 3.1 Findings Ranked by Severity

- **[P0] Raw Password Reset Links & 6-Digit OTPs Logged Unconditionally in Production (`server/src/routes/auth.routes.ts:1168-1169`):**
  ```ts
  console.log(`[PASSWORD RESET LINK] Generated for ${user.email}: ${resetUrl}`);
  console.log(`[PASSWORD RESET CODE] OTP for ${user.email}: [${otp}]`);
  ```
  Unlike the JSON response guard on `L1175-1176` (`NODE_ENV !== "production"`), these two `console.log` statements emit live account-takeover credentials (including `super_admin`) to stdout/log aggregators in production.

- **[P0] Plaintext Storage of Statutory & Financial PII at Rest (`server/prisma/schema.prisma` `model Employee`, `employee.service.ts:440-446`, `employees.routes.ts:390-396`):**
  `aadhaar` (`VarChar(20)`), `pan` (`VarChar(20)`), `uan` (`VarChar(20)`), `bankAccount` (`VarChar(50)`), and `salary` (`Decimal(12,2)`) are stored **unencrypted in PostgreSQL**, whereas OAuth/SMTP/SSO secrets use AES-256-GCM via `crypto-config.ts`. Storing raw 12-digit Aadhaar numbers unencrypted violates India's **Aadhaar Act 2016** and **DPDP Act 2023**.

- **[P1] Widespread Bypass of `prismaProxy` Tenant-Isolation Extension (`const db = rawPrisma || proxiedPrisma`):**
  Because `rawPrisma` (`server/src/prisma.ts:28`) is always truthy, `rawPrisma || proxiedPrisma` evaluates to `rawPrisma` in **40+ route and service files** (verified directly in `storage-retention.service.ts:10`, `email-outbox.service.ts:46`, `sms-gateway.service.ts:6`, `outbound-webhooks.service.ts:14`, `webhook-retry.worker.ts:7`, `public-api.service.ts:6`, `job-board.service.ts:5`, `supergroups-scim.routes.ts:24`, `tenant-productivity-oauth.routes.ts:18`, `compliance.routes.ts:165`, `internal-reminders.service.ts:107`, `document-expiry.cron.ts:30`, `probation-contract-expiry.cron.ts:31`, plus `hr-attendance.routes.ts`, `hr-leave.routes.ts`, `me-leave.routes.ts`, `billing.routes.ts`, `addons.routes.ts`). Tenant isolation in those files depends solely on manual `where: { tenantId }` discipline instead of the fail-closed ORM extension (`tenant-isolation.extension.ts`).

- **[P1] Account Enumeration & Missing Credential Rate Limiter on Auth OTP Endpoints (`server/src/routes/auth.routes.ts:1192-1197, 1338-1348`):**
  - `POST /api/auth/verify-reset-otp` returns `404 USER_NOT_FOUND` for unknown emails (defeating `/forgot-password` anti-enumeration).
  - `POST /api/auth/verify-email` omits `...authCredentialRateLimiter` AND returns `404 "User account not found."`. Because `globalApiRateLimiter` skips `/auth/*` (`security-hardening.middleware.ts:273-280`) and `index.ts:878` applies `authRateLimiter` at **5,000 req/min**, 6-digit OTPs are exposed to high-speed brute forcing.

- **[P2] JSON-LD `<script>` Breakout XSS Risk on Marketing/Blog Pages:**
  Unlike `CMS/src/app/layout.tsx:183` (`.replace(/</g, "\\u003c")`), `CMS/src/app/blog/[slug]/page.tsx:354`, `faq/page.tsx:59`, `compare/[slug]/page.tsx:58`, `industries/[slug]/page.tsx:60`, `modules/[slug]/page.tsx:63`, `pricing/page.tsx:84`, `services/[slug]/page.tsx:82`, and `solutions/[slug]/page.tsx:58` inject raw `JSON.stringify(...)` via `dangerouslySetInnerHTML`.

- **[P2] Process-Local In-Memory Security Caches Fail Across Multi-Instance / Serverless Nodes:**
  `login-protection.ts:34` (`failureStore` lockout), `pqc-crypto.ts:154` (`seenEnvelopeReplayCache`), `auth.ts:32` (`authAccountCache` 60s TTL), `public-api.service.ts:44` (`rateLimitStore`), and `messaging-gateway.service.ts:44` (`rateLimitMap` + `dispatchCache`) are in-memory `Map`s. Only `security-hardening.middleware.ts:62-140` supports Redis when `REDIS_URL` is configured.

- **[P2] GDPR / DPDP Act Self-Service Privacy Gap:**
  Full tenant archive exports exist (`GET /api/workspace/data-export` in `workspace.routes.ts:5110` and `GET /tenants/:id/export` in `super-tenant-lifecycle.routes.ts:52`), and file retention + legal holds are implemented (`storage-retention.service.ts`), **but** there are **zero** dedicated individual employee DSAR (Right to Access / Portability) or Right-to-Erasure/Anonymization endpoints.

### 3.2 Spot-Checked RBAC & Access Controls (Positive Verification)
- `hr-employees.routes.ts:432,473` (`toggle-account-status`) delegates authorization inside `employee.service.ts:2218-2245` (verifies admin role, blocks self-deactivation, protects `super_admin`, revokes `DeviceSession`s, calls `invalidateAuthCache`). `changeEmployeePassword` (`employee.service.ts:2061-2080`) enforces admin role or self, protects `super_admin`, and audits without logging passwords.
- `billing.routes.ts:42-88` (`requireBillingAdmin`), `payroll-phase3.routes.ts:38-42` (`requirePhase3PayrollAdmin`), `clra-management.routes.ts:23-30`, `exit-intelligence.routes.ts:23-35`, `engagement-suite.routes.ts:28-88`, and `compliance.routes.ts:157-162` properly enforce granular role/addon/tenant guards.
- Strong security foundations confirmed: Hybrid PQC (`ML-KEM-768` + `ML-DSA-65` in `pqc-crypto.ts`), Argon2id worker pool with timing-oracle protection (`password-worker-pool.ts`), HttpOnly cookies + CSRF origin guard (`auth-cookies.ts`), strict multi-pass DOMPurify sanitizer (`CMS/src/lib/html-sanitizer.ts`), BOLA-checked `/uploads` middleware forcing `Content-Disposition: attachment` + sandbox CSP on SVG/HTML (`uploads-security.middleware.ts`), and AES-encrypted backups with typed confirmation (`backup-restore.routes.ts`).

---

---

## 3.3 Cross-Phase Critical Security Vulnerabilities Discovered in Phases 2, 3 & 4

| ID | Severity | Vulnerability | Exact Source Evidence | Impact |
| --- | :---: | --- | --- | --- |
| **SEC-X01** | **P0** | **`POST /api/v1/figma-suite/employees/:id/reveal-salary` RBAC Bypass** | `server/src/routes/figma-suite.routes.ts:1663-1704` | Checks only `requireAuth` — any authenticated tenant user can reveal any colleague's unmasked `salary`, `ctcAnnual`, `bankName`, and `bankAccount`. |
| **SEC-X02** | **P0** | **`EmployeeService.listEmployees` Client-Supplied `dataScope` & `"ALL"` Default** | `server/src/services/employee.service.ts:929-930`; `hr-employees.routes.ts:47-69` | Trusts `query.dataScope` and defaults non-admins to `"ALL"`; missing `requirePermission` guard exposes entire org directory to any logged-in user. |
| **SEC-X03** | **P0** | **`GET /api/v1/hr/employees/:id` Missing Permission & `canAccessRecord` Check** | `hr-employees.routes.ts:260-289`; `employee.service.ts:1049-1215` | Intra-tenant IDOR: any authenticated employee can fetch any colleague's Employee 360 record (warnings, transfers, exits, attendance, leave, documents, assets). |
| **SEC-X04** | **P0** | **`GET /api/documents/:id/stream` Missing Ownership Check for Statutory Docs** | `server/src/routes/documents.routes.ts:945-961` | Omits ownership/HR check for non-`Compensation`/`Personal` categories, allowing employees to download other employees' PAN, Aadhaar, and Bank Proof documents. |
| **SEC-X05** | **P0** | **Cross-Tenant IDOR on `POST /hr/recruitment/offers/:id/approve`** | `server/src/routes/hr-recruitment.routes.ts:2761-2768` | Missing `tenantId` verification allows approving offers belonging to another tenant by UUID. |
| **SEC-X06** | **P1** | **Hardcoded `"Employee@123"` Default Password in `createEmployeeAtomic`** | `server/src/services/employee.service.ts` | Predictable default credential created when converting/adding employees without random secret + email reset flow. |
| **SEC-X07** | **P1** | **Plaintext `Employee` Statutory Identifiers Missing from `SENSITIVE_STATUTORY_KEYS`** | `server/src/lib/field-security.ts:44-61` | `uan`, `esiNumber`, `pfNumber`, and `bankIfsc` are omitted from masking key list (checks `ifsc`/`ifscCode` only). |
| **SEC-X08** | **P1** | **Direct Unapproved Self-Edit on `PUT /api/v1/me/profile`** | `server/src/routes/employee-self-service.routes.ts:207-212` | Employees can directly overwrite profile attributes without routing through the HR Profile Change Approval Queue. |
| **SEC-X09** | **P1** | **`POST /api/workspace/users` Missing Reserved-Role Escalation Guard** | `server/src/routes/workspace.routes.ts:2148-2173` | Fails to mirror the `ROLE_ESCALATION_FORBIDDEN` check present on `PUT /users/:userId/role`. |
