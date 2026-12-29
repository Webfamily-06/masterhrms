# MASTERHRMS — Batch CB-3 Language Switching & Localization QA Tests (`FIX-047`)

**Verification Date:** 2026-12-29  
**Test Suite:** `CMS/src/tests/cb3-cms-contracts.test.ts` + `server/src/tests/target1-batch7.test.ts` + `npm --prefix CMS run typecheck` + `mobile-app` `tsc --noEmit`

---

## 1. Automated Language Switching & Resolution Test Matrix

| # | Test Scenario | Input / Action | Verified Outcome | Status |
|---|---|---|---|---|
| 1 | Registry lists all 6 initial languages | `LANGUAGE_REGISTRY` & `MOBILE_LANGUAGE_REGISTRY` | Exact order: `["en", "ta", "hi", "ml", "te", "kn"]` (`getRegisteredLanguages().length === 6`) | **PASS** |
| 2 | Switch to Tamil (`ta`) | `translateHr("ta", "payslip.netPay")` | `"நிகரச் சம்பளம்"` | **PASS** |
| 3 | Switch to Hindi (`hi`) | `translateHr("hi", "payslip.netPay")` | `"शुद्ध देय वेतन"` | **PASS** |
| 4 | Switch to Malayalam (`ml`) | `translateHr("ml", "payslip.netPay")` | `"അറ്റ ശമ്പളം"` | **PASS** |
| 5 | Switch to Telugu (`te`) | `translateHr("te", "payslip.netPay")` | `"నికర వేతనం"` | **PASS** |
| 6 | Switch to Kannada (`kn`) | `translateHr("kn", "payslip.netPay")` | `"ನಿವ್ವಳ ವೇತನ"` | **PASS** |
| 7 | BCP-47 regional tag normalization | `resolveLocaleCode("ta-IN")`, `resolveLocaleCode("kn_IN")` | Resolves cleanly to `"ta"` and `"kn"` | **PASS** |
| 8 | Unsupported locale automatic English fallback | `resolveLocaleCode("fr-FR")`, `translateHr("de", "nav.employees")`, `translateMobile("es", "tabs.home")` | Falls back to `"en"` -> `"Employees"`, `"Home"` | **PASS** |
| 9 | Missing key safe fallback | `translateHr("ml", "nonexistent.key", "Safe Fallback")` | Returns `"Safe Fallback"` without throwing | **PASS** |
| 10 | Interpolation across all 6 scripts | `translateHr(code, "kiosk.checkedIn", undefined, { time: "09:15 AM" })` for `en, ta, hi, ml, te, kn` | All 6 outputs embed `"09:15 AM"` and strip `{{time}}` completely | **PASS** |
| 11 | Mobile 6-language translation | `translateMobile("ml", "tabs.time")`, `translateMobile("te", "tabs.pay")`, `translateMobile("kn", "tabs.home")` | Returns `"ഹാജർ"`, `"వేతనం"`, `"ಮುಖಪುಟ"` | **PASS** |
| 12 | Registry-driven Switcher UI | Inspect `IndianLocaleSwitcher.tsx` | Calls `getRegisteredLanguages()`, `min-h-11` trigger & options, zero hardcoded language branches, persists via `localStorage` + custom event + `document.documentElement.lang` | **PASS** |
| 13 | Secondary screen integration | Inspect 9 CMS screens + `mobile-app/app/(tabs)/_layout.tsx` | All consume `useIndianLocale()` / `translateMobile()` cleanly with `0` TS/ESLint errors | **PASS** |
| 14 | Dictionary secret-leak hygiene | Regex scan across serialized `LOCALE_BUNDLES` | Zero API keys, tokens, or secrets present | **PASS** |

---

## 2. Browser / Visual Layout Note

- Live Playwright E2E browser screenshots were not captured during this code-only sprint because no staging/live environment deployment occurred. All Unicode script rendering uses system UTF-8 fonts with flexible wrapping (`truncate` / `flex-wrap` / `min-h-11` tap targets) and `document.documentElement.lang` updated dynamically to the active BCP-47 tag (`en-IN`, `ta-IN`, `hi-IN`, `ml-IN`, `te-IN`, `kn-IN`).
