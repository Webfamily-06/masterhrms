import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const ROOT = path.resolve(__dirname, "../../..");

describe("Phase 1 — Browser Validation Fixes (P1-VAL-001, P1-VAL-002, P0-VAL-004)", () => {
  it("P1-VAL-001: UnifiedAuthPage forgot & verify email inputs have htmlFor/id/name/autoComplete", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "CMS/src/components/auth/UnifiedAuthPage.tsx"),
      "utf8"
    );
    expect(src).toContain('htmlFor="forgot-email"');
    expect(src).toContain('id="forgot-email"');
    expect(src).toContain('htmlFor="verify-email"');
    expect(src).toContain('id="verify-email"');
    expect(src).toContain('autoComplete="email"');
  });

  it("P1-VAL-002: PublicRegistrationWizard disabled state renders semantic <h1>", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "CMS/src/components/auth/PublicRegistrationWizard.tsx"),
      "utf8"
    );
    expect(src).toMatch(/<h1[^>]*>\s*Self-Service Organization Registration Is Currently Disabled\s*<\/h1>/);
  });

  it("P0-VAL-004: child metadata titles omit duplicate MasterHRMS brand suffix", () => {
    const files = [
      "CMS/src/app/not-found.tsx",
      "CMS/src/app/super06/page.tsx",
      "CMS/src/app/offline/layout.tsx",
    ];
    for (const rel of files) {
      const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
      const m = src.match(/title:\s*['"]([^'"]+)['"]/);
      expect(m, `Expected title metadata in ${rel}`).not.toBeNull();
      expect(m![1]).not.toMatch(/Master\s*HRMS/i);
    }
  });
});
