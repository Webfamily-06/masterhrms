# 05 — SAAS REGISTRATION & TENANT ONBOARDING AUDIT (PHASE 2A & 2B)

> **Audit Mode:** Strictly read-only, code-verified inspection of `CMS/src/app/(public)/auth/**`, `CMS/src/components/auth/**`, `CMS/src/app/onboarding/**`, `CMS/src/app/(workspace)/tenant/onboarding/**`, `CMS/src/app/(workspace)/tenant/settings/**`, `server/src/routes/auth.routes.ts`, `tenant-onboarding.routes.ts`, `company-profile.routes.ts`, `workspace.routes.ts`, and `server/prisma/schema.prisma`.

---

## End-to-End Architecture Diagram — Registration to Tenant Dashboard

```mermaid
flowchart TD
    A["Visitor hits /register or /signup"] -->|"307 Redirect to /login"| B["UnifiedAuthPage (/auth, /login)"]
    B -->|"POST /api/auth/register"| C["HTTP 403 SIGNUP_DISABLED (Self-Serve Disabled)"]
    D["Super Admin Console (/super/tenants)"] -->|"POST /api/super/tenants"| E["Create Tenant + Subscription + Default Roles + 72h Invite Token"]
    E -->|"Welcome Email (+ Optional WhatsApp URL)"| F["/tenant/activate?token=..."]
    F -->|"POST /invitation/:token/send-otp (DB TTL: 5 min; Email Copy Bug: 60 min)"| G["Email 6-Digit OTP Verification"]
    G -->|"POST /invitation/:token/verify-email"| H["/tenant/setup-password?token=... (STRONG_PASSWORD_REGEX)"]
    H -->|"PUT /api/onboarding/personal-profile"| I["/onboarding/personal-profile (Full Name, Phone)"]
    I -->|"PUT /api/onboarding/company-profile"| J["/onboarding/company-profile (Legal Name, PAN, GSTIN, CIN, Address)"]
    J -.->|"Silent .catch() if businessType=llc/non_profit or invalid PAN/CIN"| K["/onboarding/initializing (Seeds Warehouse, NOT HQ Branch)"]
    K --> L["/onboarding/welcome -> /tenant/dashboard"]
    B -->|"Active User Login + Turnstile + Argon2id + 2FA"| M["POST /api/auth/handoff-code (60s single-use)"]
    M -->|"POST /api/auth/exchange-handoff"| N["HttpOnly Cookies + PQC Proof on Tenant Subdomain"]
    N --> L
```

---

## Section A — Registration & Account Activation

**Inspected Routes & Files:**
- UI: `CMS/src/app/register/page.tsx`, `CMS/src/app/signup/page.tsx`, `CMS/src/app/auth/page.tsx`, `CMS/src/app/login/page.tsx`, `CMS/src/components/auth/UnifiedAuthPage.tsx`, `CMS/src/components/password-strength/AnimatedPasswordStrength.tsx`, `CMS/src/components/otp-verification/AnimatedOtpVerification.tsx`, `CMS/src/components/security/turnstile-widget.tsx`, `CMS/src/app/tenant/activate/page.tsx`, `CMS/src/app/tenant/setup-password/page.tsx`, `CMS/src/app/onboarding/personal-profile/page.tsx`
- Backend: `server/src/routes/auth.routes.ts`, `server/src/routes/super.routes.ts`, `server/src/routes/tenant-onboarding.routes.ts`, `server/src/services/tenant-onboarding.service.ts`, `server/src/lib/otp.ts`, `server/src/middleware/turnstile.middleware.ts`, `server/src/services/security/turnstile.service.ts`
- DB: `User` (`schema.prisma:14-15`), `Profile` (`schema.prisma:408-411`), `Tenant` (`schema.prisma:75-88`), `Employee` (`schema.prisma:475-478, 646`), `TwoFactorOtp` (`schema.prisma:4005-4018`)

