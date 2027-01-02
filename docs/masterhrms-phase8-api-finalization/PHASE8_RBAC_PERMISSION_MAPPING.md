# MasterHRMS Phase 8 — RBAC Permission Mapping

- Manager WFH & Overtime review endpoints enforce `isHrAdmin || directManager` and block self-approval unconditionally.
- Step-up OTP `POST /api/auth/request-otp` is strictly scoped to `req.user.userId` (no cross-user OTP trigger).
- All `X-Permission-Version` updates trigger immediate permission refresh on both CMS and Mobile (including native XHR uploads).
