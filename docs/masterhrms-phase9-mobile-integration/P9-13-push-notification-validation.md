# Phase 9 — Push Notification Validation

- `services/push-notifications.ts` implements Android notification channel setup, permission checks, Expo/FCM/APNs registration, debouncing, `getPushConfigDiagnostics()`, and `revokeDevicePushToken()`.
- **Sign-out Race Fixed (`P9-MOB-002`):** Token revocation now completes BEFORE clearing `AUTH_TOKEN`.
- **External Gate (`DEP-004` OPEN):** `app.json` has `extra.eas.projectId = null` and FCM/APNs credentials are not provisioned; no production delivery is claimed.
