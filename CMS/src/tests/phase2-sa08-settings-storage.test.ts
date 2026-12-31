import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Phase 2 SA-08: CMS Settings, App Versions, R2 Storage & Languages UI Contracts", () => {
  it("P2-SA08-002 & P2-SA08-003: Settings page mounts all 4 orphaned cards, confirms Maintenance Lockdown, and strips secrets/fake defaults", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../app/super/settings/page.tsx"), "utf8");
    expect(src).toContain("<StripeAndBillingRulesCard />");
    expect(src).toContain("<StorageSettingsCard />");
    expect(src).toContain("<EnterpriseOAuthProvidersCard />");
    expect(src).toContain("<SmsAndWhatsappCard />");
    expect(src).toContain("confirmMaintenanceLockdownOpen");
    expect(src).toContain("stripSettingsSecretsForCms");
    expect(src).not.toContain('recaptchaSiteKey: "6Ld_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"');
    expect(src).not.toContain('smtpPass: "••••••••••••"');
  });

  it("P2-SA08-003: App Versions enforces Force Update confirmation, 0% rollout support, Android rollout %, SemVer & URL checks, and error states", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../app/super/app-versions/page.tsx"), "utf8");
    expect(src).toContain("confirmForceUpdateOpen");
    expect(src).toContain("SEMVER_REGEX");
    expect(src).toContain("SAFE_HTTP_URL_REGEX");
    expect(src).not.toContain("Number(rolloutPct) || 100");
    expect(src).toContain("policiesQuery.isError");
  });

  it("P2-SA08-004: SuperR2StorageTab strips hardcoded CF Account ID and confirms Provision All; Storage page exposes error & full tenant selector", () => {
    const r2 = fs.readFileSync(path.resolve(__dirname, "../components/storage/SuperR2StorageTab.tsx"), "utf8");
    expect(r2).not.toContain("6ee2405f8bca6108f0ce4f9d57058214");
    expect(r2).toContain("confirmProvisionAllOpen");
    expect(r2).toContain("isConfigError");

    const storage = fs.readFileSync(path.resolve(__dirname, "../app/super/files/storage/page.tsx"), "utf8");
    expect(storage).toContain("isOverviewError");
    expect(storage).toContain("allTenantsDropdown");
  });

  it("P2-SA08-007: Languages page handles errors, unsaved-change switch warning, disable confirm, phrase deletion, and ISO validation", () => {
    const lang = fs.readFileSync(path.resolve(__dirname, "../app/super/languages/page.tsx"), "utf8");
    expect(lang).toContain("isLanguagesError");
    expect(lang).toContain("isPhrasesError");
    expect(lang).toContain("handleSelectLanguage");
    expect(lang).toContain("pendingToggleLang");
    expect(lang).toContain("handleDeletePhrase");
    expect(lang).toContain("/^[a-z]{2}(?:-[a-z]{2})?$/");
  });
});
