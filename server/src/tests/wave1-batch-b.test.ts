import { describe, expect, it, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  calculateSurchargeWithMarginalRelief,
  getPriorEsiCyclePeriods,
  isTaxDeclarationVerified,
} from "../lib/india-tax-surcharge";
import { TdsCalculatorService } from "../services/tds-calculator.service";
import { calculateAnnualTDS } from "../services/payroll-engine.service";
import {
  computePiiBlindIndex,
  decryptPii,
  encryptPii,
  isEncryptedPii,
  maskIdentifier,
} from "../lib/pii-encryption";

const ROOT = path.resolve(__dirname, "../../..");

describe("Wave 1 Batch B — TDS, Form 16/24Q, CTC Unit & PII Encryption (FIX-012, FIX-017, FIX-018, FIX-019)", () => {
  afterEach(() => {
    delete process.env.PII_ENCRYPTION_KEY;
    delete process.env.PII_ENCRYPTION_KEY_PREVIOUS;
  });

  it("FIX-018: Surcharge (10%/15%/25%/37%) & marginal relief apply accurately across New & Old regimes", () => {
    const new65L = TdsCalculatorService.computeNewRegime(
      {
        annualGrossSalary: 6500000,
        basicSalaryAnnual: 3250000,
        hraReceivedAnnual: 0,
        regime: "new",
        financialYear: "2025-2026",
      },
      undefined,
      "2025-2026"
    );
    expect(new65L.surchargeRate).toBe(0.1);
    expect(new65L.surcharge).toBeGreaterThan(0);

    // New regime caps surcharge at 25% even above ₹5 Cr
    const new6Cr = TdsCalculatorService.computeNewRegime(
      {
        annualGrossSalary: 60000000,
        basicSalaryAnnual: 30000000,
        hraReceivedAnnual: 0,
        regime: "new",
        financialYear: "2025-2026",
      },
      undefined,
      "2025-2026"
    );
    expect(new6Cr.surchargeRate).toBe(0.25);

    // Old regime applies 37% above ₹5 Cr
    const old6Cr = TdsCalculatorService.computeOldRegime({
      annualGrossSalary: 60000000,
      basicSalaryAnnual: 30000000,
      hraReceivedAnnual: 0,
      regime: "old",
    });
    expect(old6Cr.surchargeRate).toBe(0.37);

    // Marginal relief triggers just above ₹50L
    const mr = calculateSurchargeWithMarginalRelief(5010000, 1303000, "old", (inc) =>
      inc > 1000000 ? (inc - 1000000) * 0.3 + 112500 : 0
    );
    expect(mr.marginalRelief).toBeGreaterThan(0);
    expect(mr.surcharge).toBeLessThan(mr.rawSurcharge);

    // Verified declaration helper rejects draft/pending/submitted
    expect(isTaxDeclarationVerified({ status: "draft" })).toBe(false);
    expect(isTaxDeclarationVerified({ status: "submitted" })).toBe(false);
    expect(isTaxDeclarationVerified({ status: "verified" })).toBe(true);
    expect(isTaxDeclarationVerified({ status: "approved" })).toBe(true);

    // HRA 12x bug check: annual ₹3,00,000 rent on ₹24,00,000 gross (Basic=₹12L, HRA=₹4.8L) => exemption = 3L - 1.2L = ₹1.8L (NOT capped at 4.8L!)
    const oldHra = calculateAnnualTDS(2400000, "old", {
      houseRentPaid: 300000,
    });
    expect(oldHra.hraExemption).toBe(180000);

    // ESIC 6-month contribution cycle periods
    expect(getPriorEsiCyclePeriods(6, 2026)).toEqual([
      { periodMonth: 4, periodYear: 2026 },
      { periodMonth: 5, periodYear: 2026 },
    ]);
    expect(getPriorEsiCyclePeriods(2, 2026)).toEqual([
      { periodMonth: 10, periodYear: 2025 },
      { periodMonth: 11, periodYear: 2025 },
      { periodMonth: 12, periodYear: 2025 },
      { periodMonth: 1, periodYear: 2026 },
    ]);
  });

  it("FIX-019: Form 16 & Form 24Q contain zero fabricated TAN/PAN/BSR/deductee or YYYY-02-30 dates", () => {
    const f24Src = fs.readFileSync(path.join(ROOT, "server/src/services/form-24q.service.ts"), "utf8");
    expect(f24Src).not.toContain("CHEP12345E");
    expect(f24Src).not.toContain("AAACM1234F");
    expect(f24Src).not.toContain("0210045");
    expect(f24Src).not.toContain("ABCDE1234F");
    expect(f24Src).not.toContain("-30`");
    expect(f24Src).toContain("getLastDayOfMonth");

    const f16Src = fs.readFileSync(path.join(ROOT, "server/src/services/form-16.service.ts"), "utf8");
    expect(f16Src).not.toContain("CHEP12345E");
    expect(f16Src).not.toContain("AAACM1234F");
    expect(f16Src).not.toContain("RR1001-2025");
    expect(f16Src).not.toContain("0210045");
    expect(f16Src).toContain("TdsCalculatorService.computeNewRegime");
  });

  it("FIX-012: Employee create/edit wizards clearly label Monthly Gross Salary and staged SQL exists", () => {
    const newPage = fs.readFileSync(path.join(ROOT, "CMS/src/app/(workspace)/hr/employees/new/page.tsx"), "utf8");
    expect(newPage).toContain("Monthly Gross Salary");
    expect(newPage).not.toContain("Annual Base CTC / Salary");

    const editPage = fs.readFileSync(path.join(ROOT, "CMS/src/app/(workspace)/hr/employees/[id]/edit/page.tsx"), "utf8");
    expect(editPage).toContain("Monthly Gross Salary");
    expect(editPage).not.toContain("Base Salary (Annual CTC in INR)");

    expect(fs.existsSync(path.join(ROOT, "server/prisma/migrations/staged_wave1_fix012_ctc_annual.sql"))).toBe(true);
  });

  it("FIX-017: AES-256-GCM PII encryption supports random IV, rotation, tamper detection & blind indexes", () => {
    process.env.PII_ENCRYPTION_KEY = "unit-test-primary-key-32-chars-minimum";
    const c1 = encryptPii("ABCDE1234F")!;
    const c2 = encryptPii("ABCDE1234F")!;
    expect(isEncryptedPii(c1)).toBe(true);
    expect(c1).not.toBe(c2); // unique random IV
    expect(decryptPii(c1)).toBe("ABCDE1234F");

    // Key rotation via PII_ENCRYPTION_KEY_PREVIOUS
    process.env.PII_ENCRYPTION_KEY_PREVIOUS = process.env.PII_ENCRYPTION_KEY;
    process.env.PII_ENCRYPTION_KEY = "unit-test-rotated-key-32-chars-minimum";
    expect(decryptPii(c1)).toBe("ABCDE1234F");

    // Tamper detection
    const tampered = c1.slice(0, -2) + (c1.endsWith("00") ? "ff" : "00");
    expect(() => decryptPii(tampered)).toThrow();

    // Deterministic tenant-scoped blind index
    const b1 = computePiiBlindIndex("t1", "pan", "abcde1234f");
    const b2 = computePiiBlindIndex("t1", "pan", "ABCDE1234F");
    const b3 = computePiiBlindIndex("t2", "pan", "ABCDE1234F");
    expect(b1).toBe(b2);
    expect(b1).not.toBe(b3);

    expect(maskIdentifier("ABCDE1234F")).toBe("••••••234F");
    expect(fs.existsSync(path.join(ROOT, "server/prisma/migrations/staged_wave1_fix017_pii_encryption.sql"))).toBe(true);
  });
});
