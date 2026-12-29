import fs from "fs";
import path from "path";
import { describe, it, expect } from "vitest";
import {
  DEFAULT_LOCALE,
  LANGUAGE_REGISTRY,
  getRegisteredLanguages,
  isSupportedLocale,
  resolveLocaleCode,
} from "../lib/i18n/registry";
import { LOCALE_BUNDLES, auditLocaleParity } from "../lib/i18n/locales";
import { translateHr } from "../lib/i18n/indian-locales";
import {
  MOBILE_LANGUAGE_REGISTRY,
  auditMobileLocaleParity,
  translateMobile,
} from "../../../mobile-app/utils/i18n";
import {
  BIOMETRIC_CONSENT_POLICY_VERSION,
  DEFAULT_NON_BIOMETRIC_FALLBACKS,
} from "../lib/constants/biometric-consent";

const CMS_ROOT = path.resolve(__dirname, "../..");

describe("Batch CB-3 CMS & Mobile Contracts (FIX-041, FIX-035, FIX-042, FIX-047)", () => {
  // =========================================================================
  // FIX-041: Public Registration Wizard UI Contracts
  // =========================================================================
  it("FIX-041: /register mounts feature-gated 5-step PublicRegistrationWizard with OTP, Turnstile fail-closed notice & password controls", () => {
    const pageSrc = fs.readFileSync(path.join(CMS_ROOT, "src/app/register/page.tsx"), "utf8");
    expect(pageSrc).toContain("PublicRegistrationWizard");
    expect(pageSrc).not.toContain("redirect('/login')");

    const wizSrc = fs.readFileSync(
      path.join(CMS_ROOT, "src/components/auth/PublicRegistrationWizard.tsx"),
      "utf8"
    );
    expect(wizSrc).toContain("/auth/signup-status");
    expect(wizSrc).toContain("/auth/register/request-otp");
    expect(wizSrc).toContain("/auth/register/verify-otp");
    expect(wizSrc).toContain("/auth/register");
    expect(wizSrc).toContain("Step {step} of 5");
    expect(wizSrc).toContain("registration-disabled-card");
    expect(wizSrc).toContain("turnstile-unconfigured-notice");
    expect(wizSrc).toContain("TurnstileWidget");
    expect(wizSrc).toContain('action="public_register"');
    expect(wizSrc).toContain("min-h-11");
    expect(wizSrc).toContain("text-base");
  });

  // =========================================================================
  // FIX-035: DPDP Biometric Consent Modal & Non-Biometric Fallback Contracts
  // =========================================================================
  it("FIX-035: DPDP biometric consent modal never preselects consent, exposes fallback methods, and gates smart attendance enrollment", () => {
    expect(BIOMETRIC_CONSENT_POLICY_VERSION).toBe("DPDP-BIO-2026.1");
    expect(DEFAULT_NON_BIOMETRIC_FALLBACKS.map((f) => f.route)).toEqual([
      "/me/attendance",
      "/me/attendance/regularizations",
      "/hr/attendance/kiosk",
    ]);

    const modalSrc = fs.readFileSync(
      path.join(CMS_ROOT, "src/components/privacy/dpdp-biometric-consent-modal.tsx"),
      "utf8"
    );
    expect(modalSrc).toContain("useState(false)");
    expect(modalSrc).toContain("/v1/me/privacy/biometric-consent");
    expect(modalSrc).toContain("/v1/me/privacy/biometric-consent/withdraw");
    expect(modalSrc).toContain("agree-biometric-consent-btn");
    expect(modalSrc).toContain("decline-biometric-consent-btn");
    expect(modalSrc).toContain("withdraw-biometric-consent-btn");
    expect(modalSrc).toContain("view-privacy-notice-btn");
    expect(modalSrc).toContain("non-biometric-fallback-card");
    expect(modalSrc).toContain("min-h-11");

    const smartPageSrc = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/(workspace)/me/attendance/smart/page.tsx"),
      "utf8"
    );
    expect(smartPageSrc).toContain("DpdpBiometricConsentModal");
    expect(smartPageSrc).toContain("NonBiometricFallbackCard");
    expect(smartPageSrc).toContain("if (!hasBiometricConsent)");
  });

  // =========================================================================
  // FIX-042: EmployeeCombobox Hardening & 15-File Secondary Form Rollout
  // =========================================================================
  it("FIX-042: EmployeeCombobox supports pagination, active-only filter, keyboard nav, error/retry, and is adopted across 15 HR/Leave/Shift/Asset/Expense screens", () => {
    const comboSrc = fs.readFileSync(
      path.join(CMS_ROOT, "src/components/ui/employee-combobox.tsx"),
      "utf8"
    );
    expect(comboSrc).toContain('params.set("status", "active")');
    expect(comboSrc).toContain("includeInactive");
    expect(comboSrc).toContain("ArrowDown");
    expect(comboSrc).toContain("ArrowUp");
    expect(comboSrc).toContain("Escape");
    expect(comboSrc).toContain("action.loadMore");
    expect(comboSrc).toContain("action.retry");
    expect(comboSrc).toContain("min-h-11");
    expect(comboSrc).toContain("text-base");

    const adoptedFiles = [
      "src/app/(workspace)/hr/organization/departments/page.tsx",
      "src/app/(workspace)/hr/organization/manager-changes/page.tsx",
      "src/app/(workspace)/hr/leave/applications/page.tsx",
      "src/app/(workspace)/hr/leave/balances/page.tsx",
      "src/app/(workspace)/hr/leave/encashment-compoff/page.tsx",
      "src/app/(workspace)/hr/attendance/overtime/page.tsx",
      "src/app/(workspace)/hr/attendance/regularizations/page.tsx",
      "src/app/(workspace)/hr/attendance/shift-swaps/page.tsx",
      "src/app/(workspace)/hr/attendance/wfh/page.tsx",
      "src/app/(workspace)/hr/attendance/smart/page.tsx",
      "src/app/(workspace)/hr/assets/_tabs/inventory-tab.tsx",
      "src/app/(workspace)/expenses/page.tsx",
      "src/app/(workspace)/hr/lifecycle/promotions/page.tsx",
      "src/app/(workspace)/hr/lifecycle/transfers/page.tsx",
      "src/app/(workspace)/hr/lifecycle/resignations/page.tsx",
    ];
    for (const rel of adoptedFiles) {
      const content = fs.readFileSync(path.join(CMS_ROOT, rel), "utf8");
      expect(content, `${rel} must import and render EmployeeCombobox`).toContain("EmployeeCombobox");
    }
  });

  // =========================================================================
  // FIX-047: Scalable 6-Language Localization System (EN, TA, HI, ML, TE, KN)
  // =========================================================================
  it("FIX-047: registers all 6 languages (en, ta, hi, ml, te, kn) with 100% key parity across CMS & Mobile and clean English fallback", () => {
    expect(DEFAULT_LOCALE).toBe("en");
    expect(LANGUAGE_REGISTRY.map((l) => l.code)).toEqual(["en", "ta", "hi", "ml", "te", "kn"]);
    expect(getRegisteredLanguages()).toHaveLength(6);
    expect(MOBILE_LANGUAGE_REGISTRY.map((l) => l.code)).toEqual(["en", "ta", "hi", "ml", "te", "kn"]);

    // Exact 100% key parity check across all 6 CMS locale files
    const cmsAudit = auditLocaleParity();
    expect(cmsAudit.canonicalKeyCount).toBeGreaterThanOrEqual(120);
    expect(cmsAudit.allAtFullParity).toBe(true);
    for (const entry of cmsAudit.locales) {
      expect(entry.missingKeys, `CMS locale ${entry.code} missing keys`).toEqual([]);
      expect(entry.extraKeys, `CMS locale ${entry.code} extra keys`).toEqual([]);
      expect(entry.coveragePct).toBe(100);
    }

    // Exact 100% key parity check across all 6 Mobile locale files
    const mobileAudit = auditMobileLocaleParity();
    expect(mobileAudit.canonicalKeyCount).toBeGreaterThanOrEqual(30);
    expect(mobileAudit.allAtFullParity).toBe(true);
    for (const entry of mobileAudit.locales) {
      expect(entry.missingKeys, `Mobile locale ${entry.code} missing keys`).toEqual([]);
      expect(entry.coveragePct).toBe(100);
    }

    // Locale resolution, BCP-47 parsing, interpolation & safe English fallback
    expect(isSupportedLocale("ml")).toBe(true);
    expect(isSupportedLocale("te")).toBe(true);
    expect(isSupportedLocale("kn")).toBe(true);
    expect(isSupportedLocale("xx")).toBe(false);
    expect(resolveLocaleCode("ta-IN")).toBe("ta");
    expect(resolveLocaleCode("kn_IN")).toBe("kn");
    expect(resolveLocaleCode("fr-FR")).toBe("en");

    // Verify all 6 scripts translate real HR & interpolation keys cleanly
    expect(translateHr("en", "payslip.netPay")).toBe("Net Take-Home Pay");
    expect(translateHr("ta", "payslip.netPay")).toBe("நிகரச் சம்பளம்");
    expect(translateHr("hi", "payslip.netPay")).toBe("शुद्ध देय वेतन");
    expect(translateHr("ml", "payslip.netPay")).toBe("അറ്റ ശമ്പളം");
    expect(translateHr("te", "payslip.netPay")).toBe("నికర వేతనం");
    expect(translateHr("kn", "payslip.netPay")).toBe("ನಿವ್ವಳ ವೇತನ");

    for (const code of ["en", "ta", "hi", "ml", "te", "kn"] as const) {
      const msg = translateHr(code, "kiosk.checkedIn", undefined, { time: "09:15 AM" });
      expect(msg).toContain("09:15 AM");
      expect(msg).not.toContain("{{time}}");
    }

    // Unknown locale falls back to English; unknown key falls back to caller fallback or key safely
    expect(translateHr("de", "nav.employees")).toBe("Employees");
    expect(translateHr("ml", "nonexistent.key", "Safe Fallback")).toBe("Safe Fallback");
    expect(translateMobile("te", "tabs.pay")).toBe("వేతనం");
    expect(translateMobile("kn", "tabs.home")).toBe("ಮುಖಪುಟ");
    expect(translateMobile("ml", "tabs.time")).toBe("ഹാജർ");
    expect(translateMobile("es", "tabs.home")).toBe("Home");

    // Verify no secrets leaked into locale bundles
    const serialized = JSON.stringify(LOCALE_BUNDLES);
    expect(serialized).not.toMatch(/sk_live_|mhr_live_|BEGIN PRIVATE KEY|RAZORPAYX_/);
  });

  it("FIX-047: IndianLocaleSwitcher is registry-driven (zero hardcoded language branches) and wired across secondary CMS screens", () => {
    const switcherSrc = fs.readFileSync(
      path.join(CMS_ROOT, "src/components/layout/IndianLocaleSwitcher.tsx"),
      "utf8"
    );
    expect(switcherSrc).toContain("getRegisteredLanguages()");
    expect(switcherSrc).toContain("locale-switcher-trigger");
    expect(switcherSrc).toContain("min-h-11");

    const localizedScreens = [
      "src/components/dreams-sidebar.tsx",
      "src/components/ui/employee-combobox.tsx",
      "src/components/privacy/dpdp-biometric-consent-modal.tsx",
      "src/app/(workspace)/me/attendance/smart/page.tsx",
      "src/app/(workspace)/hr/attendance/kiosk/page.tsx",
      "src/app/(workspace)/me/payroll/payslips/page.tsx",
      "src/app/(workspace)/hr/attendance/shifts/page.tsx",
      "src/app/(workspace)/hr/leave/applications/page.tsx",
      "src/app/(workspace)/hr/employees/page.tsx",
    ];
    for (const rel of localizedScreens) {
      const content = fs.readFileSync(path.join(CMS_ROOT, rel), "utf8");
      expect(content, `${rel} must consume useIndianLocale`).toContain("useIndianLocale");
    }
  });
});
