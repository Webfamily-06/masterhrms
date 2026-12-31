import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  resolveEffectiveEmployeeDataScope,
  canAccessRecord,
  type UserSecurityContext,
} from "../lib/data-scope";
import { isStrongPassword, STRONG_PASSWORD_REGEX } from "../lib/password-policy";
import { OTP_EXPIRY_MINUTES } from "../lib/otp";

const ROOT = path.resolve(__dirname, "../../..");

function makeCtx(overrides: Partial<UserSecurityContext> = {}): UserSecurityContext {
  return {
    userId: "user-1",
    tenantId: "tenant-a",
    employeeId: "emp-1",
    roles: ["employee"],
    isTenantAdmin: false,
    isSuperAdmin: false,
    departmentId: "dept-1",
    branchId: "branch-1",
    directReportEmployeeIds: [],
    allSubordinateEmployeeIds: [],
    ...overrides,
  };
}

describe("Wave 0 Security Hotfixes (FIX-001 to FIX-011)", () => {
  it("FIX-001: auth.routes.ts never unconditionally console.logs resetUrl or OTP", () => {
    const src = fs.readFileSync(path.join(ROOT, "server/src/routes/auth.routes.ts"), "utf8");
    const logLines = src
      .split(/\r?\n/)
      .filter((l) => /\[PASSWORD RESET (LINK|CODE)\]/.test(l));
    expect(logLines.length).toBe(2);
    // Must be guarded behind NODE_ENV === "development" && DEBUG_OTP_LOGS === "true"
    const idx = src.indexOf("[PASSWORD RESET LINK]");
    const surrounding = src.slice(Math.max(0, idx - 220), idx + 40);
    expect(surrounding).toContain('process.env.NODE_ENV === "development"');
    expect(surrounding).toContain('process.env.DEBUG_OTP_LOGS === "true"');
  });

  it("FIX-002: resolveEffectiveEmployeeDataScope fails closed to SELF for standard employees and ignores query overrides", () => {
    expect(resolveEffectiveEmployeeDataScope(makeCtx(), ["hrm.dashboard.view"], {})).toBe("SELF");
    expect(resolveEffectiveEmployeeDataScope(makeCtx({ roles: ["hr_admin"] }), [], {})).toBe("ALL");
    expect(resolveEffectiveEmployeeDataScope(makeCtx({ isTenantAdmin: true }), [], {})).toBe("ALL");
    expect(
      resolveEffectiveEmployeeDataScope(
        makeCtx({ directReportEmployeeIds: ["emp-2"] }),
        ["hrm.employees.view"],
        {}
      )
    ).toBe("TEAM_ALL");
    expect(
      resolveEffectiveEmployeeDataScope(
        makeCtx({ roles: ["department_head"] }),
        ["hrm.employees.view"],
        {}
      )
    ).toBe("DEPARTMENT");
    expect(
      resolveEffectiveEmployeeDataScope(makeCtx(), ["hrm.employees.view"], {
        "hrm.employees.view": "branch",
      })
    ).toBe("BRANCH");

    const hrRouteSrc = fs.readFileSync(path.join(ROOT, "server/src/routes/hr-employees.routes.ts"), "utf8");
    expect(hrRouteSrc).toContain("delete safeQuery.dataScope");
    const empSvcSrc = fs.readFileSync(path.join(ROOT, "server/src/services/employee.service.ts"), "utf8");
    expect(empSvcSrc).not.toContain('(query as any)?.dataScope || (userContext.isTenantAdmin ? "ALL" : "ALL")');
  });

  it("FIX-003: canAccessRecord blocks intra-tenant IDOR for Employee A accessing Employee B", () => {
    const empA = makeCtx({ employeeId: "emp-a", roles: ["employee"] });
    expect(canAccessRecord({ id: "emp-a", employeeId: "emp-a" }, "SELF", empA)).toBe(true);
    expect(canAccessRecord({ id: "emp-b", employeeId: "emp-b" }, "SELF", empA)).toBe(false);
    expect(canAccessRecord({ id: "emp-b", employeeId: "emp-b" }, "ALL", makeCtx({ roles: ["hr_admin"], isTenantAdmin: true }))).toBe(true);

    const empSvcSrc = fs.readFileSync(path.join(ROOT, "server/src/services/employee.service.ts"), "utf8");
    expect(empSvcSrc).toContain("canAccessRecord(");
    expect(empSvcSrc).toContain("forbiddenErr.statusCode = 403");
  });

  it("FIX-004: reveal-salary enforces RBAC/FLS instead of requireAuth-only", () => {
    const src = fs.readFileSync(path.join(ROOT, "server/src/routes/figma-suite.routes.ts"), "utf8");
    expect(src).toContain('code: "SALARY_REVEAL_FORBIDDEN"');
    expect(src).toContain("if (!isSelf && !hasCompRole && !hasCompPerm)");
  });

  it("FIX-005: GET /api/documents/:id/stream fails closed across ALL employee/statutory categories", () => {
    const src = fs.readFileSync(path.join(ROOT, "server/src/routes/documents.routes.ts"), "utf8");
    expect(src).toContain("isPublicCompanyPolicy");
    expect(src).toContain("if (!isPublicCompanyPolicy && !isOwner && !isShared)");
  });

  it("FIX-006: Offer approval enforces tenantId + approver role + blocks generic PUT status='approved'", () => {
    const src = fs.readFileSync(path.join(ROOT, "server/src/routes/hr-recruitment.routes.ts"), "utf8");
    expect(src).toContain('code: "OFFER_APPROVAL_ENDPOINT_REQUIRED"');
    expect(src).toContain('code: "OFFER_APPROVAL_FORBIDDEN"');
    expect(src).toContain("where: { id: req.params.id, tenantId }");
  });

  it("FIX-007: Expense claim & trip expense routes enforce session/trip ownership", () => {
    const expSrc = fs.readFileSync(path.join(ROOT, "server/src/routes/expenses.routes.ts"), "utf8");
    expect(expSrc).toContain('code: "EXPENSE_IDOR_FORBIDDEN"');
    const lifeSrc = fs.readFileSync(path.join(ROOT, "server/src/routes/me-lifecycle.routes.ts"), "utf8");
    expect(lifeSrc).toContain('code: "TRIP_EXPENSE_IDOR_FORBIDDEN"');
    expect(lifeSrc).toContain("requireApproval: true");
  });

  it("FIX-008: POSH complaint cases are isolated strictly to active ICC members", () => {
    const src = fs.readFileSync(path.join(ROOT, "server/src/routes/posh-compliance.routes.ts"), "utf8");
    expect(src).toContain("isActiveIccMember");
    expect(src).toContain("cases: callerIsIccMember ? enrichedCases : []");
    expect(src).toContain('code: "POSH_ICC_MEMBER_REQUIRED"');
  });

  it("FIX-009: Attendance month-lock is enforced across biometric, matrix & ESS regularization", () => {
    const bioSrc = fs.readFileSync(path.join(ROOT, "server/src/routes/biometric.routes.ts"), "utf8");
    expect(bioSrc).toContain("month_locked_pending_review");
    expect(bioSrc).toContain("AttendanceService.isMonthLocked");
    const bridgeSrc = fs.readFileSync(path.join(ROOT, "server/src/routes/masterhrms-suite-bridges.routes.ts"), "utf8");
    expect(bridgeSrc).toContain("AttendanceService.assertMonthUnlocked");
    expect(bridgeSrc).toContain('code: "ATTENDANCE_MONTH_LOCKED"');
    const essSrc = fs.readFileSync(path.join(ROOT, "server/src/routes/employee-self-service.routes.ts"), "utf8");
    expect(essSrc).toContain("AttendanceService.assertMonthUnlocked(tenantId, targetDate)");
  });

  it("FIX-010: OTP expiry constant, purpose isolation, rate limiter & anti-enumeration", () => {
    expect(OTP_EXPIRY_MINUTES).toBe(5);
    const authSrc = fs.readFileSync(path.join(ROOT, "server/src/routes/auth.routes.ts"), "utf8");
    expect(authSrc).toContain('createOrReplaceOtp(user.id, "password_reset")');
    expect(authSrc).toContain('createOrReplaceOtp(user.id, "email_verify")');
    expect(authSrc).toContain('authRouter.post("/verify-email", ...authCredentialRateLimiter');
    expect(authSrc).toContain("expiryMinutes: OTP_EXPIRY_MINUTES");
    expect(authSrc).not.toContain('code: "USER_NOT_FOUND"');

    const onboardSrc = fs.readFileSync(path.join(ROOT, "server/src/routes/tenant-onboarding.routes.ts"), "utf8");
    expect(onboardSrc).toContain('createOrReplaceOtp(record.userId, "email_verify")');
    expect(onboardSrc).toContain("expiryMinutes: OTP_EXPIRY_MINUTES");
  });

  it("FIX-011: Strong password policy unified, Turnstile added, and 'Employee@123' removed", () => {
    expect(isStrongPassword("aaaaaaaa")).toBe(false);
    expect(isStrongPassword("12345678")).toBe(false);
    expect(isStrongPassword("StrongPass@2026")).toBe(true);
    expect(STRONG_PASSWORD_REGEX.test("weak")).toBe(false);

    const authSrc = fs.readFileSync(path.join(ROOT, "server/src/routes/auth.routes.ts"), "utf8");
    expect(authSrc).toContain('requireTurnstile("forgot_password")');
    expect(authSrc).toContain('requireTurnstile("verify_reset_otp")');
    expect(authSrc).not.toContain("allowLegacyMobileHeader: true");
    expect(authSrc).toContain('requireTurnstile("resend_verification")');
    expect(authSrc).toContain("data.newPassword === data.confirmPassword");

    const turnstileMwSrc = fs.readFileSync(path.join(ROOT, "server/src/middleware/turnstile.middleware.ts"), "utf8");
    expect(turnstileMwSrc).toContain('process.env.NODE_ENV !== "production"');
    expect(turnstileMwSrc).not.toContain('process.env.NODE_ENV !== "production" || allowLegacyMobileHeader');

    const unifiedSrc = fs.readFileSync(path.join(ROOT, "CMS/src/components/auth/UnifiedAuthPage.tsx"), "utf8");
    expect(unifiedSrc).toContain('action="forgot_password"');
    expect(unifiedSrc).toContain('action="verify_reset_otp"');
    expect(unifiedSrc).toContain('action="resend_verification"');
    expect(unifiedSrc).toContain("turnstileToken: actionTurnstileToken || undefined");

    const superAuthSrc = fs.readFileSync(path.join(ROOT, "CMS/src/components/auth/Super06AuthPage.tsx"), "utf8");
    expect(superAuthSrc).toContain('action="forgot_password"');
    expect(superAuthSrc).toContain("turnstileToken: forgotTurnstileToken || undefined");

    const activateSrc = fs.readFileSync(path.join(ROOT, "CMS/src/app/tenant/activate/page.tsx"), "utf8");
    expect(activateSrc).toContain('action="onboarding_send_otp"');
    expect(activateSrc).toContain("turnstileToken: turnstileToken || undefined");

    const empSvcSrc = fs.readFileSync(path.join(ROOT, "server/src/services/employee.service.ts"), "utf8");
    expect(empSvcSrc).not.toContain("Employee@123");
  });
});
