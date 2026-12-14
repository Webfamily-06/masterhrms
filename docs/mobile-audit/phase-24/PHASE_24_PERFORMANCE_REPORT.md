# MASTERHRMS Phase 24 — Performance Report

**Date:** 2026-12-14  
**Scope:** Measured build, bundle, test, route-launch, and API response timings observed during Phase 24 QA.

---

## 1. Observed Runtime & Build Performance Metrics

| Metric / Operation | Measured Value | Environment / Scope |
| :--- | :--- | :--- |
| **Expo Web Bundle Compile** | `51,510 ms` (`2,085` modules bundled, `90` assets) | Metro bundler cold cache rebuild (`npx expo export --platform web`) |
| **Playwright Route Navigation (`320x568`)** | `1,619 ms` avg across 5 routes | Chromium against local HTTP static export (`127.0.0.1`) |
| **Playwright Route Navigation (`360x800`)** | `1,649 ms` avg across 5 routes | Chromium against local HTTP static export (`127.0.0.1`) |
| **Playwright Route Navigation (`390x844`)** | `1,512 ms` avg across 5 routes | Chromium against local HTTP static export (`127.0.0.1`) |
| **Playwright Route Navigation (`430x932`)** | `1,510 ms` avg across 5 routes | Chromium against local HTTP static export (`127.0.0.1`) |
| **Playwright Route Navigation (`768x1024`)** | `1,737 ms` avg across 5 routes | Chromium against local HTTP static export (`127.0.0.1`) |
| **Android Emulator Deep-Link Warm Launch** | `75 ms` (`WaitTime: 75 ms` via `am start -W`) | `Pixel_10a` (`emulator-5554`), `masterhrms://hr/payroll/runs` |
| **Backend Full Vitest Suite (`52` files, `409` tests)** | `42.50s` total runner wall duration | Vitest v2.1.9 on Node.js (`server/`) |

---

## 2. Caching, Bundle & Query Discipline Check
- `appQueryClient` (`React Query`) is cleared/synchronized on `/api/v1/mobile/bootstrap` hydration inside `mobile-app/app/_layout.tsx`.
- Logout clears offline queue (`clearOfflineQueue`), SecureStore session keys, and AsyncStorage search history keys (`DEF-24-03`) so cross-user stale tenant/search data does not persist across account switches.
- Cold physical-device TTI and scrolling frame timings on mid-tier Android hardware with dense employee lists require interactive physical-device profiling after rebuilding the native release APK.
