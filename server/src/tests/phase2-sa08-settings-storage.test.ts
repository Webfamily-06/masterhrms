import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  redactPlatformSettingsContent,
  stripSecretsFromPlatformCmsContent,
} from "../lib/platform-settings-sanitizer";

describe("Phase 2 SA-08: System Settings, Secret Hygiene, SSRF, R2 & Storage Hardening", () => {
  it("P2-SA08-001: redactPlatformSettingsContent masks plaintext secrets while preserving public config", () => {
    const raw = {
      appName: "MasterHRMS",
      pusherKey: "pub_key_123",
      smtpPass: "super-secret-smtp-pass",
      razorpayKeySecret: "rzp_secret_abc123",
      recaptchaSecretKey: "6Ld_real_secret",
      nested: { stripeSecretKey: "sk_live_999", defaultCurrency: "INR" },
    };
    const redacted = redactPlatformSettingsContent(raw);
    expect(redacted.appName).toBe("MasterHRMS");
    expect(redacted.pusherKey).toBe("pub_key_123");
    expect(redacted.smtpPass).toBe("[REDACTED]");
    expect(redacted.razorpayKeySecret).toBe("[REDACTED]");
    expect(redacted.recaptchaSecretKey).toBe("[REDACTED]");
    expect(redacted.nested.stripeSecretKey).toBe("[REDACTED]");
    expect(redacted.nested.defaultCurrency).toBe("INR");
  });

  it("P2-SA08-001: stripSecretsFromPlatformCmsContent strips sensitive keys and placeholder tokens before CmsPage save", () => {
    const cleaned = stripSecretsFromPlatformCmsContent(
      {
        appName: "MasterHRMS",
        smtpPass: "plaintext-password",
        razorpayKeySecret: "rzp_live_secret",
        recaptchaSiteKey: "6Ld_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
        defaultCurrency: "USD",
      },
      { footerText: "Copyright 2026", smtpPass: "legacy-leaked-pass" }
    );
    expect(cleaned.appName).toBe("MasterHRMS");
    expect(cleaned.footerText).toBe("Copyright 2026");
    expect(cleaned.defaultCurrency).toBe("USD");
    expect(cleaned.smtpPass).toBeUndefined();
    expect(cleaned.razorpayKeySecret).toBeUndefined();
    expect(cleaned.recaptchaSiteKey).toBeUndefined();
  });

  it("P2-SA08-004: r2-tenant-storage.service.ts contains zero hardcoded Cloudflare Account IDs", () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, "../services/storage/r2-tenant-storage.service.ts"),
      "utf8"
    );
    expect(src).not.toContain("6ee2405f8bca6108f0ce4f9d57058214");
  });

  it("P2-SA08-005 & P2-SA08-006: settings.routes.ts audits secret reveal, runs SSRF guard on SMTP, checks Razorpay !ok, and marks syntax-only tests honestly", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../routes/settings.routes.ts"), "utf8");
    expect(src).toContain('action: "platform_secret.reveal"');
    expect(src).toContain("SsrfGuardService.assertSafeOutboundUrl");
    expect(src).toContain("SSRF_HOST_BLOCKED");
    expect(src).toContain("if (!rzpRes.ok)");
    expect(src).toContain('verificationMode: "syntax_only"');
  });

  it("P2-SA08-006: clear-cache restricts global.gc to super_admin, flushes platform caches, and storage validates BigInt quotas & bounds", () => {
    const hrmExt = fs.readFileSync(path.resolve(__dirname, "../routes/hrm-extensions.routes.ts"), "utf8");
    expect(hrmExt).toContain("invalidateMaintenanceCache()");
    expect(hrmExt).toContain('action: "system.clear_cache"');
    expect(hrmExt).toContain("if (isSuper)");

    const storageRoutes = fs.readFileSync(path.resolve(__dirname, "../routes/super-storage.routes.ts"), "utf8");
    expect(storageRoutes).toContain("MAX_QUOTA_BYTES");
    expect(storageRoutes).toContain("Math.min(1000, Math.max(1");
    expect(storageRoutes).toContain("Math.min(100, Math.max(1");
  });

  it("P2-SA08-008: platform Setting writers use atomic upsertPlatformSettingJson (scopeId=platform)", () => {
    const vp = fs.readFileSync(
      path.resolve(__dirname, "../services/common-flows/version-policy.service.ts"),
      "utf8"
    );
    const keys = fs.readFileSync(path.resolve(__dirname, "../routes/super-api-keys.routes.ts"), "utf8");
    const bc = fs.readFileSync(path.resolve(__dirname, "../routes/super-broadcasts.routes.ts"), "utf8");
    const sup = fs.readFileSync(path.resolve(__dirname, "../routes/super.routes.ts"), "utf8");
    expect(vp).toContain("upsertPlatformSettingJson");
    expect(keys).toContain("upsertPlatformSettingJson");
    expect(bc).toContain("upsertPlatformSettingJson");
    expect(sup).toContain("upsertPlatformSettingJson");
  });
});
