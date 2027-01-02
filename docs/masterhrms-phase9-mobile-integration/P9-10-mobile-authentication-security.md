# Phase 9 — Mobile Authentication & Security

- **`P9-MOB-002`:** `useAppStore.signOut()` now resets observed `X-Permission-Version` and awaits `revokeDevicePushToken()` (3s timeout guard) **BEFORE** deleting `STORAGE_KEYS.AUTH_TOKEN` from `expo-secure-store`.
- Single-flight refresh token rotation via `POST /api/v1/auth/refresh`.
- Zero hardcoded secrets, zero direct DB access, zero client-side RBAC bypasses.
