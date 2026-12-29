# CB-5 CMS Component & Form Test Coverage Report (FIX-073)

**Date:** 2026-12-29
**Runner:** Vitest `2.1.9` via `CMS/vitest.config.ts` (`Push-Location CMS ; npm test`) + Legacy `node:test` (`npm run test:legacy`)

## 1. CMS Vitest Suite Results (7 Files — 33/33 Passed)
| Test File | Status | Tests | Areas Covered |
|---|---|---:|---|
| `src/tests/cb5-employee-forms.test.tsx` *(New)* | **PASS** | 3 | Employee Create/Edit RHF `zodResolver` (required, email, PAN, IFSC, DOB 18+, bank mismatch), live SSR render of `EmployeeCombobox` (`role="combobox"`, `min-h-11`, `text-base`, 6 languages), paste-protected `confirmBankAccount`, Resume/Photograph client MIME & size guards |
| `src/tests/cb5-leave-attendance-shift-forms.test.tsx` *(New)* | **PASS** | 3 | Leave application validation (inverted date range, min reason), Overnight Shift validation (22:00→06:00, uppercase code, break < duration), Attendance regularization validation, CMS pagination & 6-language i18n wiring |
| `src/tests/cb5-payroll-asset-expense-forms.test.tsx` *(New)* | **PASS** | 3 | Payroll input bounds, Asset assignment validation, Expense claim OCR/MIME/10 MB size guards, live SSR render of `AadhaarEsignStatusBar`, fail-closed bank payout status wiring |
| `src/tests/cb5-approval-dialogs-rbac-i18n.test.tsx` *(New)* | **PASS** | 3 | Live SSR render of `IndianLocaleSwitcher`, `NonBiometricFallbackCard`, `PublicRegistrationWizard`, `DpdpBiometricConsentModal` (never preselected), modal approval/rejection dialogs, mandatory rejection reason, SAML SSO RBAC UI, 100% 6-language key parity |
| `src/tests/cb1-cb4-cms-contracts.test.ts` | **PASS** | 13 | CB-1/CB-4 CMS contracts & 9 legacy caller migrations |
| `src/tests/cb2-cms-contracts.test.ts` | **PASS** | 3 | CB-2 fail-closed bank payout, eSign, SAML UI contracts |
| `src/tests/cb3-cms-contracts.test.ts` | **PASS** | 5 | CB-3 registration wizard, DPDP consent, EmployeeCombobox 15-screen rollout & 6-language localization |
| **CMS Vitest Total** | **7/7 PASS** | **33** | **0 failed, 0 skipped; `tsc --noEmit` = 0 errors; ESLint = 0 errors** |

## 2. Preserved Legacy `node:test` CMS Suite (10 Files)
- Command: `Push-Location CMS ; npm run test:legacy`
- Result: `44/50` passed, `6` pre-existing calendar/shell assertion drifts (preserved without deleting or weakening).
