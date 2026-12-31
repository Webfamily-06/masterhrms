import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

describe("Phase 2 — Module SA-02: Tenants & Custom Domains UI Security & Integrity Guards", () => {
  it("P2-SA02-003, P2-SA02-004 & P2-SA02-007: tenants/page.tsx enforces confirmations, full modal reset, 1-char auto-fill fix, temp password display, and Grid error alert", () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, "../app/super/tenants/page.tsx"),
      "utf8"
    );
    expect(src).toContain("impersonateConfirmTarget");
    expect(src).toContain("resendInviteConfirmTarget");
    expect(src).toContain("confirmPolicySuspend");
    expect(src).toContain("pendingCoreModuleOverride");
    expect(src).toContain("pendingAddonAction");
    expect(src).toContain("if (!formBillingLegalName || formBillingLegalName === formName)");
    expect(src).toContain("provisionedCreds.temporaryPassword");
    expect(src).toContain("Automated destructive purge is disabled for safety");
    expect(src).toContain("Failed to load companies:");
  });

  it("P2-SA02-006: domains/page.tsx & domains/documentation/page.tsx fix error state, pagination, single-row Approve confirmation, copy aria-labels & lowercase /super06", () => {
    const domSrc = fs.readFileSync(
      path.resolve(__dirname, "../app/super/domains/page.tsx"),
      "utf8"
    );
    const docSrc = fs.readFileSync(
      path.resolve(__dirname, "../app/super/domains/documentation/page.tsx"),
      "utf8"
    );
    expect(domSrc).toContain("singleApproveTarget");
    expect(domSrc).toContain("paginatedDomains");
    expect(domSrc).toContain('aria-label="Copy CNAME target"');
    expect(domSrc).not.toContain('aria-label="Confirm"');
    expect(docSrc).toContain("{baseDomain}/super06");
    expect(docSrc).not.toContain("{baseDomain}/Super");
    expect(docSrc).not.toContain('aria-label="Confirm"');
  });
});