### A.1 Architectural Posture
Public self-service signup is **explicitly disabled by design**:
- `CMS/src/app/register/page.tsx:1-5` (`RegisterPage`) and `CMS/src/app/signup/page.tsx:1-5` (`SignUpPage`) both execute `redirect('/login')`.
- `CMS/src/app/auth/page.tsx:13-15` and `CMS/src/app/login/page.tsx:13-15` render `<UnifiedAuthPage defaultMode="signin" />`.
- `UnifiedAuthPage.tsx:33, 47-55, 1327` supports only `'signin' | 'forgot' | 'reset' | 'verify'` and displays: *"Organizations are provisioned by Platform Administrators. Sign in using your welcome email credentials."*
- `POST /api/auth/register` (`server/src/routes/auth.routes.ts:405-411`) returns hardcoded `403 { code: "SIGNUP_DISABLED" }`. Dead `registerSchema` remains at `auth.routes.ts:263-272`.
- `POST /api/auth/verify-email` (`auth.routes.ts:1345-1410`) rejects users without a pre-provisioned `profile.tenantId` with `403 SIGNUP_DISABLED`.
- OAuth callback `GET|POST /api/auth/oauth/:provider/callback` (`auth.routes.ts:4181-4191`) also blocks unknown users (`"Public signup is disabled"`).
- **Actual Onboarding Path:** Super Admin provisions via `POST /api/super/tenants` (`super.routes.ts:1193-1630`) → sends 72h activation token (`INVITATION_TTL_HOURS = 72`, `tenant-onboarding.service.ts:23`) → `/tenant/activate?token=...` → Email OTP → `/tenant/setup-password?token=...` → `/onboarding/personal-profile`.

### A.2 Field-by-Field Verification Matrix

