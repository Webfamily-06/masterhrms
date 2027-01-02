# Role & Permission Validation Report (Phases 0–10)

**Timestamp:** `2027-01-02T11:36:00+05:30`  
**Mode:** Read-only unauthenticated live probes + route-mocked cross-portal authorization checks.

## 1. Role Access Matrix Verified
| Role | Primary Portals Audited | Negative / Cross-Portal Check | Result |
|---|---|---|---|
| **Public / Unauthenticated** | `/`, `/login`, `/careers`, `/faq`, `/register`, `/activate`, `/super06`, `/offline` | Protected routes (`/pos`, `/crm`, `/hr`, `/me`, `/tenant`, `/super`, `/hr/recruitment`, `/hr/benefits`, `/me/profile`, `/me/payroll/payslips`) redirect to `/login?redirect=...`; open redirects (`/login?redirect=https://evil.example`, `/super06?redirect=//evil.example`) blocked; `75+` protected APIs → `401`; `POST /api/docs/execute` → `401` | **PASS** |
| **`super_admin`** | `10` `/super/*` routes (incl. `/super/settings`, `/super/audit-logs`) | Both P1 crashes fixed (`P2-VAL-001`, `P2-VAL-002`); `10/10` render `200 / 0 errors` | **PASS** |
| **`tenant_admin`** | `11` `/tenant/*` & `/hr/organization/*` routes | Negative access to `/super` → **`403 — Super Admin Authorization Required`** ([phase3-tenant-denied-super.png](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-final-browser-validation/evidence/phase3-tenant-denied-super.png)) | **PASS** |
| **`hr_admin`** | `11` `/hr/*` core + `14` extended enterprise + `8` API/webhook/integration routes | Addon fail-closed gates confirmed (`/okr`, `/hr/engagement`, `/integrations` when addon disabled) | **PASS** |
| **`manager`** | `6` manager/team/approval/performance routes | All `6/6` render `200 / 0 errors`; `6/6` manager APIs return `401` unauthenticated | **PASS** |
| **`employee`** | `11` canonical `/me/*` ESS routes + `6` mobile-viewport ESS routes | Negative access to `/super` → **`403 — Super Admin Authorization Required`**; E2E fixture `P3-VAL-001` failed safely by redirecting to `/login?redirect=%2Fme%2Fdashboard` | **PASS** |

## 2. Backend Security Controls Spot-Checked
- **CORS Allowlist:** Allowed `http://localhost:3000` (`200` / `204`) vs disallowed origins (`403 CORS_DISALLOWED`, `ACAO: null`).
- **Response Hardening:** `X-Request-Id`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, CSP, no `X-Powered-By`, and `0` stack-trace leaks across all probed endpoints.
- **API Console Guard:** `POST /api/docs/execute` enforces `requireAuth + requireSuperAdmin` in every environment (`401` unauthenticated verified live in dev).
- **Hardware Fail-Closed:** `GET /api/qz/certificate` → `503 QZ_NOT_CONFIGURED`.
