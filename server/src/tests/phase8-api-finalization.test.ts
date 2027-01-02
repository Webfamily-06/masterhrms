import { describe, expect, it, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import crypto from "crypto";

const { mockPrisma, mockSendOtpEmail, mockCreateOrReplaceOtp, mockCheckResend } = vi.hoisted(() => ({
  mockPrisma: {
    user: { findUnique: vi.fn() },
    overtimeRequest: { findFirst: vi.fn(), updateMany: vi.fn() },
    wfhRequest: { findFirst: vi.fn(), updateMany: vi.fn() },
    employee: { findFirst: vi.fn() },
    attendance: { findUnique: vi.fn(), update: vi.fn(), create: vi.fn() },
    leaveRequest: { findFirst: vi.fn() },
  },
  mockSendOtpEmail: vi.fn().mockResolvedValue(undefined),
  mockCreateOrReplaceOtp: vi.fn().mockResolvedValue({ otp: "123456" }),
  mockCheckResend: vi.fn().mockResolvedValue({ allowed: true, secondsRemaining: 0 }),
}));

vi.mock("../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
}));

vi.mock("../services/tenant-connection-manager.service", () => ({
  TenantConnectionManager: {
    getInstance: () => ({
      getClientForTenant: vi.fn().mockResolvedValue({ client: mockPrisma, strategy: "SHARED_SCHEMA", status: "ACTIVE" }),
    }),
    getClientForTenant: vi.fn().mockResolvedValue(mockPrisma),
  },
}));

vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => mockPrisma,
}));

vi.mock("../lib/otp", () => ({
  createOrReplaceOtp: mockCreateOrReplaceOtp,
  verifyOtpCode: vi.fn().mockResolvedValue({ ok: true }),
  checkResendEligibility: mockCheckResend,
  maskEmail: (email: string) => {
    const [u, d] = String(email).split("@");
    return `${u[0]}***@${d}`;
  },
  OTP_EXPIRY_MINUTES: 5,
}));

vi.mock("../lib/email", () => ({
  sendTwoFactorOtpEmail: mockSendOtpEmail,
  sendVerificationEmail: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
}));

vi.mock("../services/audit.service", () => ({
  AuditService: {
    logMutation: vi.fn().mockResolvedValue({ id: "audit-1" }),
    logSecurityEvent: vi.fn().mockResolvedValue({ id: "sec-1" }),
  },
}));

vi.mock("../services/notification.service", () => ({
  NotificationService: {
    createNotification: vi.fn().mockResolvedValue({ id: "notif-1" }),
  },
}));

vi.mock("../services/attendance.service", () => ({
  AttendanceService: {
    assertMonthUnlocked: vi.fn().mockResolvedValue(undefined),
  },
}));

let mockAuthUser: any = {
  userId: "u-mgr",
  id: "u-mgr",
  tenantId: "tenant-1",
  email: "mgr@example.test",
  roles: ["manager"],
  permissions: [],
};

vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!mockAuthUser) {
      return res.status(401).json({ success: false, error: "Authentication required", code: "UNAUTHORIZED" });
    }
    req.user = { ...mockAuthUser };
    req.tenantId = mockAuthUser.tenantId;
    next();
  },
  requireSuperAdmin: (_req: any, _res: any, next: any) => next(),
  requireRole: () => (_req: any, _res: any, next: any) => next(),
  invalidateAuthCache: vi.fn(),
}));

vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId;
    next();
  },
}));

import { buildApiErrorEnvelope, defaultErrorCodeForStatus, sendApiError } from "../lib/api-contract";
import { qzRouter } from "../routes/qz.routes";
import { handleReviewOvertimeRequest, handleReviewWfhRequest } from "../routes/hrm-extensions.routes";