| Item | Status | Evidence (UI / API / DB) | Notes & Gaps |
| --- | --- | --- | --- |
| **First Name / Last Name (vs Full Name)** | `PARTIALLY IMPLEMENTED` | `super.routes.ts:1207,1301` (`ownerName`); `personal-profile/page.tsx:293-309`; `PUT /api/onboarding/personal-profile` (`tenant-onboarding.routes.ts:716-778`); `Profile.fullName` (`schema.prisma:408`) | Single **Full Name** field only (min 2, max 120 chars). Splits on whitespace into `Employee.firstName`/`lastName` (`schema.prisma:475-476`) only if an `Employee` row exists. |
| **Business Email (Free-Domain Blocking)** | `PARTIALLY IMPLEMENTED` | `UnifiedAuthPage.tsx:1197` (`type="email"`); `auth.routes.ts:264,275`; `super.routes.ts:1281` (`z.string().email()`) | Accepts **any** syntactically valid email — does **not** block `gmail.com`, `yahoo.com`, `outlook.com`, `hotmail.com`, or disposable domains. Contains hardcoded typo rewrite `tenentadmin@masterhrms.com` → `tenantadmin@masterhrms.com` (`UnifiedAuthPage.tsx:365-367`, `auth.routes.ts:467-469`). |
| **Mobile Number** | `PARTIALLY IMPLEMENTED` | `super.routes.ts:1227-1244` (10–15 digits); `personal-profile/page.tsx:312-329` (`type="tel"`); `PersonalProfileSchema` (`tenant-onboarding.routes.ts:719`); `Profile.phone` (`schema.prisma:411`), `Tenant.phone` (`schema.prisma:87`) | Missing on public auth; **validation mismatch**: Super Admin requires 10–15 digits while `PersonalProfileSchema` allows 7–25 chars. |
| **Country Code** | `PARTIALLY IMPLEMENTED` | `super.routes.ts:1209,1228` (`dialCode`); `tenant-system-settings-console.tsx:1126-1165` (flag+code `<Select>`); `personal-profile/page.tsx:316-328` (plain text input) | No dial-code selector on `/onboarding/personal-profile` (plain `<Input type="tel" placeholder="+91 98765 43210" />`). |
| **Password** | `FULLY IMPLEMENTED` *(Login/Reset/Setup)* · `MISSING` *(Public Signup)* | `AnimatedPasswordStrength.tsx`; `tenant/setup-password/page.tsx:218-227`; `UnifiedAuthPage.tsx:1053-1062`; `hashPasswordQueued` (Argon2id + bcrypt upgrade at `auth.routes.ts:521-532`); `User.passwordHash` (`schema.prisma:15`) | Strong Argon2id hashing with transparent legacy bcrypt migration on login. |
| **Confirm Password** | `PARTIALLY IMPLEMENTED` | `setup-password/page.tsx:231-255` + `SetupPasswordSchema` (`tenant-onboarding.routes.ts:379,389`); `UnifiedAuthPage.tsx:1065-1080` + `resetPasswordSchema` (`auth.routes.ts:280-286`) | Setup Password validates on both client & server with visibility toggle. Reset Password lacks a visibility toggle on Confirm Password **and backend `resetPasswordSchema` does not validate `confirmPassword`**. |
| **Terms & Conditions Checkbox** | `MISSING` | Dead `termsAccepted` in unused `registerSchema` (`auth.routes.ts:271`) | No UI checkbox in `UnifiedAuthPage`, `/tenant/activate`, `/tenant/setup-password`, or `/onboarding/**`; no DB acceptance timestamp/version column. |
| **Privacy Policy Acceptance** | `MISSING` | Static page only at `/legal/privacy-policy` (`CMS/src/data/legal-docs-data.ts:32`) | Not linked or enforced in activation/onboarding; no DB persistence. |
| **Email OTP** | `FULLY IMPLEMENTED` | `TwoFactorOtp` (`schema.prisma:4005-4018`); `server/src/lib/otp.ts:1-208`; `AnimatedOtpVerification.tsx:1-810`; `/api/onboarding/invitation/:token/{send-otp,verify-email}`; `/api/auth/{verify-email,resend-verification,verify-reset-otp}` | `crypto.randomInt(100000,1000000)`, SHA-256 purpose-prefixed `codeHash`, constant-time `timingSafeEqualHex`, `MAX_ATTEMPTS = 5`. **See P1 expiry/purpose mismatch below.** |
| **Mobile OTP** | `MISSING` | N/A (`sendClickSendSms` in `external-gateways.service.ts:626` unused for OTP; WhatsApp only delivers invite URL in `tenant-onboarding.service.ts:593-615`) | Zero SMS/WhatsApp OTP tables, routes, or UI. |
| **CAPTCHA / Bot Protection (Cloudflare Turnstile)** | `PARTIALLY IMPLEMENTED` | `turnstile-widget.tsx:1-238` (dummy sitekey `1x00000000000000000000AA` fallback at line 50); `turnstile.middleware.ts:25-89`; `turnstile.service.ts:1-436` | Forced `"enforce"` in `NODE_ENV === "production"`, `"audit"` otherwise. **Gaps:** (1) Mounted **only** on `/login` & `/super-login` (`auth.routes.ts:1078,1096`) — missing on `forgot-password`, `verify-reset-otp`, `resend-verification`, and `invitation/:token/send-otp`; (2) `x-client-platform: mobile` / `User-Agent: Expo` bypasses Turnstile outside production (`turnstile.middleware.ts:25-33`); (3) Widget error enables submit on client (`UnifiedAuthPage.tsx:373-376,1280`). |
| **Password Strength Rules** | `PARTIALLY IMPLEMENTED` | `tenant-onboarding.routes.ts:28,392` (`STRONG_PASSWORD_REGEX`); `auth.routes.ts:283` (`min(8)`); `super.routes.ts:1298` (`length < 8`); `hr/employees/new/page.tsx:457` (`length < 6`) | **Inconsistent across 4 flows**: only `/tenant/setup-password` enforces 8–128 chars with upper/lower/digit/special char on client & backend. Reset Password accepts `"aaaaaaaa"`, Super Admin accepts any 8 chars, HR New Employee allows 6 chars. |
| **Duplicate Email Validation** | `FULLY IMPLEMENTED` | `User.email` `@unique` (`schema.prisma:14`); `Employee @@unique([tenantId, email])` (`schema.prisma:646`); `super.routes.ts:1285-1293` (`409 DUPLICATE_OWNER_EMAIL`) | Lowercase normalization + DB constraint. *Minor leak:* `verify-reset-otp` (`auth.routes.ts:1210`) & `resend-verification` (`auth.routes.ts:1506`) return `404 User account not found` (email enumeration). |
| **Duplicate Mobile Validation** | `MISSING` | `Profile.phone` (`schema.prisma:411`), `Tenant.phone` (`schema.prisma:87`), `Employee.phone` (`schema.prisma:478`) | No `@unique` constraints and no backend duplicate-mobile check anywhere. |

