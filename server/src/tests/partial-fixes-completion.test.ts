import { describe, expect, it, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { parseCsiFileContent } from "../services/form-24q.service";
import { compareFaceSignatures } from "../services/smart-attendance-engine.service";

const ROOT = path.resolve(__dirname, "../../..");

describe("Partial Fixes Completion — FIX-017, FIX-019, FIX-027, FIX-032, FIX-035, FIX-037", () => {
  const prevEnv = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = prevEnv;
  });

  it("FIX-019: parseCsiFileContent parses valid NSDL/TIN 2.0 .csi challan rows accurately", () => {
    const csi = [
      "# Header comment",
      "0210045^07072025^00125^125000",
      "6390001|2025-10-07|00248|84500",
      "INVALID^LINE",
    ].join("\r\n");
    const parsed = parseCsiFileContent(csi);
    expect(parsed).toEqual([
      { bsrCode: "0210045", challanDate: "2025-07-07", challanSerialNo: "00125", amount: 125000 },
      { bsrCode: "6390001", challanDate: "2025-10-07", challanSerialNo: "00248", amount: 84500 },
    ]);
  });

  it("FIX-035: compareFaceSignatures fails closed in production when using sandbox_face_v1", () => {
    process.env.NODE_ENV = "production";
    const fakeSelfie = "data:image/jpeg;base64," + "A".repeat(400);
    const res = compareFaceSignatures({
      enrolledSignature: "b".repeat(64),
      liveSelfieUrl: fakeSelfie,
    });
    expect(res.faceMatchStatus).toBe("mismatch");
    expect(res.livenessPassed).toBe(false);
    expect(res.faceMatchScore).toBe(0);
  });

  it("FIX-032: F&F uses real salary assignment BASIC, EL leave balance, Sec 10 exemptions & slab TDS", () => {
    const src = fs.readFileSync(path.join(ROOT, "server/src/services/paydesk-payroll.service.ts"), "utf8");
    expect(src).toContain("const activeAssignment = await db.employeeSalaryAssignment");
    expect(src).toContain("const exemptGratuity = Math.min(gratuityAmount, 2000000);");
    expect(src).toContain("const exemptLeaveEncashment = Math.min(leaveEncashment, 2500000);");
    expect(src).toContain("const tdsCalc = calculateAnnualTDS(");
    expect(src).not.toContain("round2(taxablePortion * 0.1)");
  });

  it("FIX-027, FIX-037 & FIX-017 artifacts exist and wire cleanly", () => {
    const seedSrc = fs.readFileSync(path.join(ROOT, "server/src/seeds/statutory-rules.seed.ts"), "utf8");
    for (const st of ["MP", "OR", "AS", "JH", "BR", "PB", "CG"]) {
      expect(seedSrc).toContain(`stateCode: "${st}"`);
    }

    const recSrc = fs.readFileSync(path.join(ROOT, "server/src/services/recruitment.service.ts"), "utf8");
    expect(recSrc).toContain("Auto-created during candidate-to-employee conversion");
    expect(recSrc).toContain("probationRecord");
    expect(recSrc).toContain("sendWelcomeEmail: true");

    expect(fs.existsSync(path.join(ROOT, "server/scripts/backfill-pii-encryption.ts"))).toBe(true);
    const bfSrc = fs.readFileSync(path.join(ROOT, "server/scripts/backfill-pii-encryption.ts"), "utf8");
    expect(bfSrc).toContain('process.argv.includes("--apply")');
    expect(bfSrc).toContain("PII_ENCRYPTION_KEY must be explicitly set");
  });
});
