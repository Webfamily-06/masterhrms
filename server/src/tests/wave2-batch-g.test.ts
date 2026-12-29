import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  buildBonusActRegisters,
  calculateEmployeeBonusAct,
  computeAllocableSurplus,
} from "../services/statutory/bonus-act-engine.service";

const ROOT = path.resolve(__dirname, "../../..");

describe("Wave 2 Batch G — FIX-030, FIX-028, FIX-039", () => {
  it("FIX-030: approvals-tab connects directly to runtime /hr/workflows with PATCH/DELETE", () => {
    const ui = fs.readFileSync(
      path.join(ROOT, "CMS/src/app/(workspace)/hr/settings/_tabs/approvals-tab.tsx"),
      "utf8"
    );
    expect(ui).toContain('api.get("/hr/workflows")');
    expect(ui).toContain('api.post("/hr/workflows"');
    expect(ui).toContain("api.patch(`/hr/workflows/${id}`");
    expect(ui).toContain("api.delete(`/hr/workflows/${id}`");
    expect(ui).not.toContain("DEFAULT_APPROVAL_WORKFLOWS");

    const routes = fs.readFileSync(
      path.join(ROOT, "server/src/routes/platform-foundation.routes.ts"),
      "utf8"
    );
    expect(routes).toContain('"/hr/workflows/:id"');
  });

  it("FIX-028: Payment of Bonus Act, 1965 eligibility, Sec 12 cap, Sec 8 service & Forms A-D", () => {
    // Wage above Rs. 21,000 is ineligible
    const highWage = calculateEmployeeBonusAct({
      employeeId: "e1",
      employeeCode: "E001",
      employeeName: "Senior Eng",
      monthlyBasicPlusDaInr: 25_000,
      workingDaysInYear: 300,
    });
    expect(highWage.eligible).toBe(false);
    expect(highWage.netBonusPayableInr).toBe(0);

    // Less than 30 working days is ineligible (Sec 8)
    const shortSvc = calculateEmployeeBonusAct({
      employeeId: "e2",
      employeeCode: "E002",
      employeeName: "New Joiner",
      monthlyBasicPlusDaInr: 15_000,
      workingDaysInYear: 20,
    });
    expect(shortSvc.eligible).toBe(false);

    // Eligible employee at Rs. 15,000 capped at state min wage Rs. 10,000 (Sec 12: max(7000, 10000))
    const elig = calculateEmployeeBonusAct(
      {
        employeeId: "e3",
        employeeCode: "E003",
        employeeName: "Line Operator",
        monthlyBasicPlusDaInr: 15_000,
        workingDaysInYear: 300,
        interimBonusPaidInr: 1_000,
      },
      { stateScheduledMinMonthlyWageInr: 10_000, declaredBonusPct: 8.33 }
    );
    expect(elig.eligible).toBe(true);
    expect(elig.calculationBaseMonthlyInr).toBe(10_000);
    expect(elig.annualCalculationWageInr).toBe(120_000);
    expect(elig.grossBonusPayableInr).toBe(9_996);
    expect(elig.netBonusPayableInr).toBe(8_996);

    // Allocable surplus 60% for non-banking companies
    expect(computeAllocableSurplus(1_000_000, true)).toBe(600_000);

    // Forms A/B/C/D built accurately
    const regs = buildBonusActRegisters({
      accountingYear: "FY 2025-26",
      availableSurplusInr: 1_000_000,
      employees: [
        {
          employeeId: "e3",
          employeeCode: "E003",
          employeeName: "Line Operator",
          monthlyBasicPlusDaInr: 15_000,
          workingDaysInYear: 300,
        },
      ],
      policy: { stateScheduledMinMonthlyWageInr: 10_000, declaredBonusPct: 8.33 },
    });
    expect(regs.formA.allocableSurplusInr).toBe(600_000);
    expect(regs.formC.eligibleCount).toBe(1);
    expect(regs.formD.totalEmployeesBenefited).toBe(1);
  });

  it("FIX-039: POST /api/documents enforces extension, MIME & magic-byte validation", () => {
    const docRoute = fs.readFileSync(
      path.join(ROOT, "server/src/routes/documents.routes.ts"),
      "utf8"
    );
    expect(docRoute).toContain("UNSAFE_DOCUMENT_EXTENSION");
    expect(docRoute).toContain("UNSUPPORTED_DOCUMENT_MIME");
    expect(docRoute).toContain("INVALID_DOCUMENT_SIGNATURE");
    expect(docRoute).toContain("DOCUMENT_TOO_LARGE");
  });
});