### A.3 Additional UX & Technical Verification
- **Sign-In (`UnifiedAuthPage.tsx:1195-1329`):** Field order: (1) Email (`type="email"`, placeholder `"you@example.com"`, `required`, `autoFocus`) → (2) Password (`type={showPassword ? 'text' : 'password'}`, placeholder `"************"`, `required`, `min-h-11 min-w-11` Eye/EyeOff toggle at lines 1226-1233) → (3) Remember Me checkbox (`rememberMe` state at line 108 — **UI-ONLY**: never sent in `rawLoginPayload` at lines 381-384!) + Verify Email Code link → (4) `TurnstileWidget` → (5) Submit button (`Loader2` spinner while `loading`) → (6) OAuth buttons. Submit-only toast + HTML5 `required`.
- **OTP Input & Resend Timer:** `AnimatedOtpVerification.tsx` uses `inputMode="numeric"`, `autoComplete="one-time-code"`, `pattern="\d{6}"`, `maxLength={6}`. `/tenant/activate` uses **30s** cooldown (`activate/page.tsx:114`, matching `RESEND_COOLDOWN_SECONDS = 30` in `otp.ts:7`); `UnifiedAuthPage.tsx:130,463,550` uses **60s** UI countdown.
- **Subdomain Handoff:** `UnifiedAuthPage.tsx:70-92,267-281,437-450` + `POST /api/auth/handoff-code` (`auth.routes.ts:2533`, 60s single-use 32-byte code) + `POST /api/auth/exchange-handoff` (`auth.routes.ts:2595`, sets HttpOnly cookies + PQC proof without exposing raw JWT in URLs).

### A.4 Section A — Structured Gap Findings

| ID | Severity | Gap | Existing vs Expected | QA Evidence | Recommendation |
| --- | --- | --- | --- | --- | --- |
| **A-01** | **P1** | OTP Expiry & Purpose Mismatch | **Existing:** DB expires OTP in **5 min** (`OTP_EXPIRY_MINUTES = 5`), yet emails state **60 min**, and `createOrReplaceOtp` omits `purpose` (defaults to `"login_2fa"`). **Expected:** Email copy matches DB TTL and OTPs are isolated by purpose (`"password_reset"`, `"email_verify"`, `"login_2fa"`). | `server/src/lib/otp.ts:5,114`; `auth.routes.ts:1148,1164,1529,1541`; `tenant-onboarding.routes.ts:260` | Pass explicit `purpose` on every `createOrReplaceOtp` call and pass `OTP_EXPIRY_MINUTES` (5) to email templates (clarifying link vs OTP TTL). |
| **A-02** | **P1** | Turnstile Missing on Public Abuse Endpoints | **Existing:** Only `/login` and `/super-login` enforce Turnstile. **Expected:** OTP send & password reset routes protected against bot flooding/SMS-email pumping. | `auth.routes.ts:1078,1096` vs `forgot-password`, `verify-reset-otp`, `resend-verification`, `invitation/:token/send-otp` | Mount `requireTurnstile` (with dedicated action names) on all unauthenticated OTP/reset endpoints. |
| **A-03** | **P1** | Inconsistent Password Policy & Reset Confirm Check | **Existing:** Reset Password accepts `"aaaaaaaa"`, Super Admin accepts any 8 chars, HR New Employee allows 6 chars, and `resetPasswordSchema` omits `confirmPassword`. **Expected:** Unified strong password policy across every flow. | `tenant-onboarding.routes.ts:28,392` vs `auth.routes.ts:280-286`, `super.routes.ts:1298`, `hr/employees/new/page.tsx:457` | Extract `STRONG_PASSWORD_REGEX` to a shared validator and enforce on reset, tenant create, user create, and employee create. Add `confirmPassword` refine to `resetPasswordSchema` and visibility toggle in `UnifiedAuthPage.tsx:1065-1080`. |
| **A-04** | **P2** | Email Enumeration on Reset/Verify Routes | **Existing:** `verify-reset-otp` and `resend-verification` return `404 User account not found`. **Expected:** Generic response indistinguishable for valid vs unknown emails. | `auth.routes.ts:1210,1506` | Return uniform `400 Invalid or expired verification code` / `200 If an account exists...`. |
| **A-05** | **P2** | Free Email Domain Blocking / Terms & Privacy Acceptance / Mobile OTP / Remember Me | **Existing:** No free-domain blocklist, no T&C / Privacy checkbox + audit timestamp, no Mobile OTP, and `rememberMe` checkbox is never sent to backend. **Expected:** Either enforce policy/persistence or remove dead UI controls (`rememberMe`) and document invite-only model clearly. | `UnifiedAuthPage.tsx:108,381-384`; `auth.routes.ts:271`; `schema.prisma:14,411` | Wire `rememberMe` to session TTL; add T&C + Privacy acceptance timestamp columns on `User`/`Profile` in `/tenant/activate`; implement optional domain policy toggle in Super Admin settings. |
| **A-06** | **P3** | Validation & UX Polish | **Existing:** `tenentadmin@` hardcoded typo rewrite; dial-code mismatch (10–15 vs 7–25 chars); missing dial-code picker on `/onboarding/personal-profile`; 60s vs 30s OTP resend timer mismatch. **Expected:** Consistent validation and clean inputs. | `UnifiedAuthPage.tsx:365-367`; `auth.routes.ts:467-469`; `personal-profile/page.tsx:312-329`; `UnifiedAuthPage.tsx:130` | Remove typo rewrite, align phone validation & add country code selector, and unify OTP resend cooldown at 30s. |

