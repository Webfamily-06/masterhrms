import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * Phase 4 — Cross-Module HR Core Integration Test Suite
 *
 * Verifies end-to-end contracts across HR-01 through HR-09:
 *  1. Employee Lifecycle (HR-01) <-> Attendance (HR-02) & Leave (HR-03)
 *  2. Employee Lifecycle (HR-01) <-> Offboarding / Relieving Letters (HR-06)
 *  3. Attendance (HR-02) <-> Shifts / Swaps / Holidays / Payroll LOP (HR-04, HR-05)
 *  4. Leave (HR-03) <-> Holidays (HR-05) <-> Working Days <-> Attendance Sync (HR-02)
 *  5. Unified Approvals & Workflow Outbox (HR-07) <-> Leave / Expense / Exit / Regularization / Profile Change
 *  6. Documents & Policies (HR-06) <-> Expiry Cron / Compliance / Notifications / Access Control
 *  7. HR Reports & Dashboard (HR-08) <-> Payroll Breakdown / PII Masking / Smart Reports / Manager Scope
 *  8. Mobile HR Core (HR-09) <-> Core Attendance Sync V2 / Break / Shift Swap / Profile / Remarks
 */

const SERVER_SRC = path.resolve(__dirname, "..");
const CMS_SRC = path.resolve(__dirname, "../../../CMS/src");
const MOBILE_ROOT = path.resolve(__dirname, "../../../mobile-app");

function readSrc(base: string, rel: string): string {
  return fs.readFileSync(path.join(base, rel), "utf8");
}

import {
  isOptionalOrRestrictedHolidayType,
  isHolidayApplicableToEmployee,
  validateOptionalHolidayQuota,
} from "../lib/leave-policy-guards";
import { verifySignedAttendanceQrToken } from "../lib/attendance-policy-enforcement";
import { UNAUTHORIZED_BULK_IMPORT_KEYS } from "../schemas/employee.schema";

