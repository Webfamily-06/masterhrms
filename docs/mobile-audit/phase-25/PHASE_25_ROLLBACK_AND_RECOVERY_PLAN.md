# MASTERHRMS Phase 25 — Rollback & Recovery Plan

**Date:** 2026-12-14  
**Scope:** Mobile binaries (`Android` / `iOS`), Web CMS (`Next.js`), API Backend (`Express`), and PostgreSQL (`Supabase`).

---

## 1. Trigger Conditions for Immediate Rollback

- Authentication regression, elevated `5xx` rate on `/api/v1/auth/login` or `/api/v1/mobile/bootstrap`, or Startup Crypto Audit failure (`validateStartupCryptoConfig()`).
- Cross-tenant isolation failure, RBAC bypass, or broken add-on entitlement enforcement.
- Elevated mobile crash rate (`logcat` native crash / ANR) on cold launch, biometric unlock, or WebRTC calls.

---

## 2. Component Rollback Procedures

### A. Mobile Application (Android / iOS)
1. **Staged Rollout Halt:** Pause Google Play / App Store staged rollout immediately (`0%` new upgrades).
2. **Version Recovery:** Because mobile OS package managers disallow downgrading `versionCode`, publish a hotfix release with incremented `versionCode` built from the last known good Git tag/commit (`git tag`) or revert only the offending commit cleanly.
3. **Emergency Kill Switch / Runtime Protection:** Keep previous API version contracts (`/api/v1/*`) backward-compatible so existing `v2.0.x` clients keep functioning during hotfix rollout.

### B. Backend & CMS (Vercel / Node.js Hosting)
1. **Instant Deployment Alias Revert:** In Vercel project dashboard/CLI, promote the previous verified production deployment alias (`instant rollback`, zero rebuild wait).
2. **Environment Variable Restoration:** Retain versioned secret history in password vault / Vercel Environment UI; never reuse corrupted/compromised keys without updating `STORAGE_ENCRYPTION_KEY_RING` for seamless legacy blob decryption.

### C. PostgreSQL Database (`Supabase`)
1. **Before Rollback:** Never execute `prisma migrate reset` or destructive `DROP TABLE` against customer data.
2. **Additive Changes:** All recent RBAC/add-on migrations (`20261214000000_addon_master_control_and_rbac_overrides`) are strictly additive (`Super Admin override` + `UserPermissionOverride`); previous server builds remain schema-compatible if new columns are nullable/defaulted.
3. **Point-in-Time / Snapshot Restore:** Only in catastrophic data corruption, restore the verified pre-release snapshot/PITR taken per `PHASE_25_DATABASE_BACKUP_AND_MIGRATION_PLAN.md` in an isolated recovery check before switching traffic.