---

---

## Section B — Company / Tenant Creation

**Inspected Routes & Files:**
- UI: `CMS/src/app/onboarding/**` (`/personal-profile`, `/company-profile`, `/initializing`, `/welcome`), `CMS/src/app/(workspace)/tenant/onboarding/page.tsx` (`TenantOnboardingExperience.tsx`), `CMS/src/app/(workspace)/tenant/settings/page.tsx` (`TenantSystemSettingsConsole.tsx`, `CompanyLogoUploadMatrix.tsx`), `CMS/src/app/(workspace)/hr/settings/page.tsx`, **orphaned** `CMS/src/components/settings/company-profile-settings.tsx`
- Backend: `server/src/routes/tenant-onboarding.routes.ts`, `server/src/services/tenant-onboarding.service.ts`, `server/src/routes/company-profile.routes.ts`, `server/src/services/company-profile.service.ts`, `server/src/routes/workspace.routes.ts` (lines 155-431, 4273-4630), `server/src/routes/workspace-routing.routes.ts` (lines 288-433)
- DB: `Tenant` (`schema.prisma:75-88`), `CompanyProfile` (`schema.prisma:6620-6651`), `GSTRegistration` (`schema.prisma:6653-6675`), `FiscalYear` (`schema.prisma:3110-3129`), `Setting` (`schema.prisma:6114-6132`), `WorkspaceSlugHistory`, `WorkspaceSlugRedirect`

### B.1 Entry Points & Lifecycle Architecture
1. **Mandatory Pre-Dashboard Onboarding (`/onboarding/*`):** State machine persisted in `Setting` (`group: "workspace_onboarding", key: "lifecycle_state"`): `INVITED → ACTIVATED → PASSWORD_CONFIGURED → PERSONAL_PROFILE → COMPANY_PROFILE → INITIALIZED → COMPLETED`.
2. **Workspace Shell Wizard (`/tenant/onboarding`):** `TenantOnboardingExperience.tsx:107-1207` backed by `GET /api/workspace/onboarding-status` & `POST /api/workspace/onboarding` (`workspace.routes.ts:155-431`). Redirects incomplete Tenant Admins to `/onboarding` (`line 213`). **Bug:** Editable `slug` input (`lines 755-765`) is **never sent** in `handleCompleteOnboarding` (`lines 302-322`) and ignored by `workspace.routes.ts:248-431` (real rename is `POST /api/workspace/rename` in `workspace-routing.routes.ts:288-433` with 30-day throttle).
3. **Active Company Settings (`/tenant/settings`):** `SettingsCompanyTab` → `TenantSystemSettingsConsole.tsx` → `GET/PUT /api/workspace/system-settings/:section` (`workspace.routes.ts:4273-4588`).
4. **`/hr/settings?tab=company-profile` (`BROKEN` Alias + Orphaned Component):** `navigation-registry.ts:1215` and `routes.ts:33` link here, but `hr/settings/page.tsx:33` aliases `"company-profile": "policies"` (rendering HR Policies & Letter Templates). Meanwhile, `CompanyProfileSettings` (`CMS/src/components/settings/company-profile-settings.tsx:1-967`, wired to `/api/v1/company-profile` & `/api/v1/company-profile/gst`) is **imported nowhere in `CMS/src`**.

