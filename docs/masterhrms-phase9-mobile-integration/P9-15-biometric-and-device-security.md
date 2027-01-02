# Phase 9 — Biometric & Device Security

- `services/biometric.ts` uses `expo-local-authentication` with `biometricsSecurityLevel: 'strong'` and `disableDeviceFallback: false`.
- Token-backed refresh vault stored exclusively in hardware-backed `expo-secure-store` (Keychain/Keystore); zero plaintext passwords and zero raw biometric data stored.
