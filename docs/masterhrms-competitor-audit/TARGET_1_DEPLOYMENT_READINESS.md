# MASTERHRMS — Target 1 Deployment Readiness & Rollout Guide

**Prepared:** 2026-12-29  
**Deployment Status:** **READY FOR STAGING → PRODUCTION DEPLOYMENT** (Pending explicit user release approval; zero production actions taken during this sprint).

---

## 1. Release Readiness Classification by FIX ID

### Group 1 — Zero-Migration Code-Only Releases (Safe for Immediate Staging & Production Deploy)
These **28 completed items** require **zero database migrations**, **zero new paid services**, and **zero breaking environment variable changes**:

| Batch | FIX IDs | Deployment Impact | Backward Compatibility |
|---|---|---|---|
| Batch 1 | `FIX-030`, `FIX-044`, `FIX-045` | Outbox consumer sync, CMS/Mobile OCR + R2 receipt upload, HR Dashboard & Notification alignment | 100% backward-compatible (existing records & `.alerts` fallback preserved) |
| Batch 2 | `FIX-054`, `FIX-055`, `FIX-056`, `FIX-057` | Opt-in attendance policy enforcement, Leave policy guards, Job Grades & Org Tree UI, ATS Resume Parser / Offer CTC PDF / Requisitions | 100% safe: `FIX-054` never activates blocking for existing tenants lacking explicit policy config |
| Batch 3 | `FIX-059`, `FIX-060`, `FIX-061`, `FIX-063`, `FIX-064` | Isolated SCORM R2 extraction + live LMS PDF/CSV, Asset transfer/WDV/F&F recovery, Helpdesk escalation rules + CSAT modal, Custom Report Builder, Retroactive EPF/ESI arrears | Uses existing approved Wave 4 tables (`helpdesk_escalation_rules`, `report_definitions`, `payroll_arrear_entries`) |
| Batch 4 | `FIX-065`, `FIX-066`, `FIX-067`, `FIX-075`, `FIX-076` | Canonical `role_templates` + `/super/roles`, Multi-role assignment + escalation guard, Self-only DSAR `/me/privacy/*`, EmployeeService field sync + reactivation seat lock, 19 lifecycle notifications | Uses approved `role_templates` & tenant settings; existing roles/logins unaffected |
| Batch 5 | `FIX-077`, `FIX-078` | Job publish approval guard, Atomic unexpired offer acceptance, Step 5 optional upload, Edit Wizard org cascade, Employee 360 Personal vs Login Email | Existing approved jobs & valid sent offers remain unaffected |
| Batch 6 | `FIX-079`, `FIX-088` | 313 `DatePickerInput` migrations, unused CSS & `react-day-picker` removal, canonical permission migration + backward-compatible aliases | `DEPRECATED_PERMISSION_ALIASES` preserves 100% compatibility with existing DB `RolePermission` rows |
| Batch 7 | `FIX-022`, `FIX-042`, `FIX-043`, `FIX-046`, `FIX-047` | 61 tenant-scoped files migrated to `proxiedPrisma`, `EmployeeCombobox`/`FormField`, `TenantSuiteSwitcher`, `confirmBankAccount` & `.strict()` CSV, EN/TA/HI localization | `confirmBankAccount` is optional for legacy API clients; Suite Switcher defaults to `"all"`; i18n defaults to `"en"` |
| Batch 8 | `FIX-069`, `FIX-070`, `FIX-071` (telemetry headers) | 151 bounded `findMany()` caps, `/me/leave` pagination, 116 `variant="modal"` dialogs, RFC-8594 deprecation headers on legacy duplicate mounts | Zero breaking payload changes; `X-Total-Count` & `Deprecation` are non-breaking response headers |

---

## 2. Staged Database Migration Proposals (DO NOT AUTO-EXECUTE)

| Migration File | Related FIX | Purpose | Safety Review |
|---|---|---|---|
| `server/prisma/migrations/staged_fix066_multi_role_proposal.sql` | `FIX-066` | Widens `user_role_assignments` unique index from `(user_id, tenant_id)` to `(user_id, role_id, tenant_id)` | Non-destructive (`CREATE UNIQUE INDEX` before dropping old constraint); optional enhancement while app-level multi-role bridge works today |

---

## 3. Recommended Pre-Production Rollout Checklist

1. **Staging Deploy & Smoke Test:**
   - Run `npm --prefix CMS install --package-lock-only` (if updating lockfile after removing unused `react-day-picker`), then run `npm run build` across `CMS/` and `server/`.
   - Verify `/super/roles` seeds and displays all 8 canonical `role_templates` (`super_admin`, `tenant_admin`, `hr_admin`, `payroll_admin`, `recruiter`, `department_head`, `manager`, `employee`).
   - Verify `/me/privacy/export` and `/me/privacy/erasure-request` under an employee session (confirm masked PAN/Aadhaar, `legalHoldApplied: true`, `autoDeletedRecords: 0`).
   - Verify `/smart-reports` Custom Report Builder preview, CSV formula escaping, and PDF download.
   - Verify `/hr/employees/new` and `/hr/employees/[id]/edit` (`confirmBankAccount`, cascading Branch→Department→Designation, `EmployeeCombobox`, optional Step 5 upload).
   - Verify `/me/leave/applications` pagination and `DatePickerInput` behavior across Chrome & mobile viewports.
   - Verify `TenantSuiteSwitcher` (Tenant Admin header) and `IndianLocaleSwitcher` (`EN` / `தமிழ்` / `हिन्दी`) across ESS, Kiosk, and Payslips.
2. **Rollback Plan:**
   - All Target 1 changes are purely additive/code-level with zero irreversible DB migrations. Rolling back is a standard Git revert / previous container/Vercel deployment re-promotion with zero data loss.
3. **Separate Explicit Approvals Still Required (Outside Target 1):**
   - `FIX-017` production PII key rotation & backfill execution.
   - `FIX-035` paid/licensed PAD vendor selection, DPDP sign-off, and private VPC face-service deployment.
   - Category B additive DB migrations (`FIX-025`, `028`, `031`, `039`, `053`, `058`, `062`) and optional `staged_fix066_multi_role_proposal.sql`.
   - `FIX-071` final legacy router & dead-page removal PR after deprecation telemetry verifies zero production traffic.