### B.2 Field-by-Field Verification Matrix (UI · API · Prisma DB)

| Field | Status | UI Location(s) | API Endpoint(s) | Prisma Model / Column | Gaps / Notes |
| --- | --- | --- | --- | --- | --- |
| **Company Legal Name** | `FULLY IMPLEMENTED` | `/onboarding/company-profile`, `/tenant/settings`, orphaned `CompanyProfileSettings` | `PUT /api/onboarding/company-profile`, `PUT /api/workspace/system-settings/company`, `PUT /api/v1/company-profile` | `CompanyProfile.legalName` (`schema.prisma:6624`) | Synced across flows. |
| **Display / Trade Name** | `FULLY IMPLEMENTED` | Same as above | Same as above | `Tenant.name`, `CompanyProfile.tradeName` | Synced. |
| **Company Logo** | `PARTIALLY IMPLEMENTED` / `BUG` | `CompanyLogoUploadMatrix.tsx:148,332` (2×2 Light/Dark × H/V + favicon), `TenantSystemSettingsConsole.tsx:464` | `POST /api/workspace/system-settings/brand/upload` (`workspace.routes.ts:4618`) | `Setting` (`branding` URLs) + `/uploads/branding/` | **UI advertises max 4 MB, API rejects > 2 MB (`HTTP 400`).** Raw SVG (`image/svg+xml`) base64 accepted without magic-byte check or SVG sanitization. |
| **Industry** | `FULLY IMPLEMENTED` | `/onboarding/company-profile`, `/tenant/onboarding` | `PUT /api/onboarding/company-profile` | `Tenant.industry` | Persisted. |
| **Company Type (`businessType`)** | `BROKEN` *(Onboarding)* | `/onboarding/company-profile:54-55` | `tenant-onboarding.routes.ts:912` → `company-profile.service.ts:22-30` | `CompanyProfile.businessType` | UI offers `"llc"` & `"non_profit"`, which **fail Zod enum** (`["pvt_ltd","public_ltd","llp","partnership","proprietorship","individual","other"]`). Error swallowed by `.catch()` — `CompanyProfile` upsert silently skipped! |
| **Business Registration Number** | `PARTIALLY IMPLEMENTED` | Onboarding `company-profile/page.tsx:996` (mapped to `cin`); `/tenant/settings` `tenant-system-settings-console.tsx:1003` | `workspace.routes.ts:4499-4517` | `Setting.company.registrationNumber` *(JSON only)* | `PUT /system-settings/company` passes `registrationNumber` to `CompanyProfileService.upsertProfile`, which **strips it** and **nulls `cin`**! |
| **Incorporation Date** | `MISSING` | None | None | None | Not in UI, API, or `Tenant`/`CompanyProfile`. |
| **PAN** | `PARTIALLY IMPLEMENTED` | Onboarding, orphaned `CompanyProfileSettings` | `tenant-onboarding.routes.ts:912`, `/api/v1/company-profile` | `CompanyProfile.pan` | Invalid PAN regex in onboarding silently aborts `CompanyProfile` upsert via `.catch()`; `/tenant/settings` save **overwrites `pan` to `null`**. |
| **GSTIN** | `FULLY IMPLEMENTED` *(API/Orphaned UI)* / `PARTIALLY` *(Active UI)* | Onboarding, orphaned `CompanyProfileSettings` | `/api/v1/company-profile/gst` (`company-profile.routes.ts:1-302`) | `GSTRegistration.gstin` (`schema.prisma:6653-6675`) | Full multi-state GSTIN API exists, but active settings UI does not embed `CompanyProfileSettings`. |
| **TAN** | `BACKEND ONLY` *(Orphaned UI)* | Orphaned `CompanyProfileSettings.tsx:582` | `/api/v1/company-profile` | `CompanyProfile.tan` (`schema.prisma:6628`) | Missing from `/onboarding/company-profile` and `/tenant/settings`; wiped to `null` on `/tenant/settings` save! |
| **CIN** | `PARTIALLY IMPLEMENTED` | Onboarding, orphaned `CompanyProfileSettings` | `tenant-onboarding.routes.ts:912`, `/api/v1/company-profile` | `CompanyProfile.cin` | Non-21-char CIN silently aborts upsert via `.catch()`; wiped to `null` on `/tenant/settings` save! |
| **Registered Address** | `FULLY IMPLEMENTED` | Onboarding, `/tenant/settings` | Both | `CompanyProfile.registeredAddress`, `Tenant.address` | Persisted. |
| **Corporate / Billing Address** | `BACKEND ONLY` *(Orphaned UI)* | Orphaned `CompanyProfileSettings.tsx:694-800` | `/api/v1/company-profile` | `CompanyProfile.billing*`, `sameAsRegistered` (`schema.prisma:6636-6642`) | Onboarding hardcodes `sameAsRegistered: true` (`tenant-onboarding.routes.ts:909`). |
| **Country / State / City / PIN Code** | `PARTIALLY IMPLEMENTED` | Onboarding, orphaned `CompanyProfileSettings` | `PUT /api/onboarding/company-profile`, `/api/v1/company-profile` | `CompanyProfile.registered{Country,State,City,PostalCode}` | `/tenant/settings` save **overwrites `registeredCity/State/PostalCode` to `null`**. |
| **Official Email** | `FULLY IMPLEMENTED` | Onboarding, `/tenant/settings` | Both | `CompanyProfile.email` | Persisted. |
| **Official Mobile** | `FULLY IMPLEMENTED` | Onboarding, `/tenant/settings` | Both | `Tenant.phone`, `CompanyProfile.phone` | Persisted. |
| **Website** | `PARTIALLY IMPLEMENTED` | Onboarding, orphaned `CompanyProfileSettings` | `tenant-onboarding.routes.ts`, `/api/v1/company-profile` | `CompanyProfile.website` | Wiped to `null` when saving `/tenant/settings`. |
| **Financial Year** | `PARTIALLY IMPLEMENTED` | Accounting only (`/api/accounting/fiscal-years`) | `GET/POST /api/accounting/fiscal-years` (`finance.accounts.manage`) | `FiscalYear` (`schema.prisma:3110-3129`) | No FY start-month selector in Onboarding/Company Settings; HR/Payroll hardcodes `"2026-27"` April–March (`server/src/utils/financial-year.ts`). |
| **Employee Strength** | `PARTIALLY IMPLEMENTED` | `TenantOnboardingExperience.tsx:781` | `CompanyProfileOnboardingSchema` (`tenant-onboarding.routes.ts:803`) | `Tenant.companySize` | **Missing** from standalone `/onboarding/company-profile/page.tsx`. |
| **Number of Branches** | `MISSING` | Derived dynamically from `Branch` count | None | None | Onboarding Task 3 (`tenant-onboarding.service.ts:873-903`, `workspace.routes.ts:349-372`) creates a default **`Warehouse`** row instead of an HR **`Branch`** row! |
| **Time Zone** | `FULLY IMPLEMENTED` | Onboarding, `/tenant/settings` | Both | `Tenant.timezone`, `Setting.system.defaultTimezone` | Persisted. |
| **Currency** | `FULLY IMPLEMENTED` | Onboarding, `/tenant/settings` | Both | `Tenant.currency`, `Setting.currency` | Persisted. |
| **Date Format** | `FULLY IMPLEMENTED` | `/tenant/settings` | `PUT /api/workspace/system-settings/system` | `Setting.system.dateFormat` | Persisted. |
| **Language** | `FULLY IMPLEMENTED` | `/tenant/settings` | `PUT /api/workspace/system-settings/system` | `Setting.system.defaultLanguage` | Persisted. |
| **Autosave / Resume** | `PARTIALLY IMPLEMENTED` | `/onboarding/*` | `GET /api/onboarding/state` | `Setting` (`workspace_onboarding.lifecycle_state`) | Step-level server save on **Save & Continue** only. **No debounced/local draft autosave** (refreshing mid-step loses unsaved inputs). |

