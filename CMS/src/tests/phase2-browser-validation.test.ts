import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const ROOT = path.resolve(__dirname, "../../..");

describe("Phase 2 — Super Admin Browser Validation Fixes (P2-VAL-001, P2-VAL-002)", () => {
  it("P2-VAL-001: /super/settings guards primaryThemeColor and country code before .toLowerCase() and merges DEFAULT_SETTINGS", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "CMS/src/app/super/settings/page.tsx"),
      "utf8"
    );
    expect(src).toContain("setForm({ ...DEFAULT_SETTINGS, ...(settingsData || {}) })");
    expect(src).toContain('String(form?.primaryThemeColor || "#FF6B00").toLowerCase()');
    expect(src).not.toContain("form.primaryThemeColor.toLowerCase()");
    expect(src).not.toContain("selectedPlatformCountry.code.toLowerCase()");
    expect(src).not.toContain("selectedPlatformPhoneCountry.code.toLowerCase()");
  });

  it("P2-VAL-002: /super/audit-logs safely guards configAudit.summary dereferences", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "CMS/src/app/super/audit-logs/page.tsx"),
      "utf8"
    );
    expect(src).not.toContain("configAudit.summary.passed");
    expect(src).toContain("configAudit?.summary?.passed ?? 0");
    expect(src).toContain("configAudit?.summary");
  });
});
