# MASTERHRMS — Batch CB-3 Multilingual Localization Coverage Report (`FIX-047`)

**Audit Date:** 2026-12-29  
**Supported Initial Languages:** `6` — English (`en`, Default), Tamil (`ta`), Hindi (`hi`), Malayalam (`ml`), Telugu (`te`), Kannada (`kn`)  
**Architecture:** Centralized extensible `LANGUAGE_REGISTRY` (`CMS/src/lib/i18n/registry.ts` & `mobile-app/utils/locales/index.ts`) + separated per-locale translation modules + automatic English fallback.

---

## 1. Quantitative Dictionary Coverage Summary

| Surface | Keys Before CB-3 | New Keys Added | Total Canonical Keys | `en` | `ta` | `hi` | `ml` | `te` | `kn` | Missing Keys |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **CMS Web Application** | `40` | `+112` | **`152`** | `152` (100%) | `152` (100%) | `152` (100%) | `152` (100%) | `152` (100%) | `152` (100%) | **`0`** |
| **Expo Mobile App** | `16` | `+21` | **`37`** | `37` (100%) | `37` (100%) | `37` (100%) | `37` (100%) | `37` (100%) | `37` (100%) | **`0`** |
| **Combined Total** | `56` | `+133` | **`189`** | **`189`** | **`189`** | **`189`** | **`189`** | **`189`** | **`189`** | **`0`** |

- **Total Verified Dictionary Translations:** `189 × 6 = 1,134` localized entries (`912` CMS + `222` Mobile).

---

## 2. Translation Key Domain Breakdown (CMS — 152 Keys)

| Domain Namespace | Key Count | Coverage Focus |
|---|---:|---|
| `nav.*` | `24` | ESS & HR primary sidebar routes (Dashboard, Employees, Recruitment, Onboarding, Attendance, Leave, Shifts, Payroll, Expenses, Assets, Performance, Learning, Reports, Settings, Organization) |
| `action.*` | `26` | Primary & secondary buttons (Check In/Out, Apply Leave, Download Payslip, Submit Claim, Save, Cancel, Submit, Confirm, Edit, Delete, Search, Filter, Export, Reset, Back, Next, Retry, Close, Refresh, View, Add, Approve, Reject, Load More) |
| `status.*` | `16` | Attendance, approval, workflow, and consent badges (Present, Absent, On Leave, Half Day, Late, Pending, Approved, Rejected, Active, Inactive, Draft, Completed, In Progress, Granted, Declined, Withdrawn) |
| `dashboard.*` | `6` | Workforce dashboard KPIs, quick actions, recent activity |
| `employees.*` | `12` | Directory title/subtitle, search/empty/loading states, code/department/designation/branch/manager |
| `recruitment.*` & `onboarding.*` | `5` | Recruitment, candidates, interviews, offers, onboarding |
| `kiosk.*` & `attendance.*` | `8` | Kiosk check-in/check-out interpolation (`{{time}}`), smart attendance, regularizations, overtime, WFH |
| `leave.*` | `8` | Leave applications, balances, encashment, form labels |
| `shifts.*` | `7` | Shift templates, roster planner, day/night shifts, create shift |
| `payroll.*` & `payslip.*` | `13` | Payroll & bank disbursement + complete Indian payslip earnings & statutory labels (Basic, HRA, Special, Gross, Deductions, Net Pay, EPF, ESI, PT, TDS) |
| `assets.*` & `expenses.*` | `7` | Asset inventory, assignment, transfer, expense claims, amount, category |
| `performance.*`, `reports.*`, `settings.*` | `7` | Goals/OKRs, reviews, reports, settings, language selector labels |
| `consent.*`, `validation.*`, `empty.*`, `dialog.*`, `notify.*` | `13` | DPDP biometric consent titles/buttons/fallback, form validation, empty/loading states, delete confirmation, toast notices |

---

## 3. Screens & Shared Components Verified Wired

