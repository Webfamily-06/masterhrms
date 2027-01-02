# Unverified, Blocked & Open Backlog Items

**Timestamp:** `2027-01-02T11:36:00+05:30`  
This register honestly lists every scope **not** verified in this browser validation cycle and every open dependency or backlog item.

## 1. Environment & Safety-Gated Unverified Scope
| Category | Detail | Required Unblock Action |
|---|---|---|
| **Live Mutating E2E CRUD Workflows** | `.env` and `server/.env` both point to shared production Supabase (`aws-0-ap-south-1.pooler.supabase.com:6543`). Mutating workflows (approvals, payroll commits, attendance punches, leave submissions, recruitment writes, onboarding writes) were **intentionally blocked** via route mocks (`403` on non-GET). | Provision an isolated staging Supabase/PostgreSQL database before executing live mutating E2E CRUD suites. |
| **Physical iOS & Android Device Testing** | Native biometrics (Face ID / Touch ID / BiometricPrompt), native camera/media uploads, native background GPS geofencing, WebRTC hardware audio routing, and live APNs/FCM push delivery were **not executed on physical devices**. | Execute on real iOS/Android test devices after `DEP-004` provisioning. |
| **Firefox & WebKit Browser Engines** | Local Playwright cache lacks Firefox and WebKit executables (`firefox`, `webkit`, `mobile-iphone-14` launch errors). | Run `npx playwright install` on CI/QA host and re-run `production-smoke.spec.ts` & `phase10-production-readiness.spec.ts`. |

## 2. Open External Dependencies (Separate From Owned Code)
- **`DEP-001` (OPEN):** Cloudflare R2 token rotation, physical key escrow, production media archive, and Supabase Pro/PITR decision.
- **`DEP-003` (OPEN):** Upstash Redis provisioning and PII encryption key rotation.
- **`DEP-004` (OPEN):** Expo EAS `projectId` configuration and FCM/APNs push credentials.
- **`DEP-005` (OPEN):** SAML IdP, Aadhaar eSign vendor, ISO PAD provider, and DPDP legal sign-off.
- *Closed DB Gate:* **`DEP-002`** remains **`CLOSED — VERIFIED_COMPLETED`** (earlier Supabase migrations + `AUDIT-005` trigger already verified).

## 3. Open Browser-Validation Defects (`0` Total — `14 / 14` Fixed & Verified)
All **14** browser-validation defects (`2` P1, `1` P2, `11` P3) logged across Phases 0–10 have been fixed and re-verified (`0` P0, `0` P1, `0` P2, `0` P3 open):
- Closed in final P3 pass: `P2-VAL-003`, `P3-VAL-001`, `P3-VAL-002`, `P6-VAL-001`, `P7-VAL-001`, `P10-VAL-001`.

Tracked authoritatively in [15-defect-register.csv](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-final-browser-validation/15-defect-register.csv).
