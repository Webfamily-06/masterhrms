import { describe, expect, it, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

const { mockPrisma, mockAuditLogMutation, mockReadEmployeePii } = vi.hoisted(() => ({
  mockPrisma: {
    employeeExit: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() },
    exitChecklistItem: { findUnique: vi.fn(), update: vi.fn() },
    employee: { findFirst: vi.fn(), findUnique: vi.fn() },
    jobPosting: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() },
    jobCandidate: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() },
    trainingCourse: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() },
    courseEnrollment: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn(), delete: vi.fn(), upsert: vi.fn() },
    okrObjective: { findFirst: vi.fn(), findUnique: vi.fn() },
    tenant: { findUnique: vi.fn() },
    companyProfile: { findUnique: vi.fn() },
    payslip: { findMany: vi.fn() },
    employeeTaxDeclaration: { findFirst: vi.fn() },
    auditLog: { create: vi.fn() },
    poshIccMember: { create: vi.fn() },
    poshComplaintCase: { updateMany: vi.fn(), create: vi.fn() },
    benefitPlan: { create: vi.fn() },
    benefitClaim: { updateMany: vi.fn() },
    competencySkill: { create: vi.fn() },
    ewaPolicyConfig: { upsert: vi.fn() },
    whatsAppBotConfig: { upsert: vi.fn(), findUnique: vi.fn() },
  },
  mockAuditLogMutation: vi.fn().mockResolvedValue({ id: "audit-1" }),
  mockReadEmployeePii: vi.fn((row: any) => ({
    pan: row?.panEnc ? "DECRYPTED-PAN-1234" : (row?.pan ?? null),
    aadhaar: row?.aadhaarEnc ? "DECRYPTED-AADHAAR" : (row?.aadhaar ?? null),
    uan: row?.uanEnc ? "100999888777" : (row?.uan ?? null),
    esiNumber: row?.esiNumberEnc ? "31001234560001001" : (row?.esiNumber ?? null),
    pfNumber: row?.pfNumberEnc ? "MHBAN00123450000001234" : (row?.pfNumber ?? null),
    bankAccount: row?.bankAccountEnc ? "999900001111" : (row?.bankAccount ?? null),
    bankIfsc: row?.bankIfscEnc ? "HDFC0000123" : (row?.bankIfsc ?? null),
  })),
}));

vi.mock("../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
}));

vi.mock("../services/tenant-connection-manager.service", () => ({
  TenantConnectionManager: {
    getClientForTenant: vi.fn().mockResolvedValue(mockPrisma),
  },
}));

vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => mockPrisma,
}));

vi.mock("../services/audit.service", () => ({
  AuditService: {
    logMutation: mockAuditLogMutation,
    logSecurityEvent: vi.fn().mockResolvedValue({ id: "sec-audit-1" }),
  },
}));

vi.mock("../lib/pii-encryption", () => ({
  readEmployeePii: mockReadEmployeePii,
  buildEmployeePiiDualWriteData: vi.fn(() => ({})),
  decryptPii: vi.fn((v: any) => v),
  encryptPii: vi.fn((v: any) => v),
}));

let currentMockUser: any = {
  userId: "user-a",
  id: "user-a",
  tenantId: "tenant-a",
  email: "admin@tenanta.test",
  roles: ["tenant_admin", "hr_admin"],
  permissions: ["*"],
};

vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = { ...currentMockUser };
    req.tenantId = currentMockUser.tenantId;
    next();
  },
  invalidateAuthCache: vi.fn(),
}));

vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId;
    next();
  },
}));

vi.mock("../middleware/entitlements", () => ({
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
  requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
  checkTenantEntitlement: vi.fn().mockResolvedValue(true),
}));

vi.mock("../middleware/addon-access", () => ({
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
}));

