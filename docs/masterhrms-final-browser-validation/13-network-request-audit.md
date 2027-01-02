# Network Request & API Probe Audit (Phases 0–10)

**Timestamp:** `2027-01-02T11:36:00+05:30`  
**Targets:** Next.js CMS (`http://localhost:3000`), Express API (`http://127.0.0.1:4000`), Expo Web (`http://localhost:8081`).

## 1. Confirmed Network Defect Found & Fixed
- **`P0-VAL-001` (P2, FIXED_VERIFIED):** Every marketing page (`/`, `/careers`, `/faq`) previously issued **`6×` duplicate `GET /api/cms/pages/system-platform-settings`** requests (`footer.tsx`, `footer-bottom.tsx`, `footer-social-links.tsx` doubled by React StrictMode).
  - **Fix:** Added shared 60s TTL + in-flight deduplicating `fetchPlatformSettingsCached()` in `CMS/src/components/shared/layout/footer/platform-settings-cache.ts`.
  - **Verification (Re-confirmed in Phase 10 DevTools MCP trace on `/`):** `11` total document/fetch/SW requests, **`1×` `GET /api/cms/pages/system-platform-settings [200]`**, **`0` failed requests**.

## 2. Phase 10 Homepage Network Snapshot (`http://localhost:3000/`)
| Method | URL | Status |
|---|---|---:|
| `GET` | `http://localhost:3000/` | `200` |
| `GET` | `http://localhost:3000/api/cms/pages/home` | `200` |
| `GET` | `http://localhost:3000/api/billing/public-plans` | `200` |
| `GET` | `http://localhost:3000/api/cms/testimonials` | `200` / `304` |
| `GET` | `http://localhost:3000/api/cms/faqs` | `200` / `304` |
| `GET` | `http://localhost:3000/api/cms/pages/system-platform-settings` *(deduplicated)* | `200` |
| `GET` | `http://localhost:3000/api/cms/pages/footer` | `200` |
| `GET` | `http://localhost:3000/sw.js` | `304` |

*(Note: `billing/public-plans`, `testimonials`, and `faqs` appear twice in dev mode due to React 19 StrictMode double-mount; second calls hit `304 Not Modified` where ETags apply.)*

## 3. Live Unauthenticated API & Security Probes Summary (`75+` Total Across Phases 1–9)
| Phase | Count | Verified Behavior |
|---|---:|---|
| Phase 1 (Core Security) | `10` | Protected APIs `401` (`X-Request-Id`, `0` stack leaks); disallowed CORS `403 CORS_DISALLOWED` |
| Phase 2 (Super Admin) | — | Protected `/super` APIs `401`; public `system-platform-settings` exposes `21` branding keys, `0` secrets |
| Phase 3 (Company Admin) | `8` | All `8/8` protected tenant APIs → `401` |
| Phase 4 (HR Core) | `8` | All `8/8` protected HR Core APIs → `401` |
| Phase 5 (Manager Portal) | `6` | All `6/6` protected Manager APIs → `401` |
| Phase 6 (Employee ESS) | `8` | All `8/8` protected `/api/v1/me/*` APIs → `401` |
| Phase 7 (Extended Enterprise) | `8` | All `8/8` protected enterprise APIs → `401` |
| Phase 8 (API Finalization) | `26` | Health `200` (`nosniff`, `DENY`, CSP); legacy/v1 parity `401`; `POST /api/docs/execute` `401`; malformed JSON `400 BAD_REQUEST`; `GET /api/qz/certificate` `503 QZ_NOT_CONFIGURED`; CORS allowed `200`/`204` vs disallowed `403 CORS_DISALLOWED` |
| Phase 9 (Mobile APIs) | `10` | All `10/10` protected mobile/device/notification APIs → `401` |

## 4. Expected / Non-Canonical `404` Observations
- `GET /api-docs` → `404` (expected; canonical explorer is `/developer`, which calls `GET /api/docs/metadata [200]`).
- `GET /me/expenses` → `404` (logged as **`P6-VAL-001`**, `OPEN_P3`; canonical route is `/me/payroll?tab=reimbursements`).
- `GET /hr/posh-compliance` → `404` (logged as **`P7-VAL-001`**, `OPEN_P3`; canonical routes are `/hr/compliance/posh-calendar` and `/me/posh`).

## 5. Production Write Safety Check
All route-mocked Chromium sessions intercepted and blocked non-GET API calls with `403` (allowing only stateless `POST /api/auth/handoff-code` mocks returning `200 {"success":true}`). **Zero mutating requests hit the shared production Supabase database.**