### B.3 Section B — Structured Gap Findings

| ID | Severity | Gap | Existing vs Expected | QA Evidence | Recommendation |
| --- | --- | --- | --- | --- | --- |
| **B-01** | **P1** | Destructive `CompanyProfile` Overwrite on Settings Save | **Existing:** `PUT /api/workspace/system-settings/company` calls `CompanyProfileService.upsertProfile` with `{ registrationNumber, taxId } as any` (unknown keys stripped by Zod) and omits `cin/pan/tan/website/city/state/postal`, resetting them to **`null`**. **Expected:** Partial merge/patch preserving statutory fields. | `server/src/routes/workspace.routes.ts:4499-4517`; `company-profile.service.ts:19-57` | Update `upsertProfile` to support partial updates (only overwrite explicitly provided keys) and map `cin`/`pan`/`tan`/`website` cleanly. |
| **B-02** | **P1** | Silent `CompanyProfile` Upsert Failures in Onboarding | **Existing:** `"llc"`/`"non_profit"` business types and malformed PAN/CIN fail Zod in `CompanyProfileService`, swallowed by `.catch()` while returning HTTP 200. **Expected:** Inline validation + matching enum values + surfaced errors. | `CMS/src/app/onboarding/company-profile/page.tsx:54-55`; `company-profile.service.ts:22-30`; `tenant-onboarding.routes.ts:912` | Align `businessType` enums between UI and `CompanyProfileSchema`, validate PAN/CIN inline, and fail the request instead of swallowing errors. |
| **B-03** | **P1** | Logo Upload Size Mismatch & Unsanitized SVG | **Existing:** UI permits **4 MB** (`CompanyLogoUploadMatrix.tsx:148,332`); API rejects **> 2 MB** (`workspace.routes.ts:4618`); no magic-byte check or SVG sanitization. **Expected:** Matching limit, magic-byte validation, and SVG sanitization (or raster-only). | `CompanyLogoUploadMatrix.tsx:148,332`; `TenantSystemSettingsConsole.tsx:464`; `workspace.routes.ts:4618` | Align UI & API limit (4 MB), run `MediaService.validateImageBuffer`, and sanitize SVGs (strip `<script>`, event handlers, foreignObject) or disallow SVG uploads. |
| **B-04** | **P2** | Orphaned `CompanyProfileSettings` & Broken Alias | **Existing:** `/hr/settings?tab=company-profile` renders HR Policies; rich 967-line `CompanyProfileSettings` (TAN, multi-GSTIN, corporate/billing address) is unused anywhere. **Expected:** Mount `CompanyProfileSettings` inside `/tenant/settings` and redirect `/hr/settings?tab=company-profile` to it. | `CMS/src/app/(workspace)/hr/settings/page.tsx:33`; `CMS/src/components/settings/company-profile-settings.tsx`; `navigation-registry.ts:1215` | Wire `CompanyProfileSettings` into `/tenant/settings?tab=company` (or dedicated Statutory sub-tab) and fix navigation links. |
| **B-05** | **P2** | Onboarding Slug Input Ignored & Warehouse-vs-Branch Seed | **Existing:** `TenantOnboardingExperience.tsx:755-765` editable slug is ignored on submit; initialization creates a `Warehouse` instead of an HR `Branch`. **Expected:** Read-only slug (linking to `/rename`) and explicit HQ `Branch` creation. | `TenantOnboardingExperience.tsx:302-322,755-765`; `tenant-onboarding.service.ts:873-903`; `workspace.routes.ts:349-372` | Remove dead editable slug or call `/api/workspace/rename`; ensure default HQ `Branch` is created alongside `Warehouse`. |
| **B-06** | **P3** | Missing `incorporationDate`, Tenant FY Selector, Employee Strength on Standalone Onboarding, and Draft Autosave | **Existing:** None of those exist in standalone onboarding. **Expected:** Full statutory parity + `useFormDraft` mid-step recovery. | `schema.prisma:75-88,6620-6651`; `company-profile/page.tsx` | Add `incorporationDate` & `financialYearStartMonth` columns to `CompanyProfile`, add `companySize` select, and reuse `useFormDraft`. |

---