### Completed / Wired Surfaces (`11` CMS + `1` Mobile Core Layout)
1. **Workspace Shell (`CMS/src/components/layout/WorkspaceShell.tsx`):** Hosts registry-driven `IndianLocaleSwitcher` globally across workspace pages.
2. **HR & ESS Sidebar Navigation (`CMS/src/components/dreams-sidebar.tsx`):** `resolveSidebarLocaleLabel()` covers `25` HR and Employee Self-Service routes across all 6 languages.
3. **Public Registration Header (`CMS/src/components/auth/PublicRegistrationWizard.tsx`):** Exposes `IndianLocaleSwitcher` on `/register`.
4. **Shop-Floor Attendance Kiosk (`CMS/src/app/(workspace)/hr/attendance/kiosk/page.tsx`):** Title, subtitle, check-in/out actions, and `{{time}}` interpolation.
5. **Employee Payslips (`CMS/src/app/(workspace)/me/payroll/payslips/page.tsx`):** Payslip header, earnings, statutory deductions (EPF/ESI/PT/TDS), and net take-home labels.
6. **Smart Attendance (`CMS/src/app/(workspace)/me/attendance/smart/page.tsx`):** Page header + localized DPDP consent integration.
7. **DPDP Biometric Consent Modal & Fallback Card (`CMS/src/components/privacy/dpdp-biometric-consent-modal.tsx`):** Title, Agree & Continue, Decline, Withdraw, Close, and Fallback header.
8. **Shared `EmployeeCombobox` (`CMS/src/components/ui/employee-combobox.tsx`):** Search placeholder, searching state, empty state, error/retry, and Load More across all 15 screens using `EmployeeCombobox`.
9. **Employee Directory (`CMS/src/app/(workspace)/hr/employees/page.tsx`):** Directory header, description, and total employees badge.
10. **Leave Applications (`CMS/src/app/(workspace)/hr/leave/applications/page.tsx`):** Page header and description + localized `EmployeeCombobox`.
11. **Shifts & Rosters (`CMS/src/app/(workspace)/hr/attendance/shifts/page.tsx`):** Page header, description, active badge, and Create Shift CTA.
12. **Expo Mobile Tab Bar (`mobile-app/app/(tabs)/_layout.tsx`):** All primary and secondary tabs translated across `en`, `ta`, `hi`, `ml`, `te`, `kn`.

### Honest Accounting of Remaining Hardcoded Strings (Not 100% Full-App Screen Copy)
- While dictionary key parity across all **6** languages is **100.0% (`0` missing keys)** and the extensible architecture requires zero redesign, deep screen-body paragraphs, table column headers, secondary form labels, and modal copy across MasterHRMS's remaining ~150+ secondary ERP/HRMS/POS/CRM screens remain in English and are tracked transparently as incremental copy migration rather than falsely claimed as 100% full-app screen coverage.

---

## 4. Future Language Onboarding Procedure (Zero Framework Redesign)

To add a 7th language (e.g., Marathi `mr`, Bengali `bn`, or Gujarati `gu`):
1. Create `CMS/src/lib/i18n/locales/mr.ts` exporting `export const mr: Record<TranslationKey, string> = { ... }` (TypeScript enforces 100% key parity at compile time).
2. Add `"mr"` to `SupportedLocaleCode` and append its metadata entry (`code`, `name`, `nativeName`, `shortLabel`, `bcp47`, `dir`, `script`, `enabled: true`) in `CMS/src/lib/i18n/registry.ts`.
3. Import and map `mr` in `CMS/src/lib/i18n/locales/index.ts`.
4. Mirror steps 1–3 in `mobile-app/utils/locales/mr.ts` and `mobile-app/utils/locales/index.ts`.
5. Run `npx vitest run CMS/src/tests/cb3-cms-contracts.test.ts` to verify 100% key parity and interpolation automatically.
**No UI components, switchers, hooks, or route files require modification.**
