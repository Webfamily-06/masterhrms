import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  computeExpenseCategorySummary,
  HELPDESK_TAXONOMY,
  validateHelpdeskTicketInput,
  validateIndianTaxDeclaration,
  validateProfileChangePayload,
} from "../lib/ess-validation-helpers";

describe("Wave FS-3: Indian Tax, Profile Validation, Expense Summary & Helpdesk Taxonomy", () => {
  it("validates Indian tax declarations including >₹1L landlord PAN rule", () => {
    const missingPan = validateIndianTaxDeclaration({
      taxRegime: "old",
      section80C: 150000,
      houseRentPaid: 180000,
    });
    expect(missingPan.ok).toBe(false);
    expect(missingPan.error).toMatch(/Landlord PAN/i);

    const badPan = validateIndianTaxDeclaration({
      taxRegime: "old",
      houseRentPaid: 150000,
      landlordPan: "INVALID123",
    });
    expect(badPan.ok).toBe(false);

    const negative = validateIndianTaxDeclaration({
      taxRegime: "new",
      section80C: -500,
    });
    expect(negative.ok).toBe(false);

    const validWithWarn = validateIndianTaxDeclaration({
      taxRegime: "old",
      section80C: 175000,
      section80D: 25000,
      homeLoanInterest: 210000,
      houseRentPaid: 180000,
      landlordName: "Ramesh Kumar",
      landlordPan: "abcde1234f",
    });
    expect(validWithWarn.ok).toBe(true);
    expect(validWithWarn.data?.landlordPan).toBe("ABCDE1234F");
    expect(validWithWarn.data?.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it("validates Indian IFSC, Bank Account, PAN, and Aadhaar on profile change requests", () => {
    expect(
      validateProfileChangePayload({
        category: "banking",
        changes: { bankAccount: "123456789012", bankIfsc: "HDFC0001234" },
      }).ok
    ).toBe(true);

    expect(
      validateProfileChangePayload({
        category: "banking",
        changes: { bankIfsc: "INVALID" },
      }).ok
    ).toBe(false);

    expect(
      validateProfileChangePayload({
        category: "banking",
        changes: { bankAccount: "12345" },
      }).ok
    ).toBe(false);

    expect(
      validateProfileChangePayload({
        category: "statutory",
        changes: { pan: "ABCDE1234F", aadhaar: "1234 5678 9012" },
      }).ok
    ).toBe(true);

    expect(
      validateProfileChangePayload({
        category: "statutory",
        changes: { aadhaar: "12345" },
      }).ok
    ).toBe(false);
  });

  it("computes real INR expense category summaries for the 5-color donut", () => {
    const summary = computeExpenseCategorySummary([
      { amount: 2400, status: "paid", category: { name: "Travel" } },
      { amount: 1600, status: "approved", category: { name: "Meals" } },
      { amount: 1000, status: "pending", category: { name: "Travel" } },
      { amount: 500, status: "rejected", category: "Office Supplies" },
    ]);

    expect(summary.totalClaimed).toBe(5500);
    expect(summary.paidAmount).toBe(2400);
    expect(summary.approvedAmount).toBe(4000);
    expect(summary.pendingAmount).toBe(1000);
    expect(summary.rejectedAmount).toBe(500);
    expect(summary.claimCount).toBe(4);
    expect(summary.byCategory[0]?.category).toBe("Travel");
    expect(summary.byCategory[0]?.amount).toBe(3400);
    expect(summary.byCategory[0]?.count).toBe(2);
  });

  it("validates helpdesk tickets, sub-categories, and safe attachment URLs", () => {
    expect(HELPDESK_TAXONOMY.categories).toContain("Payroll & Salary");
    expect(HELPDESK_TAXONOMY.subCategoriesByCategory["Payroll & Salary"]).toContain(
      "TDS / Tax Deduction"
    );

    const shortSubj = validateHelpdeskTicketInput({ subject: "Hi", description: "Too short subject" });
    expect(shortSubj.ok).toBe(false);

    const valid = validateHelpdeskTicketInput({
      subject: "Payslip TDS mismatch",
      category: "Payroll & Salary",
      subCategory: "TDS / Tax Deduction",
      priority: "high",
      description: "March TDS does not reflect my Section 80C proof.",
      attachmentUrl: "https://cdn.example.com/payslip.pdf",
    });
    expect(valid.ok).toBe(true);
    expect(valid.data?.description).toContain("[Sub-Category: TDS / Tax Deduction]");
    expect(valid.data?.description).toContain("[Attachment: https://cdn.example.com/payslip.pdf]");

    const unsafeUrl = validateHelpdeskTicketInput({
      subject: "Test unsafe URL",
      description: "Should ignore javascript scheme.",
      attachmentUrl: "javascript:alert(1)",
    });
    expect(unsafeUrl.ok).toBe(true);
    expect(unsafeUrl.data?.description).not.toContain("javascript:");
  });

  it("wires audited reveal-sensitive, taxonomy, and expenseSummary routes cleanly", () => {
    const routesDir = path.resolve(__dirname, "../routes");
    const essSrc = fs.readFileSync(path.join(routesDir, "employee-self-service.routes.ts"), "utf8");
    const payrollSrc = fs.readFileSync(path.join(routesDir, "me-payroll.routes.ts"), "utf8");
    const helpdeskSrc = fs.readFileSync(path.join(routesDir, "helpdesk.routes.ts"), "utf8");

    expect(essSrc).toContain('"/profile/reveal-sensitive"');
    expect(essSrc).toContain("PROFILE_SENSITIVE_FIELDS_REVEALED");
    expect(essSrc).toContain("readEmployeePii");
    expect(payrollSrc).toContain("validateIndianTaxDeclaration");
    expect(payrollSrc).toContain("computeExpenseCategorySummary");
    expect(helpdeskSrc).toContain('"/taxonomy"');
    expect(helpdeskSrc).toContain("HELPDESK_TAXONOMY");
  });
});
