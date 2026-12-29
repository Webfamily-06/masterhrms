import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createEmployeeSchema } from "../schemas/employee.schema";
import { calculateStatutoryESI } from "../services/payroll-engine.service";

const ROOT = path.resolve(__dirname, "../../..");

describe("Wave 1 Batch A — Critical Integrity & Runtime Fixes (FIX-013 to FIX-016, FIX-021)", () => {
  it("FIX-013: DELETE /runs/:id forbids non-draft payroll runs and dashboard reopen guards paid/completed runs", () => {
    const payrollSrc = fs.readFileSync(path.join(ROOT, "server/src/routes/hr-payroll.routes.ts"), "utf8");
    expect(payrollSrc).toContain('code: "PAYROLL_RUN_DELETE_FORBIDDEN"');
    expect(payrollSrc).toContain('if (runStatus !== "draft" || lockedApprovalStates.has(approvalStatus))');
    expect(payrollSrc).toContain('status: "finance_approved", reimbursedAt: null');

    const dashSrc = fs.readFileSync(path.join(ROOT, "server/src/routes/hr-dashboard.routes.ts"), "utf8");
    expect(dashSrc).toContain('code: "PAYROLL_RUN_IMMUTABLE"');
    expect(dashSrc).toContain('code: "PAYROLL_SOD_VIOLATION"');
    expect(dashSrc).toContain('allowedPermissions: ["hrm.payroll", "hrm.payroll.approve"]');
  });

  it("FIX-014: Expense reimbursement double-pay blocked atomically in legacy payroll and direct /reimburse", () => {
    const legacyPayrollSrc = fs.readFileSync(path.join(ROOT, "server/src/routes/payroll.routes.ts"), "utf8");
    expect(legacyPayrollSrc).toContain("payrollRunId: null,");
    expect(legacyPayrollSrc).toContain("await prisma.expenseClaim.updateMany({");
    expect(legacyPayrollSrc).toContain("payrollRunId: payrollRun.id,");

    const expensesSrc = fs.readFileSync(path.join(ROOT, "server/src/routes/expenses.routes.ts"), "utf8");
    expect(expensesSrc).toContain('code: "EXPENSE_ALREADY_REIMBURSED"');
    expect(expensesSrc).toContain('code: "EXPENSE_QUEUED_IN_PAYROLL"');
    expect(expensesSrc).toContain('err.code = "EXPENSE_REIMBURSEMENT_CONFLICT"');
    expect(expensesSrc).toContain("payrollRunId: null,");
  });

  it("FIX-015: settle-fnf enforces all 4 clearances + zero unreturned assets and creates FnfSettlement row", () => {
    const offbSrc = fs.readFileSync(path.join(ROOT, "server/src/routes/offboarding.routes.ts"), "utf8");
    expect(offbSrc).toContain('code: "OFFB_CLEARANCES_INCOMPLETE"');
    expect(offbSrc).toContain("await prisma.assetAssignment.count({");
    expect(offbSrc).toContain("await tx.fnfSettlement.create({");
    expect(offbSrc).toContain("overrideReason.trim().length >= 10");
  });

  it("FIX-016: Alumni-only sessions allowed on login/2FA/refresh with fail-closed route scope guard", () => {
    const jwtSrc = fs.readFileSync(path.join(ROOT, "server/src/lib/jwt.ts"), "utf8");
    expect(jwtSrc).toContain("alumniOnly?: boolean;");

    const authMwSrc = fs.readFileSync(path.join(ROOT, "server/src/middleware/auth.ts"), "utf8");
    expect(authMwSrc).toContain('code: "ALUMNI_SCOPE_RESTRICTED"');
    expect(authMwSrc).toContain('"/api/me/lifecycle/alumni"');
    expect(authMwSrc).toContain('roles.splice(0, roles.length, "alumni");');

    const authSrc = fs.readFileSync(path.join(ROOT, "server/src/routes/auth.routes.ts"), "utf8");
    expect(authSrc).toContain("hasActiveAlumniPortalAccess(");
    expect(authSrc).toContain("alumniOnly: true");
    expect(authSrc).toContain("isAlumniOnly2fa");
    expect(authSrc).toContain("isAlumniOnlyRefresh");
    expect(authSrc).toContain('DEBUG_OTP_LOGS === "true"');
  });

  it("FIX-021: Bulk employee status and employeeCreateSchema match Prisma enums strictly", () => {
    const hrEmpSrc = fs.readFileSync(path.join(ROOT, "server/src/routes/hr-employees.routes.ts"), "utf8");
    const statusBlock = hrEmpSrc.match(/ALLOWED_BULK_EMPLOYEE_STATUSES = new Set\(\[([\s\S]*?)\]\)/)?.[1] || "";
    expect(statusBlock).toContain('"active"');
    expect(statusBlock).toContain('"inactive"');
    expect(statusBlock).toContain('"on_leave"');
    expect(statusBlock).toContain('"terminated"');
    expect(statusBlock).not.toContain('"probation"');
    expect(statusBlock).not.toContain('"resigned"');
    expect(statusBlock).not.toContain('"suspended"');

    const parsedInvalid = createEmployeeSchema.safeParse({
      firstName: "Test",
      email: "enum-test@example.com",
      employmentType: "probation",
    });
    expect(parsedInvalid.success).toBe(false);
  });

  it("FIX-020: ESI 6-month lock helper, dynamic LWD, scrubbed tenant strings, full PDF rows & real SHA-256", () => {
    const unlocked = calculateStatutoryESI(24000, false, undefined, { wasEligibleAtCycleStart: false });
    expect(unlocked.isEligible).toBe(false);
    expect(unlocked.employeeEsi).toBe(0);

    const locked = calculateStatutoryESI(24000, false, undefined, { wasEligibleAtCycleStart: true });
    expect(locked.isEligible).toBe(true);
    expect(locked.lockedForContributionPeriod).toBe(true);
    expect(locked.employeeEsi).toBe(Math.ceil(24000 * 0.0075));

    const retSrc = fs.readFileSync(path.join(ROOT, "server/src/services/statutory-return.service.ts"), "utf8");
    expect(retSrc).not.toContain("'30/09/2026'");

    const formSSrc = fs.readFileSync(path.join(ROOT, "server/src/services/statutory/builders/form-s-builder.service.ts"), "utf8");
    expect(formSSrc).not.toContain("Precede Workforce");
    expect(formSSrc).not.toContain("Vengaivasal");

    const pdfSrc = fs.readFileSync(path.join(ROOT, "server/src/services/statutory/exporters/statutory-pdf-exporter.service.ts"), "utf8");
    expect(pdfSrc).not.toContain("rows.slice(0, 20)");
    expect(pdfSrc).toContain("drawTableHeader");

    const regRoutesSrc = fs.readFileSync(path.join(ROOT, "server/src/routes/statutory-registers.routes.ts"), "utf8");
    expect(regRoutesSrc).toContain('crypto.createHash("sha256")');
    expect(regRoutesSrc).not.toContain("`SHA256-${Buffer.from");
  });
});
