import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { getBuiltinIndianLocaleDictionary } from "../services/language.service";
import { dispatchViaRealSmsCarrier } from "../services/sms/sms-carrier-adapters";
import {
  LeegalityEsignAdapter,
  resolveConfiguredEsignAdapter,
} from "../services/esign/aadhaar-esign-adapter.service";
import { authenticateApiKey } from "../modules/public-api/public-api.routes";
import {
  buildSamlAuthnRequestRedirectUrl,
  buildSamlSpMetadataXml,
  validateSamlAcsResponseFailClosed,
} from "../services/sso/saml-sp.service";
import {
  buildJobBoardXmlFeed,
  pushCloudAccountingJournal,
  pushTallyPrimeJournalXml,
} from "../services/integrations/job-board-feed.service";

const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");

describe("Wave 3 Remaining 8 Items (FIX-042, 043, 047, 048, 049, 050, 051, 052)", () => {
  it("FIX-042: enforces 44px tap targets & 16px inputs across UI primitives and ships EmployeeCombobox", () => {
    const inputSrc = fs.readFileSync(path.join(REPO_ROOT, "CMS/src/components/ui/input.tsx"), "utf8");
    const selectSrc = fs.readFileSync(path.join(REPO_ROOT, "CMS/src/components/ui/select.tsx"), "utf8");
    const buttonSrc = fs.readFileSync(path.join(REPO_ROOT, "CMS/src/components/ui/button.tsx"), "utf8");
    const comboboxSrc = fs.readFileSync(path.join(REPO_ROOT, "CMS/src/components/ui/employee-combobox.tsx"), "utf8");

    expect(inputSrc).toContain("min-h-11");
    expect(inputSrc).not.toContain("sm:min-h-[36px]");
    expect(inputSrc).not.toContain("md:text-sm");
    expect(selectSrc).not.toContain("sm:min-h-[36px]");
    expect(selectSrc).not.toContain("sm:min-h-[32px]");
    expect(buttonSrc).not.toContain("sm:min-h-[36px]");
    expect(comboboxSrc).toContain("/hr/employees");
  });

  it("FIX-043: promotes Legal Entities, Exit/Offboarding & Expenses in HR and Employee sidebars", () => {
    const hrNav = fs.readFileSync(path.join(REPO_ROOT, "CMS/src/nav/hr-sidebar.ts"), "utf8");
    const empNav = fs.readFileSync(path.join(REPO_ROOT, "CMS/src/nav/employee-sidebar.ts"), "utf8");

    expect(hrNav).toContain("/hr/organization?tab=entities");
    expect(hrNav).toContain("/hr/lifecycle?tab=exits");
    expect(hrNav).toContain("/expenses");
    expect(empNav).toContain("/me/payroll?tab=reimbursements");
  });

  it("FIX-047: provides built-in Tamil (ta) and Hindi (hi) HR phrase dictionaries", () => {
    const ta = getBuiltinIndianLocaleDictionary("ta");
    const hi = getBuiltinIndianLocaleDictionary("hi");
    const cmsLocales = fs.readFileSync(path.join(REPO_ROOT, "CMS/src/lib/i18n/indian-locales.ts"), "utf8");

    expect(ta).toBeTruthy();
    expect(hi).toBeTruthy();
    expect(Object.keys(ta || {}).length).toBeGreaterThanOrEqual(8);
    expect(Object.keys(hi || {}).length).toBeGreaterThanOrEqual(8);
    expect(cmsLocales).toContain("translateHr");
  });

  it("FIX-048: enforces TRAI DLT template_id and fails closed without SMS carrier credentials", async () => {
    const missingKey = await dispatchViaRealSmsCarrier({
      provider: "msg91",
      recipientE164: "+919876543210",
      bodyText: "OTP 123456",
      apiKey: "",
    });
    expect(missingKey.ok).toBe(false);
    expect(missingKey.status).toBe("unconfigured");

    const missingDlt = await dispatchViaRealSmsCarrier({
      provider: "msg91",
      recipientE164: "+919876543210",
      bodyText: "OTP 123456",
      apiKey: "dummy_test_key_only",
      dltTemplateId: "",
    });
    expect(missingDlt.ok).toBe(false);
    expect(missingDlt.error).toMatch(/TRAI DLT/i);

    const gatewaySrc = fs.readFileSync(
      path.join(REPO_ROOT, "server/src/services/messaging-gateway.service.ts"),
      "utf8"
    );
    expect(gatewaySrc).toContain("dispatchViaRealSmsCarrier");
  });

  it("FIX-049: fails closed when no CCA Aadhaar eSign ESP is configured", async () => {
    const prev = process.env.ESIGN_PROVIDER;
    delete process.env.ESIGN_PROVIDER;
    try {
      const adapter = resolveConfiguredEsignAdapter();
      expect(adapter.name).toBe("unconfigured_fail_closed");
      const res = await adapter.initiateSigning({
        tenantId: "t-1",
        workflowType: "offer_letter",
        referenceId: "ref-1",
        documentName: "offer.pdf",
        documentBase64Pdf: "JVBERi0=",
        signers: [{ name: "Test", email: "test@example.com", signMode: "aadhaar_esign" }],
      });
      expect(res.ok).toBe(false);
      expect(res.status).toBe("unconfigured");
    } finally {
      if (prev !== undefined) process.env.ESIGN_PROVIDER = prev;
    }

    const unconfiguredLeegality = new LeegalityEsignAdapter("", "");
    const legRes = await unconfiguredLeegality.initiateSigning({
      tenantId: "t-1",
      workflowType: "appointment_letter",
      referenceId: "ref-2",
      documentName: "appt.pdf",
      documentBase64Pdf: "JVBERi0=",
      signers: [{ name: "Test", email: "test@example.com", signMode: "aadhaar_esign" }],
    });
    expect(legRes.ok).toBe(false);
    expect(legRes.status).toBe("unconfigured");
  });

  it("FIX-050: enforces mhr_live_* API key authentication & exposes scoped REST endpoints", async () => {
    const mw = authenticateApiKey("employees:read");
    let statusCode = 200;
    let body: any = null;
    const req: any = { headers: { authorization: "Bearer invalid_key" } };
    const res: any = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: any) {
        body = payload;
        return this;
      },
      setHeader() {},
    };
    await mw(req, res, () => {});
    expect(statusCode).toBe(401);
    expect(body?.code).toBe("INVALID_KEY");

    const routesSrc = fs.readFileSync(
      path.join(REPO_ROOT, "server/src/modules/public-api/public-api.routes.ts"),
      "utf8"
    );
    expect(routesSrc).toContain('authenticateApiKey("employees:read")');
    expect(routesSrc).toContain('authenticateApiKey("attendance:read")');
    expect(routesSrc).toContain('authenticateApiKey("leave:read")');
    expect(routesSrc).toContain('authenticateApiKey("payroll:read")');
  });

  it("FIX-051: generates SAML 2.0 SP Metadata XML, AuthnRequest URL, and fails closed on unsigned/unverified ACS", () => {
    const xml = buildSamlSpMetadataXml({
      entityId: "https://hrms.example.com/saml",
      acsUrl: "https://hrms.example.com/api/v1/saml/acs",
    });
    expect(xml).toContain('WantAssertionsSigned="true"');
    expect(xml).toContain("https://hrms.example.com/api/v1/saml/acs");

    const authn = buildSamlAuthnRequestRedirectUrl({
      idpSsoUrl: "https://idp.example.com/sso/saml",
      spEntityId: "https://hrms.example.com/saml",
      acsUrl: "https://hrms.example.com/api/v1/saml/acs",
      relayState: "/hr/dashboard",
    });
    expect(authn.redirectUrl).toContain("SAMLRequest=");
    expect(authn.redirectUrl).toContain("RelayState=%2Fhr%2Fdashboard");

    const missingResp = validateSamlAcsResponseFailClosed({});
    expect(missingResp.code).toBe("MISSING_SAML_RESPONSE");

    const unsignedResp = validateSamlAcsResponseFailClosed({
      samlResponseBase64: Buffer.from("<samlp:Response><Assertion/></samlp:Response>", "utf8").toString("base64"),
      idpCertificatePem: "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----",
    });
    expect(unsignedResp.valid).toBe(false);
    expect(unsignedResp.code).toBe("UNSIGNED_ASSERTION_REJECTED");

    const signedNeedsVerifier = validateSamlAcsResponseFailClosed({
      samlResponseBase64: Buffer.from(
        "<samlp:Response><ds:Signature><ds:SignatureValue>abc</ds:SignatureValue></ds:Signature></samlp:Response>",
        "utf8"
      ).toString("base64"),
      idpCertificatePem: "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----",
    });
    expect(signedNeedsVerifier.valid).toBe(false);
    expect(signedNeedsVerifier.code).toBe("XMLDSIG_VERIFIER_REQUIRED");
  });

  it("FIX-052: builds job board XML feed and fails closed on unconfigured Tally/ERP pushes", async () => {
    const feed = buildJobBoardXmlFeed({
      publisherName: "MasterHRMS Corp",
      publisherUrl: "https://hrms.example.com",
      jobs: [
        {
          id: "job-1",
          title: "Senior Payroll Engineer",
          location: "Chennai",
          applyUrl: "https://hrms.example.com/careers/job-1",
          postedAt: "2026-06-01T00:00:00Z",
          salaryMin: 1200000,
          salaryMax: 1800000,
        },
      ],
    });
    expect(feed).toContain("<source>");
    expect(feed).toContain("Senior Payroll Engineer");
    expect(feed).toContain("INR 1200000 - 1800000");

    const tally = await pushTallyPrimeJournalXml({ tallyServerUrl: "", tallyXmlPayload: "<ENVELOPE/>" });
    expect(tally.ok).toBe(false);
    expect(tally.status).toBe("unconfigured");

    const zoho = await pushCloudAccountingJournal({
      provider: "zoho_books",
      endpointUrl: "",
      accessToken: "",
      payload: {},
    });
    expect(zoho.ok).toBe(false);
    expect(zoho.status).toBe("unconfigured");
  });
});
