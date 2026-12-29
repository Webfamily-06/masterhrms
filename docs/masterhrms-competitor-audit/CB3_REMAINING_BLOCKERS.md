# MASTERHRMS — Batch CB-3 Remaining Blockers & Transparent Follow-Up Register

**Updated:** 2026-12-29

| FIX ID | GAP ID | CB-3 Code-Only Scope | Remaining Blocker / Optional Tail | Required Action / Approval |
|---|---|---|---|---|
| **`FIX-041`** | `GAP-017` / `GAP-032` | **COMPLETE & VERIFIED** (5-step `/register` wizard, OTP cooldown/TTL/lockout/anti-enumeration, fail-closed Turnstile guard, duplicate protection, audited `202` pending queue — strictly OFF by default) | **External Credentials & Product Activation:** Production Cloudflare Turnstile `TURNSTILE_SITE_KEY`/`TURNSTILE_SECRET_KEY`, verified production SMTP sender, and approval to enable `SELF_SERVICE_SIGNUP_ENABLED=true` | Provision Turnstile & SMTP keys in production hosting env and explicitly approve activating self-service signup (plus optional Super Admin approval UI to convert queued requests into tenants). |
| **`FIX-035`** | `GAP-031` / `GAP-028` | **COMPLETE & VERIFIED** (Non-preselected DPDP consent modal, Setting+Audit consent/withdrawal API, `403 BIOMETRIC_CONSENT_REQUIRED` enrollment gate, HR read-only consent status without biometrics, and non-biometric fallback card) | **External Vendor / Legal / Infra:** Commercial ISO/IEC 30107-3 PAD provider, 100–200 volunteer FAR/FRR calibration, formal legal/DPO DPDP sign-off, and private VPC/mTLS deploy of `services/face-recognition/` *(optional future SQL table if million-row consent analytics are needed)* | Complete legal DPDP review, contract commercial PAD vendor, calibrate threshold, and deploy face-recognition service privately before enabling live biometric matching. |
| **`FIX-042`** | `GAP-042` | **COMPLETE & VERIFIED** (Hardened paginated `EmployeeCombobox` rolled out across 15 core & secondary HR/Leave/Shift/Attendance/Asset/Expense/Org/Lifecycle screens — 19 selectors) | **Optional Long-Tail Secondary Forms (10 low-traffic screens):** `hr/performance/{feedback,goals,pip,reviews,reviews/schedule}`, `hr/lifecycle/{terminations,complaints,trips,warnings}`, `hr/attendance/timesheets` still use static employee dropdowns | Optional future UX sweep; zero security or core workflow blockers. |
| **`FIX-047`** | `GAP-037` | **COMPLETE & VERIFIED** (Scalable 6-language registry `en`/`ta`/`hi`/`ml`/`te`/`kn`, separated locale modules, `152` CMS + `37` Mobile keys at `100.0%` key parity, dynamic `IndianLocaleSwitcher`, 25 sidebar routes & 9+ secondary screens wired) | **Optional Long-Tail Copy Translation:** Deep body/table/modal text across remaining ~150+ secondary ERP/HRMS screens remains in English (registry & locale framework require zero redesign) | Incrementally extract remaining screen copy into `locales/{en,ta,hi,ml,te,kn}.ts` as needed. |

---

## Strict Safety Confirmation

- **Zero database migrations executed** (zero Supabase DDL, zero Prisma migrate/push, zero raw SQL).
- **Zero Prisma schema or migration files modified** (`prisma validate` passed).
- **Zero production deployments or environment/secret changes.**
- **Zero paid vendors or external PAD infrastructure activated.**
- **Public registration remains disabled by default** (`SELF_SERVICE_SIGNUP_ENABLED !== "true"`).
- **Zero biometric data collected or exposed in consent/audit endpoints.**
- **Zero existing routes or pages deleted.**