import { LmsService, LmsServiceError } from "../services/lms.service";
import { lmsRouter } from "../routes/lms.routes";
import { offboardingRouter } from "../routes/offboarding.routes";
import { recruitmentRouter } from "../routes/recruitment.routes";
import { trainingRouter } from "../routes/training.routes";
import { okrRouter } from "../routes/okr.routes";
import { complianceRouter } from "../routes/compliance.routes";
import { hrPoshComplianceRouter, mePoshRouter } from "../routes/posh-compliance.routes";
import { hrBenefitsRouter } from "../routes/benefits-admin.routes";
import { hrSuccessionSkillsRouter, hrEwaRouter } from "../routes/wave3-talent-ewa-ai.routes";
import { hrWhatsappBotRouter } from "../routes/whatsapp-ess.routes";

function makeApp(basePath: string, router: express.Router) {
  const app = express();
  app.use(express.json());
  app.use(basePath, router);
  return app;
}

describe("Phase 7 — Extended Enterprise Security, Isolation, PII & Audit Trails", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentMockUser = {
      userId: "user-a",
      id: "user-a",
      tenantId: "tenant-a",
      email: "admin@tenanta.test",
      roles: ["tenant_admin", "hr_admin"],
      permissions: ["*"],
    };
  });

  // ── P7-EXT03-001: LMS Certificate IDOR Protection ─────────────────────
  it("P7-EXT03-001: blocks non-admin employee from reading another employee's LMS certificate (403)", async () => {
    mockPrisma.courseEnrollment.findFirst.mockResolvedValue({
      id: "enr-other",
      tenantId: "tenant-a",
      status: "completed",
      certificateId: "CERT-2026-OTHER",
      score: 94,
      updatedAt: new Date("2026-12-01T00:00:00Z"),
      course: { title: "Security Basics" },
      employee: { id: "emp-other", userId: "user-other", firstName: "Other", lastName: "User" },
    });

    currentMockUser = {
      userId: "user-learner",
      id: "user-learner",
      tenantId: "tenant-a",
      email: "learner@tenanta.test",
      roles: ["employee"],
      permissions: [],
    };

    const app = makeApp("/api/lms", lmsRouter);
    const res = await request(app).get("/api/lms/enrollments/enr-other/certificate");
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("LMS_FORBIDDEN");
  });

  it("P7-EXT03-001: allows owning learner to read own LMS certificate (200)", async () => {
    mockPrisma.courseEnrollment.findFirst.mockResolvedValue({
      id: "enr-own",
      tenantId: "tenant-a",
      status: "completed",
      certificateId: "CERT-2026-OWN",
      score: 88,
      updatedAt: new Date("2026-12-01T00:00:00Z"),
      course: { title: "Security Basics" },
      employee: { id: "emp-own", userId: "user-learner", firstName: "Self", lastName: "Learner" },
    });

    currentMockUser = {
      userId: "user-learner",
      id: "user-learner",
      tenantId: "tenant-a",
      email: "learner@tenanta.test",
      roles: ["employee"],
      permissions: [],
    };

    const app = makeApp("/api/lms", lmsRouter);
    const res = await request(app).get("/api/lms/enrollments/enr-own/certificate");
    expect(res.status).toBe(200);
    expect(res.body.certificate.certificateId).toBe("CERT-2026-OWN");
  });

  it("P7-EXT03-001: LmsService.getCertificate throws 404 LmsServiceError when missing", async () => {
    mockPrisma.courseEnrollment.findFirst.mockResolvedValue(null);
    await expect(
      LmsService.getCertificate("tenant-a", "missing-enr", { actorUserId: "user-a", isAdmin: true })
    ).rejects.toBeInstanceOf(LmsServiceError);
  });

  // ── P7-EXT02-001: Offboarding fail-closed tenant guard ────────────────
  it("P7-EXT02-001: offboarding fails closed (403) when tenantId is missing and blocks cross-tenant exit (404)", async () => {
    const app = makeApp("/api/offboarding", offboardingRouter);

    currentMockUser = { ...currentMockUser, tenantId: undefined };
    const noTenantRes = await request(app).get("/api/offboarding/exits/exit-1");
    expect(noTenantRes.status).toBe(403);

    currentMockUser = { ...currentMockUser, tenantId: "tenant-a" };
    mockPrisma.employeeExit.findFirst.mockResolvedValue({
      id: "exit-b",
      tenantId: "tenant-b",
    });
    const crossTenantRes = await request(app).delete("/api/offboarding/exits/exit-b");
    expect(crossTenantRes.status).toBe(404);
    expect(mockPrisma.employeeExit.delete).not.toHaveBeenCalled();
  });

  // ── P7-EXT01-001: Recruitment fail-closed tenant guard ────────────────
  it("P7-EXT01-001: recruitment fails closed (403) without tenantId and scopes findFirst by tenantId", async () => {
    const app = makeApp("/api/recruitment", recruitmentRouter);

    currentMockUser = { ...currentMockUser, tenantId: "" };
    const noTenantRes = await request(app).get("/api/recruitment/jobs/job-1");
    expect(noTenantRes.status).toBe(403);

    currentMockUser = { ...currentMockUser, tenantId: "tenant-a" };
    mockPrisma.jobPosting.findFirst.mockResolvedValue(null);
    const notFoundRes = await request(app).delete("/api/recruitment/jobs/job-other");
    expect(notFoundRes.status).toBe(404);
    expect(mockPrisma.jobPosting.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "job-other", tenantId: "tenant-a" } })
    );
  });

  // ── P7-EXT03-002 & P7-EXT03-003: Training isolation + audit trail ─────
  it("P7-EXT03-002/003: training enforces tenantId fail-closed and writes AuditService on delete", async () => {
    const app = makeApp("/api/training", trainingRouter);

    currentMockUser = { ...currentMockUser, tenantId: undefined };
    const noTenantRes = await request(app).get("/api/training/courses/course-1");
    expect(noTenantRes.status).toBe(403);

    currentMockUser = { ...currentMockUser, tenantId: "tenant-a" };
    mockPrisma.trainingCourse.findFirst.mockResolvedValue({
      id: "course-1",
      tenantId: "tenant-a",
      title: "POSH Awareness",
    });
    mockPrisma.trainingCourse.delete.mockResolvedValue({ id: "course-1" });

    const delRes = await request(app).delete("/api/training/courses/course-1");
    expect(delRes.status).toBe(200);
    expect(mockAuditLogMutation).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: "tenant-a",
        action: "TRAINING_COURSE_DELETED",
        entityId: "course-1",
      })
    );
  });

  // ── P7-EXT08-001: Compliance reads encrypted PII via readEmployeePii ──
  it("P7-EXT08-001: compliance statutory forms decrypt *_enc columns via readEmployeePii when plaintext is null", async () => {
    mockPrisma.employee.findFirst.mockResolvedValue({
      id: "emp-1",
      tenantId: "tenant-a",
      firstName: "Asha",
      lastName: "Verma",
      uan: null,
      uanEnc: "enc:v1:k1:mock-uan",
      pfNumber: null,
      pfNumberEnc: "enc:v1:k1:mock-pf",
      esiNumber: null,
      esiNumberEnc: "enc:v1:k1:mock-esi",
      joinedAt: new Date("2024-04-01"),
    });
    mockPrisma.tenant.findUnique.mockResolvedValue({
      id: "tenant-a",
      name: "Acme Test Corp",
      tan: "MUMA12345B",
    });

    const app = makeApp("/api/compliance", complianceRouter);
    const res = await request(app).get("/api/compliance/forms/form-19?employeeId=emp-1");
    expect(res.status).toBe(200);
    expect(mockReadEmployeePii).toHaveBeenCalled();
    expect(res.body.employeeDetails.uan).toBe("100999888777");
    expect(res.body.employeeDetails.pfAccountNumber).toBe("MHBAN00123450000001234");
    expect(res.body.employeeDetails.esiNumber).toBe("31001234560001001");
  });

  // ── P7-EXT04-001: OKR findFirst scoping ───────────────────────────────
  it("P7-EXT04-001: OKR objective detail uses tenant-scoped findFirst", async () => {
    mockPrisma.okrObjective.findFirst.mockResolvedValue(null);
    const app = makeApp("/api/addons/okr", okrRouter);
    const res = await request(app).get("/api/addons/okr/objectives/obj-cross-tenant");
    expect(res.status).toBe(404);
    expect(mockPrisma.okrObjective.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "obj-cross-tenant", tenantId: "tenant-a" } })
    );
  });

  // ── P7-EXT08-002: POSH Sec 16 audit redaction ─────────────────────────
  it("P7-EXT08-002: POSH complaint lodging audits without exposing complainant identity or narrative", async () => {
    mockPrisma.employee.findFirst.mockResolvedValue({
      id: "emp-complainant",
      employeeCode: "EMP001",
      firstName: "Secret",
      lastName: "Name",
    });
    mockPrisma.poshComplaintCase.create.mockResolvedValue({
      id: "posh-case-1",
      caseCode: "POSH-001",
      status: "received",
      reportedAt: new Date("2026-12-01"),
      inquiryDeadlineAt: new Date("2027-03-01"),
    });

    const app = makeApp("/api/me/posh", mePoshRouter);
    const res = await request(app).post("/api/me/posh/cases").send({
      respondentName: "Confidential Respondent",
      summary: "Strictly confidential narrative must never appear in audit logs",
      conciliationRequested: false,
    });
    expect(res.status).toBe(201);
    expect(mockAuditLogMutation).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: "tenant-a",
        actorEmail: null,
        action: "POSH_CASE_LODGED",
        entityId: "posh-case-1",
        newState: expect.objectContaining({ redactedPerSec16: true }),
      })
    );
    const serialized = JSON.stringify(mockAuditLogMutation.mock.calls[0][0]);
    expect(serialized).not.toContain("Confidential Respondent");
    expect(serialized).not.toContain("Strictly confidential narrative");
  });

  // ── P7-EXT06-001: Benefits admin audit trail ──────────────────────────
  it("P7-EXT06-001: benefits claim review emits AuditService.logMutation", async () => {
    mockPrisma.benefitClaim.updateMany.mockResolvedValue({ count: 1 });
    const app = makeApp("/api/hr/benefits", hrBenefitsRouter);
    const res = await request(app).post("/api/hr/benefits/claims/claim-1/review").send({
      status: "approved",
      approvedAmountInr: 1500,
    });
    expect(res.status).toBe(200);
    expect(mockAuditLogMutation).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: "tenant-a",
        action: "BENEFIT_CLAIM_REVIEWED",
        entityId: "claim-1",
      })
    );
  });

  // ── P7-EXT05-001: Succession skills audit trail ───────────────────────
  it("P7-EXT05-001: succession skill creation emits AuditService.logMutation", async () => {
    mockPrisma.competencySkill.create.mockResolvedValue({
      id: "skill-1",
      name: "System Design",
      targetLevel: 4,
    });
    const app = makeApp("/api/hr/succession-skills", hrSuccessionSkillsRouter);
    const res = await request(app).post("/api/hr/succession-skills/skills").send({
      name: "System Design",
      category: "technical",
      targetLevel: 4,
    });
    expect(res.status).toBe(201);
    expect(mockAuditLogMutation).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: "tenant-a",
        action: "SUCCESSION_SKILL_CREATED",
        entityId: "skill-1",
      })
    );
  });

  // ── P7-EXT10-001: WhatsApp bot audit without secret leakage ───────────
  it("P7-EXT10-001: WhatsApp bot config mutation audits without logging secrets", async () => {
    mockPrisma.whatsAppBotConfig.findUnique.mockResolvedValue(null);
    mockPrisma.whatsAppBotConfig.upsert.mockResolvedValue({
      id: "wa-cfg-1",
      isActive: true,
      provider: "sandbox_whatsapp_v1",
    });

    const app = makeApp("/api/hr/whatsapp-bot", hrWhatsappBotRouter);
    const res = await request(app).put("/api/hr/whatsapp-bot/config").send({
      isActive: true,
      provider: "sandbox_whatsapp_v1",
      verifyToken: "top-secret-verify-token",
      apiToken: "top-secret-meta-token",
    });
    expect(res.status).toBe(200);
    expect(mockAuditLogMutation).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: "tenant-a",
        action: "WHATSAPP_BOT_CONFIG_UPDATED",
        entityId: "wa-cfg-1",
      })
    );
    const serialized = JSON.stringify(mockAuditLogMutation.mock.calls[0][0]);
    expect(serialized).not.toContain("top-secret-verify-token");
    expect(serialized).not.toContain("top-secret-meta-token");
  });
});