describe("Phase 8 — API Finalization & Cross-Platform Contract Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthUser = {
      userId: "u-mgr",
      id: "u-mgr",
      tenantId: "tenant-1",
      email: "mgr@example.test",
      roles: ["manager"],
      permissions: [],
    };
  });

  // ── P8-API-004: Standardized Error Contract ───────────────────────────
  it("P8-API-004: api-contract produces consistent { success: false, error, code, requestId } envelopes", async () => {
    expect(defaultErrorCodeForStatus(401)).toBe("UNAUTHORIZED");
    expect(defaultErrorCodeForStatus(404)).toBe("NOT_FOUND");
    expect(defaultErrorCodeForStatus(429)).toBe("RATE_LIMITED");
    expect(defaultErrorCodeForStatus(500)).toBe("INTERNAL_ERROR");

    const env = buildApiErrorEnvelope({
      status: 404,
      error: "Not found",
      path: "/api/missing",
      requestId: "req-123",
    });
    expect(env).toEqual({
      success: false,
      error: "Not found",
      code: "NOT_FOUND",
      path: "/api/missing",
      requestId: "req-123",
    });

    const app = express();
    app.get("/err", (_req, res) => sendApiError(res, 422, "Invalid payload", "INVALID_PAYLOAD"));
    const r = await request(app).get("/err");
    expect(r.status).toBe(422);
    expect(r.body).toEqual({
      success: false,
      error: "Invalid payload",
      code: "INVALID_PAYLOAD",
    });
  });

  // ── P8-API-005: QZ-Tray Security & Error Sanitization ─────────────────
  it("P8-API-005: qzRouter fails closed (503) when unconfigured, requires auth on /sign, and sanitizes 500 errors", async () => {
    const prevCert = process.env.QZ_TRAY_CERTIFICATE;
    const prevKey = process.env.QZ_TRAY_PRIVATE_KEY;
    delete process.env.QZ_TRAY_CERTIFICATE;
    delete process.env.QZ_TRAY_PRIVATE_KEY;

    const app = express();
    app.use(express.json());
    app.use("/api/qz", qzRouter);

    const certRes = await request(app).get("/api/qz/certificate");
    expect(certRes.status).toBe(503);
    expect(certRes.body.success).toBe(false);
    expect(certRes.body.code).toBe("QZ_NOT_CONFIGURED");

    mockAuthUser = null;
    const unauthSign = await request(app).post("/api/qz/sign").send({ request: "payload" });
    expect(unauthSign.status).toBe(401);

    mockAuthUser = {
      userId: "u-mgr",
      id: "u-mgr",
      tenantId: "tenant-1",
      email: "mgr@example.test",
      roles: ["manager"],
    };
    const signMissing = await request(app).post("/api/qz/sign").send({ request: "payload" });
    expect(signMissing.status).toBe(503);
    expect(signMissing.body.code).toBe("QZ_NOT_CONFIGURED");

    const spy = vi.spyOn(crypto, "createSign").mockImplementationOnce(() => {
      throw new Error("SECRET_INTERNAL_OPENSSL_PATH");
    });
    process.env.QZ_TRAY_CERTIFICATE = "-----BEGIN CERTIFICATE-----\nFAKE\n-----END CERTIFICATE-----";
    process.env.QZ_TRAY_PRIVATE_KEY = "-----BEGIN PRIVATE KEY-----\nFAKE\n-----END PRIVATE KEY-----";
    const errRes = await request(app).post("/api/qz/sign").send({ request: "hello" });
    expect(errRes.status).toBe(500);
    expect(errRes.body.success).toBe(false);
    expect(errRes.body.code).toBe("QZ_SIGNING_ERROR");
    expect(JSON.stringify(errRes.body)).not.toContain("SECRET_INTERNAL_OPENSSL_PATH");
    spy.mockRestore();

    if (prevCert !== undefined) process.env.QZ_TRAY_CERTIFICATE = prevCert;
    else delete process.env.QZ_TRAY_CERTIFICATE;
    if (prevKey !== undefined) process.env.QZ_TRAY_PRIVATE_KEY = prevKey;
    else delete process.env.QZ_TRAY_PRIVATE_KEY;
  });

  // ── P8-API-002: Shared WFH & Overtime Handlers (canonical + alias) ────
  it("P8-API-002: handleReviewOvertimeRequest accepts legacy { action: 'approve' } and canonical { status: 'approved' }", async () => {
    const app = express();
    app.use(express.json());
    app.put("/api/overtime/:id/review", (req: any, res) => {
      req.user = mockAuthUser;
      req.tenantId = mockAuthUser.tenantId;
      return handleReviewOvertimeRequest(req, res);
    });
    app.post("/api/v1/hr/attendance/overtime-requests/:id/action", (req: any, res) => {
      req.user = mockAuthUser;
      req.tenantId = mockAuthUser.tenantId;
      return handleReviewOvertimeRequest(req, res);
    });

    mockPrisma.employee.findFirst.mockResolvedValue({ id: "emp-mgr" });
    mockPrisma.overtimeRequest.findFirst.mockResolvedValue({
      id: "ot-1",
      tenantId: "tenant-1",
      employeeId: "emp-report",
      status: "pending",
      overtimeDate: new Date("2026-12-01"),
      hoursRequested: 2,
      employee: { id: "emp-report", userId: "u-report", managerId: "emp-mgr" },
    });
    mockPrisma.overtimeRequest.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.attendance.findUnique.mockResolvedValue(null);
    mockPrisma.attendance.create.mockResolvedValue({ id: "att-1" });

    const r1 = await request(app)
      .post("/api/v1/hr/attendance/overtime-requests/ot-1/action")
      .send({ action: "approve", remarks: "Legacy mobile client" });
    expect(r1.status).toBe(200);

    // Self-approval must still be blocked on both canonical and alias paths
    mockPrisma.overtimeRequest.findFirst.mockResolvedValue({
      id: "ot-self",
      tenantId: "tenant-1",
      employeeId: "emp-mgr",
      status: "pending",
      overtimeDate: new Date("2026-12-01"),
      hoursRequested: 2,
      employee: { id: "emp-mgr", userId: "u-mgr", managerId: "emp-dir" },
    });
    const rSelf = await request(app)
      .put("/api/overtime/ot-self/review")
      .send({ status: "approved" });
    expect(rSelf.status).toBe(403);
    expect(rSelf.body.code).toBe("SELF_APPROVAL_FORBIDDEN");
  });

  it("P8-API-002: handleReviewWfhRequest accepts legacy { action: 'reject' } and blocks already-decided (409)", async () => {
    const app = express();
    app.use(express.json());
    app.post("/api/v1/hr/attendance/wfh-requests/:id/action", (req: any, res) => {
      req.user = mockAuthUser;
      req.tenantId = mockAuthUser.tenantId;
      return handleReviewWfhRequest(req, res);
    });

    mockPrisma.employee.findFirst.mockResolvedValue({ id: "emp-mgr" });
    mockPrisma.wfhRequest.findFirst.mockResolvedValue({
      id: "wfh-1",
      tenantId: "tenant-1",
      employeeId: "emp-report",
      status: "pending",
      fromDate: new Date("2026-12-02"),
      toDate: new Date("2026-12-02"),
      employee: { id: "emp-report", userId: "u-report", managerId: "emp-mgr" },
    });
    mockPrisma.wfhRequest.updateMany.mockResolvedValue({ count: 1 });

    const rOk = await request(app)
      .post("/api/v1/hr/attendance/wfh-requests/wfh-1/action")
      .send({ action: "reject", reviewRemarks: "Sprint kickoff in office" });
    expect(rOk.status).toBe(200);

    mockPrisma.wfhRequest.findFirst.mockResolvedValue({
      id: "wfh-done",
      tenantId: "tenant-1",
      employeeId: "emp-report",
      status: "approved",
      fromDate: new Date("2026-12-02"),
      toDate: new Date("2026-12-02"),
      employee: { id: "emp-report", userId: "u-report", managerId: "emp-mgr" },
    });
    const r409 = await request(app)
      .post("/api/v1/hr/attendance/wfh-requests/wfh-done/action")
      .send({ action: "reject" });
    expect(r409.status).toBe(409);
    expect(r409.body.code).toBe("ALREADY_DECIDED");
  });

  // ── P8-API-001: Auth /request-otp source contract + OTP helper wiring ─
  it("P8-API-001: auth.routes.ts exposes authenticated rate-limited POST /request-otp for payroll 2FA", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const authSrc = fs.readFileSync(
      path.resolve(__dirname, "..", "routes", "auth.routes.ts"),
      "utf8"
    );
    expect(authSrc).toContain('authRouter.post("/request-otp", ...authCredentialRateLimiter, requireAuth');
    expect(authSrc).toContain('const otpScope = purposeRaw === "password_change" ? "password_change" : "login_2fa";');
    expect(authSrc).toContain('...(!isProd && !emailSent ? { devOtp: otp } : {}),');
  });
});