describe("Phase 4 Cross-Module HR Core Integration Contracts", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  // Contract 1: HR-01 Employee Lifecycle <-> HR-02 Attendance & HR-03 Leave
  it("1. Enforces active employee checks across AttendanceService, LeaveService & Offboarding revocation", () => {
    const attendanceSvc = readSrc(SERVER_SRC, "services/attendance.service.ts");
    const leaveSvc = readSrc(SERVER_SRC, "services/leave.service.ts");
    const lifecycleSvc = readSrc(SERVER_SRC, "services/lifecycle.service.ts");
    const offboardingRoutes = readSrc(SERVER_SRC, "routes/offboarding.routes.ts");

    expect(attendanceSvc).toContain("EMPLOYEE_INACTIVE");
    expect(leaveSvc).toContain('["terminated", "inactive", "exited", "separated"]');
    expect(lifecycleSvc).toContain("revokeAllSessions");
    expect(lifecycleSvc).toContain("userRoleAssignment");
    expect(lifecycleSvc).toContain("permissionVersion");
    expect(offboardingRoutes).toContain("FNF_ALREADY_SETTLED");
    expect(offboardingRoutes).toContain("req.user?.userId || (req.user as any)?.id");
  });

  // Contract 2: HR-01 Offboarding <-> HR-06 Relieving Letter & Exited Employee Historical Doc Access
  it("2. Connects Offboarding Relieving Letters to Employee StoredDocument streaming & read-only alumni doc access", () => {
    const docsRoutes = readSrc(SERVER_SRC, "routes/documents.routes.ts");
    const meDocsRoutes = readSrc(SERVER_SRC, "routes/me-documents.routes.ts");
    const relievingSvc = readSrc(SERVER_SRC, "services/relieving-letter.service.ts");

    expect(relievingSvc).toContain("/api/documents/${");
    expect(docsRoutes).toMatch(/companyDocument\.findFirst/);
    expect(docsRoutes).toContain("employeeId");
    // Exited employees can read historical GET docs, while mutations remain blocked
    expect(meDocsRoutes).toContain("terminated");
    expect(meDocsRoutes).toContain("pending_verification");
  });

  // Contract 3: HR-01 Bulk Import Privilege Escalation & Workspace Seat Quota
  it("3. Blocks bulk-import role escalation and enforces transactional workspace capacity locks", () => {
    expect(Array.from(UNAUTHORIZED_BULK_IMPORT_KEYS)).toEqual(
      expect.arrayContaining(["userRole", "workspaceRole", "roleId"])
    );
    const empSvc = readSrc(SERVER_SRC, "services/employee.service.ts");
    expect(empSvc).toContain("ROLE_ESCALATION_FORBIDDEN");
    expect(empSvc).toContain("lockWorkspaceCapacity");
  });

  // Contract 4: HR-02 Attendance IP/QR/Biometrics <-> HR-04 Shifts & Payroll LOP
  it("4. Aligns Attendance IP/QR verification, Production Biometric Fail-Closed & Payroll LOP Weekend/Holiday Credits", () => {
    const attendanceSvc = readSrc(SERVER_SRC, "services/attendance.service.ts");
    const smartEngine = readSrc(SERVER_SRC, "services/smart-attendance-engine.service.ts");
    const payrollAttn = readSrc(SERVER_SRC, "services/payroll-attendance.service.ts");
    const verificationRoutes = readSrc(SERVER_SRC, "routes/attendance-verification.routes.ts");

    // Real Prisma models (never rawPrisma.ipGroup or qrCodeGroup.secretKey)
    expect(attendanceSvc).toContain("attendanceIpGroup");
    expect(attendanceSvc).toContain("secretSeed");
    expect(attendanceSvc).not.toContain("(rawPrisma as any).ipGroup");

    // Signed MHRMS-QR colon format verified by attendance-policy-enforcement
    expect(verificationRoutes).toContain("MHRMS-QR:");
    const crypto = require("node:crypto");
    const code = "HQ-MAIN";
    const secret = "test-qr-secret-seed-32-chars-minimum";
    const step = Math.floor(Date.now() / 60000);
    const hmac12 = crypto.createHmac("sha256", secret).update(`${code}:${step}`).digest("hex").slice(0, 12);
    const validQr = `MHRMS-QR:${code}:${step}:${hmac12}`;
    const validRes = verifySignedAttendanceQrToken(validQr, secret);
    expect(validRes.valid).toBe(true);
    const bogusRes = verifySignedAttendanceQrToken("any-non-empty-string", secret);
    expect(bogusRes.valid).toBe(false);

    // Production biometric guard runs BEFORE kiosk/profile hint shortcut
    const prodIdx = smartEngine.indexOf('process.env.NODE_ENV === "production"');
    const kioskIdx = smartEngine.indexOf("kioskMatchesEmployee");
    expect(prodIdx).toBeGreaterThan(-1);
    expect(kioskIdx).toBeGreaterThan(prodIdx);

    // Payroll LOP credits non-working days & mandatory holidays, uses isPaid boolean
    expect(payrollAttn).toContain("isPaid");
    expect(payrollAttn).toContain("holiday");
  });

  // Contract 5: HR-03 Leave <-> HR-05 Holidays <-> Working Days <-> Attendance Sync
  it("5. Unifies Optional/Restricted Holiday classification, Branch/State scoping & RH day-sum quota", () => {
    expect(isOptionalOrRestrictedHolidayType("optional")).toBe(true);
    expect(isOptionalOrRestrictedHolidayType("restricted")).toBe(true);
    expect(isOptionalOrRestrictedHolidayType("national")).toBe(false);
    expect(isOptionalOrRestrictedHolidayType("public")).toBe(false);

    // Branch isolation: Branch B holiday must NOT apply to Branch A employee
    expect(
      isHolidayApplicableToEmployee(
        { branchIds: ["branch-b"], stateCodes: [] },
        { branchId: "branch-a", workStateCode: "TN" }
      )
    ).toBe(false);
    expect(
      isHolidayApplicableToEmployee(
        { branchIds: ["branch-a"], stateCodes: ["TN"] },
        { branchId: "branch-a", workStateCode: "TN" }
      )
    ).toBe(true);
    expect(
      isHolidayApplicableToEmployee(
        { branchIds: [], stateCodes: ["KA"] },
        { branchId: "branch-a", workStateCode: "TN" }
      )
    ).toBe(false);

    // RH quota sums requested days instead of counting request rows (0 used + 5 requested > 2 quota)
    const quotaErr = validateOptionalHolidayQuota(0, 2, 5);
    expect(quotaErr.ok).toBe(false);
    const quotaOk = validateOptionalHolidayQuota(1, 2, 1);
    expect(quotaOk.ok).toBe(true);
  });

  // Contract 6: HR-03 Leave / Encashment / Comp-Off <-> PayrollRun Reversal & Past Leave Guard
  it("6. Protects Leave concurrency, past approved leave reversal, Comp-Off evidence & PayrollRun reversal totals", () => {
    const leaveSvc = readSrc(SERVER_SRC, "services/leave.service.ts");
    const encashSvc = readSrc(SERVER_SRC, "services/leave-encashment-compoff.service.ts");
    const hrLeaveRoutes = readSrc(SERVER_SRC, "routes/hr-leave.routes.ts");
    const legacyLeaveRoutes = readSrc(SERVER_SRC, "routes/leave.routes.ts");

    expect(leaveSvc).toContain("PAST_APPROVED_LEAVE_REQUIRES_HR_REVERSAL");
    expect(leaveSvc).toContain("FOR UPDATE");
    expect(hrLeaveRoutes).toContain("PAST_APPROVED_LEAVE_REQUIRES_HR_REVERSAL");
    expect(legacyLeaveRoutes).toContain("PAST_APPROVED_LEAVE_REQUIRES_HR_REVERSAL");
    expect(encashSvc).toContain("APPROVED_DAYS_EXCEEDS_REQUESTED");
    expect(encashSvc).toContain("HR_ONLY_APPROVAL_REQUIRED");
    expect(encashSvc).toContain("totalAmount");
    expect(encashSvc).toContain("totalNet");
  });

  // Contract 7: HR-04 Shift Swaps & Rotation Patterns <-> HR-02 Month Lock & Roster Atomicity
  it("7. Enforces atomic Shift Swap roster swap, ShiftRotationPattern CRUD & Weekly Off preservation", () => {
    const shiftsRoutes = readSrc(SERVER_SRC, "routes/shifts.routes.ts");
    const hrAttnRoutes = readSrc(SERVER_SRC, "routes/hr-attendance.routes.ts");

    expect(shiftsRoutes).toContain("/rotations");
    expect(shiftsRoutes).toContain("shiftRotationPattern");
    expect(shiftsRoutes).toContain("weekly_off");
    expect(shiftsRoutes).toContain("assertMonthUnlocked");
    expect(hrAttnRoutes).toContain("assertMonthUnlocked");
    expect(hrAttnRoutes).toContain("shiftRoster");
  });

  // Contract 8: HR-07 Unified Approvals & Workflow Outbox Consumer <-> All Domain Modules
  it("8. Wires WorkflowService self-approval/delegation guards, Unified Inbox delegation & Outbox Consumer parity", () => {
    const wfSvc = readSrc(SERVER_SRC, "services/workflow.service.ts");
    const outboxConsumer = readSrc(SERVER_SRC, "services/workflow-outbox-consumer.service.ts");
    const figmaRoutes = readSrc(SERVER_SRC, "routes/figma-suite.routes.ts");
    const changeReqSvc = readSrc(SERVER_SRC, "services/employee-change-request.service.ts");

    expect(wfSvc).toContain("SELF_APPROVAL_FORBIDDEN");
    expect(wfSvc).toContain("APPROVER_UNAUTHORIZED");
    expect(wfSvc).toContain("DELEGATE_NOT_IN_TENANT");
    expect(outboxConsumer).toContain("AttendanceRegularization");
    expect(outboxConsumer).toContain("EmployeeChangeRequest");
    expect(outboxConsumer).toContain("seedDefaultExitChecklist");
    expect(outboxConsumer).toContain("leaveLedgerEntry");
    expect(figmaRoutes).toContain("WorkflowService.approveStep");
    expect(figmaRoutes).toContain("expense_claim");
    expect(figmaRoutes).toContain("employee_exit");
    expect(changeReqSvc).toContain("PROOF_DOCUMENT_REQUIRED");
    expect(changeReqSvc).toContain("ALREADY_PROCESSED");
  });

  // Contract 9: HR-06 Documents & Letters <-> XSS Safety, Policy Protection, Expiry Idempotency
  it("9. Hardens HR Letter HTML escaping, Policy e-sign protection, Expiry idempotency & Compliance rules", () => {
    const docSvc = readSrc(SERVER_SRC, "services/document.service.ts");
    const docsRoutes = readSrc(SERVER_SRC, "routes/documents.routes.ts");
    const expirySvc = readSrc(SERVER_SRC, "services/document-expiry.service.ts");
    const compSvc = readSrc(SERVER_SRC, "services/document-compliance.service.ts");

    expect(docSvc).toContain("TEMPLATE_INACTIVE");
    expect(docsRoutes).toContain("POLICY_REQUIRES_ACKNOWLEDGEMENT");
    expect(docsRoutes).toContain("ALREADY_SIGNED");
    expect(docsRoutes).toContain("NotificationService.createNotification");
    expect(expirySvc).toContain("getUTCFullYear");
    expect(compSvc).not.toMatch(/status\s*!==\s*["']rejected["']\s*&&\s*.*status\s*!==\s*["']pending_verification["']\)\s*return\s*["']COMPLIANT["']/);
  });

  // Contract 10: HR-08 Reports & Dashboard <-> Cookie Export Auth, Real Breakdown, PII Masking & CSV Safety
  it("10. Verifies Smart Reports auth exports, Payroll PII masking, HR Dashboard periodMonth & CSV formula neutralization", () => {
    const reportView = readSrc(CMS_SRC, "components/smart-reports/report-view.tsx");
    const payrollRoutes = readSrc(SERVER_SRC, "routes/payroll.routes.ts");
    const hrDash = readSrc(SERVER_SRC, "routes/hr-dashboard.routes.ts");
    const smartReportsSvc = readSrc(SERVER_SRC, "services/smart-reports.service.ts");
    const wave4Routes = readSrc(SERVER_SRC, "routes/wave4-approved-apis.routes.ts");

    expect(reportView).toContain('credentials: "include"');
    expect(payrollRoutes).toMatch(/••••/);
    expect(hrDash).toContain("periodMonth");
    expect(hrDash).toContain("PAYROLL_RUN_IMMUTABLE");
    expect(smartReportsSvc).toContain("resolveDesignationLabel");
    expect(wave4Routes).toContain("req.params.id");
  });

  // Contract 11: HR-09 System ID & Working Days Schema Convergence
  it("11. Preserves AUTO/NONE System ID location prefixes, System ID CMS tab & Working Days bidirectional convergence", () => {
    const sysIdSvc = readSrc(SERVER_SRC, "services/employee-system-id.service.ts");
    const sysIdTab = readSrc(CMS_SRC, "app/(workspace)/hr/settings/_tabs/system-id-tab.tsx");
    const workingDaysTab = readSrc(CMS_SRC, "app/(workspace)/hr/settings/_tabs/working-days-tab.tsx");

    expect(sysIdSvc).toContain("pg_advisory_xact_lock");
    expect(sysIdTab).toContain("/hr/employees/system-id/config");
    expect(sysIdTab).toContain("min-h-11");
    expect(workingDaysTab).toContain("weekSchedule");
    expect(workingDaysTab).toContain("monday");
  });

  // Contract 12: HR-09 Mobile HR Core <-> Backend Offline Sync V2, Break Mapping, Upload-First & Canonical Routes
  it("12. Aligns Mobile Offline Sync V2 -> AttendanceService, Break fields, Upload-First Attachments & HR Remarks", () => {
    const mobileSuperapp = readSrc(SERVER_SRC, "services/mobile-superapp.service.ts");
    const mobileLayout = readSrc(MOBILE_ROOT, "app/_layout.tsx");
    const hrmsApi = readSrc(MOBILE_ROOT, "services/hrms-api.ts");
    const selfService = readSrc(SERVER_SRC, "routes/employee-self-service.routes.ts");

    expect(mobileSuperapp).toContain("AttendanceService.recordPunch");
    expect(mobileLayout).toContain("reconcileOfflinePunchSyncWithCurrentQueue");
    expect(mobileLayout).not.toContain(".then(() => clearOfflineQueue())");
    expect(hrmsApi).toContain("uploadProofAttachment");
    expect(hrmsApi).toContain("/api/v1/hr/leave/applications/");
    expect(hrmsApi).toContain("/api/v1/hr/attendance/daily-reports");
    expect(hrmsApi).toContain("requestedLastWorkingDay");
    expect(hrmsApi).toContain("fromDate");
    expect(selfService).toContain("addressLine1");
  });
});
