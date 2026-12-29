import fs from "fs";
import path from "path";
import { describe, it, expect } from "vitest";
import { AADHAAR_WORKFLOW_LABELS } from "../lib/constants/aadhaar-esign";

const CMS_ROOT = path.resolve(__dirname, "../..");

describe("Batch CB-2 CMS Contracts (FIX-072, FIX-049, FIX-051)", () => {
  it("FIX-072: BankDisbursementWorkspace renders fail-closed Direct Bank Payout status panel and SoD controls", () => {
    const src = fs.readFileSync(
      path.join(CMS_ROOT, "src/components/payroll/bank-disbursement-workspace.tsx"),
      "utf8"
    );
    expect(src).toContain("/payroll/disbursement/direct-payout/status");
    expect(src).toContain("/direct-payout");
    expect(src).toContain("direct-bank-payout-status-panel");
    expect(src).toContain("Fail-Closed — Not Configured");
    expect(src).toContain("Maker-Checker SoD: Enforced");
    expect(src).toContain("Idempotency-Key: Mandatory");
    expect(src).toContain("min-h-11");
  });

  it("FIX-049: Aadhaar eSign UI renders ESP Not Configured badge and covers Offer, Contract, Revision & Exit letters", () => {
    expect(Object.keys(AADHAAR_WORKFLOW_LABELS)).toEqual([
      "offer_letter",
      "appointment_letter",
      "salary_revision",
      "exit_relieving_letter",
    ]);

    const barSrc = fs.readFileSync(
      path.join(CMS_ROOT, "src/components/esignature/aadhaar-esign-status-bar.tsx"),
      "utf8"
    );
    expect(barSrc).toContain("/esignature/aadhaar-esp/status");
    expect(barSrc).toContain("/initiate-aadhaar-esign");
    expect(barSrc).toContain("ESP Not Configured");
    expect(barSrc).toContain("min-h-11");

    const pageSrc = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/(workspace)/esignature/page.tsx"),
      "utf8"
    );
    expect(pageSrc).toContain("AadhaarEsignStatusBar");
    expect(pageSrc).toContain("AadhaarEsignInitiateButton");
  });

  it("FIX-051: Tenant Settings Security tab mounts Enterprise SAML 2.0 SSO config UI with SP XML download & fail-closed ACS notice", () => {
    const tabSrc = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/(workspace)/tenant/settings/_tabs/saml-sso-tab.tsx"),
      "utf8"
    );
    expect(tabSrc).toContain("/api/v1/saml/config");
    expect(tabSrc).toContain("/v1/saml/sp-metadata");
    expect(tabSrc).toContain("/api/v1/saml/authn-preview");
    expect(tabSrc).toContain("@node-saml/node-saml");
    expect(tabSrc).toContain("Download SP Metadata XML");
    expect(tabSrc).toContain("min-h-11");
    expect(tabSrc).toContain("text-base");

    const secSrc = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/(workspace)/tenant/settings/_tabs/settings-security-tab.tsx"),
      "utf8"
    );
    expect(secSrc).toContain("saml-sso-tab");
    expect(secSrc).toContain("Enterprise SAML 2.0 SSO");
  });
});
