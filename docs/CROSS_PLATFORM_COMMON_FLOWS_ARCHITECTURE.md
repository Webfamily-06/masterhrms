# MasterHRMS — Cross-Platform Common App Flows Architecture

## 1. Centralized Module Layout

```text
server/src/
  services/common-flows/
    version-policy.service.ts     # Strict semver parser/comparator + per-platform policy store
    bug-report.service.ts         # Zero-PII diagnostic scrubbing + BUG-YYYYMMDD-XXXXXX persistence
  routes/
    common-flows.routes.ts        # /public/version-policy, /common/bootstrap, /common/bug-reports, /super/version-policy

mobile-app/common-flows/
  version/version-controller.ts   # Semver check + Android Play Store / iOS App Store / Web reload adapter
  errors/error-mapper.ts          # Canonical HTTP 400–504 + Network + HRMS operational error mapper
  bootstrap/bootstrap-orchestrator.ts # Single-flight 13-step priority initializer
  bug-report/bug-report-service.ts    # Safe device/app/OS/network diagnostics collector
mobile-app/app/
  system-status.tsx               # Unified 14-mode status screen with animated EmptyState SVG slots
  sheets/bug-report.tsx           # Native iOS 26+ formSheet Bug Report workflow

CMS/src/common-flows/
  errors/error-mapper.ts          # Canonical Web HTTP 400–504 + HRMS operational error mapper
  permissions/browser-permissions.ts  # Real Browser Permission API + honest unsupported states
  version/VersionUpdateBanner.tsx # Web version mismatch & cache-invalidation banner (anti-refresh-loop)
  bug-report/BugReportDialog.tsx  # Reusable Web Bug Report modal & embedded form
  CommonFlowHost.tsx              # Mounted once in WorkspaceShell for all HR & Employee routes
```

## 2. Centralized 13-Step Initialization & Runtime Priority

```mermaid
flowchart TD
    S1["1. App Start & Splash"] --> S2["2. Config Init (/public/app-config)"]
    S2 --> S3["3. Semver Version Policy (/public/version-policy)"]
    S3 -->|minimum_version_block / force_update| BLOCK_VER["Hard Update Gate + Platform Store Redirect"]
    S3 -->|ok / deprecated| S4["4. Maintenance Policy Check"]
    S4 -->|HTTP 503 SYSTEM_MAINTENANCE| BLOCK_MAINT["Maintenance Screen (Retry + Offline Mode)"]
    S4 -->|operational| S5["5. Auth Restoration & Session Validation"]
    S5 -->|401 + refresh fail| BLOCK_AUTH["Session Expired -> Wipe Caches -> Sign In"]
    S5 -->|valid| S6["6. Unified Bootstrap (/common/bootstrap)"]
    S6 --> S7["7. Tenant Resolution & Super Admin Mobile Guard"]
    S7 --> S8["8. Server-Authoritative Subscription Lifecycle"]
    S8 --> S9["9. Profile, RBAC Roles, Permissions & Feature Flags"]
    S9 --> S10["10. Permission Evaluation & Workspace Navigation"]
```

## 3. Cross-Platform Adapters vs Shared Rules

- **Shared Rules (Server + Clients):** Semantic versioning (`major.minor.patch[-prerelease]`), HTTP 400–504 error classification, idempotent-only auto-retry policy, zero-PII diagnostic scrubbing, server-authoritative subscription & tenant validation, animated `<EmptyState appearance="filled" accent="primary" backdrop="floor" />` illustration slots.
- **Android Adapter:** `market://details?id=com.masterhrms.app` → HTTPS Play Store fallback → `store_unavailable` screen; Android runtime permissions + `announcements`/`maintenance`/`emergency` notification channels; hardware biometric lock; offline attendance punch buffer.
- **iOS Adapter:** App Store URL (`https://apps.apple.com/...`) → `store_unavailable` fallback; native `presentation: 'formSheet'` sheets; iOS permission descriptions in `app.json`; LocalAuthentication Face ID resume lock.
- **Web Adapter:** Browser `Notification` / `Geolocation` / `mediaDevices` APIs with explicit `unsupported` states for native-only features (Photo Gallery, Native Biometrics); `sessionStorage` anti-refresh-loop guard for stale asset cache invalidation; global `online`/`offline` listeners & `hrms:open-bug-report` trigger.
