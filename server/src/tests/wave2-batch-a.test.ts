import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { CompanyProfileSchema } from "../services/company-profile/company-profile.service";
import { sanitizeSensitiveFields } from "../lib/field-security";

const ROOT = path.resolve(__dirname, "../../..");

describe("Wave 2 Batch A — Company Profile, Onboarding, Statutory Dates, Biometric LOP & FLS (FIX-023, FIX-024, FIX-026, FIX-034, FIX-038)", () => {
  it("FIX-023: CompanyProfileService performs partial merge updates preserving CIN/PAN/TAN/website", () => {
    const svc = fs.readFileSync(
      path.join(ROOT, "server/src/services/company-profile/company-profile.service.ts"),
      "utf8"
    );
    expect(svc).toContain("if (hasKey(\"cin\")) updateData.cin =");
    expect(svc).toContain("if (hasKey(\"pan\")) updateData.pan =");
    expect(svc).toContain("if (hasKey(\"tan\")) updateData.tan =");
    expect(svc).toContain("update: updateData,");

    const ws = fs.readFileSync(path.join(ROOT, "server/src/routes/workspace.routes.ts"), "utf8");
    expect(ws).toContain("if (payload.cin !== undefined)");
    expect(ws).toContain("if (payload.pan !== undefined)");
    expect(ws).toContain("if (payload.tan !== undefined)");
  });

  it("FIX-024: businessType accepts llc/non_profit, onboarding surfaces Zod errors, logo upload enforces 4MB & SVG sanitization", () => {
    expect(
      CompanyProfileSchema.safeParse({ legalName: "Acme LLC", email: "a@acme.com", businessType: "llc" }).success
    ).toBe(true);
    expect(
      CompanyProfileSchema.safeParse({ legalName: "Acme Org", email: "a@acme.org", businessType: "non_profit" }).success
    ).toBe(true);

    const onboard = fs.readFileSync(path.join(ROOT, "server/src/routes/tenant-onboarding.routes.ts"), "utf8");
    expect(onboard).toContain('code: "INVALID_COMPANY_PROFILE"');

    const ws = fs.readFileSync(path.join(ROOT, "server/src/routes/workspace.routes.ts"), "utf8");
    expect(ws).toContain('code: "UNSAFE_SVG_UPLOAD"');
    expect(ws).toContain("4 * 1024 * 1024");
  });

  it("FIX-026: StatutoryRule queries filter by effectiveFrom / effectiveTo against the payroll period", () => {
    const orch = fs.readFileSync(path.join(ROOT, "server/src/services/payroll-orchestrator.service.ts"), "utf8");
    expect(orch).toContain("{ effectiveFrom: { lte: runPeriodEnd } }");
    expect(orch).toContain("{ effectiveTo: { gte: runPeriodStart } }");

    const hrPay = fs.readFileSync(path.join(ROOT, "server/src/routes/hr-payroll.routes.ts"), "utf8");
    expect(hrPay).toContain("{ effectiveFrom: { lte: periodEndDate } }");
    expect(hrPay).toContain("{ effectiveTo: { gte: periodStartDate } }");
  });

  it("FIX-034: biometric-reconcile.cron counts 'late' & 'wfh' as presentDays instead of LOP", () => {
    const cron = fs.readFileSync(path.join(ROOT, "server/src/cron/biometric-reconcile.cron.ts"), "utf8");
    expect(cron).toContain('["present", "late", "wfh"]');
  });

  it("FIX-038: Field-level security masks UAN, ESI, PF, and Bank IFSC alongside PAN/Aadhaar/Bank Account", () => {
    const sample = {
      name: "Alice",
      pan: "ABCDE1234F",
      aadhaar: "123456789012",
      uan: "100123456789",
      esiNumber: "3100123456",
      pfNumber: "TN/MAS/12345/001",
      bankIfsc: "HDFC0001234",
    };
    const redacted = sanitizeSensitiveFields(sample, {
      canViewSensitive: false,
      canViewCompensation: false,
    });
    expect(redacted.name).toBe("Alice");
    expect(redacted.uan).toContain("••••");
    expect(redacted.esiNumber).toContain("••••");
    expect(redacted.pfNumber).toContain("••••");
    expect(redacted.bankIfsc).toContain("••••");
  });
});
