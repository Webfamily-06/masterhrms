# Phase 10 — Authentication & Authorization Report

**Timestamp:** `2027-01-02T10:50:00+05:30`

- **Anti-Enumeration Restored (`P10-REG-001`):** `POST /api/auth/request-otp` returns `code: "ACCOUNT_NOT_FOUND"` instead of `code: "USER_NOT_FOUND"`; `wave0-security-hotfixes.test.ts` passes **11/11**.
- **OTP & 2FA Controls:** 5-minute TTL (`OTP_EXPIRY_MINUTES === 5`), purpose-scoped OTPs (`password_reset`, `email_verify`, `login_2fa`, `password_change`), 30s resend cooldown, single-use `mfaToken` replay protection, and Turnstile enforcement on forgot/reset/resend endpoints.
- **Password Policy:** Strong password regex enforced; hardcoded default `Employee@123` confirmed absent.
- **Mobile Auth Security:** `signOut()` awaits bounded (3s) `revokeDevicePushToken()` and resets permission version before deleting `STORAGE_KEYS.AUTH_TOKEN`.
- **Live Probe:** `GET /api/v1/auth/me` without credentials fails closed with **`401 Unauthorized`** (`6.7ms`).
- **Super Admin Check:** `isSuperAdminUser` strictly validates `roles.includes("super_admin")` (mutable `workspaceRole.name` ignored).
