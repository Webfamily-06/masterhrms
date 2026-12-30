"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const vitest_1 = require("vitest");
const ess_validation_helpers_1 = require("../lib/ess-validation-helpers");
(0, vitest_1.describe)("Wave FS-3: Indian Tax, Profile Validation, Expense Summary & Helpdesk Taxonomy", () => {
    (0, vitest_1.it)("validates Indian tax declarations including >₹1L landlord PAN rule", () => {
        const missingPan = (0, ess_validation_helpers_1.validateIndianTaxDeclaration)({
            taxRegime: "old",
            section80C: 150000,
            houseRentPaid: 180000,
        });
        (0, vitest_1.expect)(missingPan.ok).toBe(false);
        (0, vitest_1.expect)(missingPan.error).toMatch(/Landlord PAN/i);
        const badPan = (0, ess_validation_helpers_1.validateIndianTaxDeclaration)({
            taxRegime: "old",
            houseRentPaid: 150000,
            landlordPan: "INVALID123",
        });
        (0, vitest_1.expect)(badPan.ok).toBe(false);
        const negative = (0, ess_validation_helpers_1.validateIndianTaxDeclaration)({
            taxRegime: "new",
            section80C: -500,
        });
        (0, vitest_1.expect)(negative.ok).toBe(false);
        const validWithWarn = (0, ess_validation_helpers_1.validateIndianTaxDeclaration)({
            taxRegime: "old",
            section80C: 175000,
            section80D: 25000,
            homeLoanInterest: 210000,
            houseRentPaid: 180000,
            landlordName: "Ramesh Kumar",
            landlordPan: "abcde1234f",
        });
        (0, vitest_1.expect)(validWithWarn.ok).toBe(true);
        (0, vitest_1.expect)(validWithWarn.data?.landlordPan).toBe("ABCDE1234F");
        (0, vitest_1.expect)(validWithWarn.data?.warnings.length).toBeGreaterThanOrEqual(2);
    });
    (0, vitest_1.it)("validates Indian IFSC, Bank Account, PAN, and Aadhaar on profile change requests", () => {
        (0, vitest_1.expect)((0, ess_validation_helpers_1.validateProfileChangePayload)({
            category: "banking",
            changes: { bankAccount: "123456789012", bankIfsc: "HDFC0001234" },
        }).ok).toBe(true);
        (0, vitest_1.expect)((0, ess_validation_helpers_1.validateProfileChangePayload)({
            category: "banking",
            changes: { bankIfsc: "INVALID" },
        }).ok).toBe(false);
        (0, vitest_1.expect)((0, ess_validation_helpers_1.validateProfileChangePayload)({
            category: "banking",
            changes: { bankAccount: "12345" },
        }).ok).toBe(false);
        (0, vitest_1.expect)((0, ess_validation_helpers_1.validateProfileChangePayload)({
            category: "statutory",
            changes: { pan: "ABCDE1234F", aadhaar: "1234 5678 9012" },
        }).ok).toBe(true);
        (0, vitest_1.expect)((0, ess_validation_helpers_1.validateProfileChangePayload)({
            category: "statutory",
            changes: { aadhaar: "12345" },
        }).ok).toBe(false);
    });
    (0, vitest_1.it)("computes real INR expense category summaries for the 5-color donut", () => {
        const summary = (0, ess_validation_helpers_1.computeExpenseCategorySummary)([
            { amount: 2400, status: "paid", category: { name: "Travel" } },
            { amount: 1600, status: "approved", category: { name: "Meals" } },
            { amount: 1000, status: "pending", category: { name: "Travel" } },
            { amount: 500, status: "rejected", category: "Office Supplies" },
        ]);
        (0, vitest_1.expect)(summary.totalClaimed).toBe(5500);
        (0, vitest_1.expect)(summary.paidAmount).toBe(2400);
        (0, vitest_1.expect)(summary.approvedAmount).toBe(4000);
        (0, vitest_1.expect)(summary.pendingAmount).toBe(1000);
        (0, vitest_1.expect)(summary.rejectedAmount).toBe(500);
        (0, vitest_1.expect)(summary.claimCount).toBe(4);
        (0, vitest_1.expect)(summary.byCategory[0]?.category).toBe("Travel");
        (0, vitest_1.expect)(summary.byCategory[0]?.amount).toBe(3400);
        (0, vitest_1.expect)(summary.byCategory[0]?.count).toBe(2);
    });
    (0, vitest_1.it)("validates helpdesk tickets, sub-categories, and safe attachment URLs", () => {
        (0, vitest_1.expect)(ess_validation_helpers_1.HELPDESK_TAXONOMY.categories).toContain("Payroll & Salary");
        (0, vitest_1.expect)(ess_validation_helpers_1.HELPDESK_TAXONOMY.subCategoriesByCategory["Payroll & Salary"]).toContain("TDS / Tax Deduction");
        const shortSubj = (0, ess_validation_helpers_1.validateHelpdeskTicketInput)({ subject: "Hi", description: "Too short subject" });
        (0, vitest_1.expect)(shortSubj.ok).toBe(false);
        const valid = (0, ess_validation_helpers_1.validateHelpdeskTicketInput)({
            subject: "Payslip TDS mismatch",
            category: "Payroll & Salary",
            subCategory: "TDS / Tax Deduction",
            priority: "high",
            description: "March TDS does not reflect my Section 80C proof.",
            attachmentUrl: "https://cdn.example.com/payslip.pdf",
        });
        (0, vitest_1.expect)(valid.ok).toBe(true);
        (0, vitest_1.expect)(valid.data?.description).toContain("[Sub-Category: TDS / Tax Deduction]");
        (0, vitest_1.expect)(valid.data?.description).toContain("[Attachment: https://cdn.example.com/payslip.pdf]");
        const unsafeUrl = (0, ess_validation_helpers_1.validateHelpdeskTicketInput)({
            subject: "Test unsafe URL",
            description: "Should ignore javascript scheme.",
            attachmentUrl: "javascript:alert(1)",
        });
        (0, vitest_1.expect)(unsafeUrl.ok).toBe(true);
        (0, vitest_1.expect)(unsafeUrl.data?.description).not.toContain("javascript:");
    });
    (0, vitest_1.it)("wires audited reveal-sensitive, taxonomy, and expenseSummary routes cleanly", () => {
        const routesDir = path_1.default.resolve(__dirname, "../routes");
        const essSrc = fs_1.default.readFileSync(path_1.default.join(routesDir, "employee-self-service.routes.ts"), "utf8");
        const payrollSrc = fs_1.default.readFileSync(path_1.default.join(routesDir, "me-payroll.routes.ts"), "utf8");
        const helpdeskSrc = fs_1.default.readFileSync(path_1.default.join(routesDir, "helpdesk.routes.ts"), "utf8");
        (0, vitest_1.expect)(essSrc).toContain('"/profile/reveal-sensitive"');
        (0, vitest_1.expect)(essSrc).toContain("PROFILE_SENSITIVE_FIELDS_REVEALED");
        (0, vitest_1.expect)(essSrc).toContain("readEmployeePii");
        (0, vitest_1.expect)(payrollSrc).toContain("validateIndianTaxDeclaration");
        (0, vitest_1.expect)(payrollSrc).toContain("computeExpenseCategorySummary");
        (0, vitest_1.expect)(helpdeskSrc).toContain('"/taxonomy"');
        (0, vitest_1.expect)(helpdeskSrc).toContain("HELPDESK_TAXONOMY");
    });
});
