import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import fs from "node:fs";
import path from "node:path";

const mockFindManyTemplates = vi.fn();
const mockFindUniqueTemplate = vi.fn();
const mockUpsertTemplate = vi.fn();
const mockUpdateTemplate = vi.fn();
const mockDeleteTemplate = vi.fn();
const mockWriteSuperAuditLog = vi.fn();

vi.mock("../prisma", () => ({
  prisma: {},
  rawPrisma: {
    roleTemplate: {
      findMany: (...args: any[]) => mockFindManyTemplates(...args),
      findUnique: (...args: any[]) => mockFindUniqueTemplate(...args),
      upsert: (...args: any[]) => mockUpsertTemplate(...args),
      update: (...args: any[]) => mockUpdateTemplate(...args),
      delete: (...args: any[]) => mockDeleteTemplate(...args),
    },
    statutoryRule: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      findUnique: vi.fn().mockResolvedValue(null),
    },
  },
}));

vi.mock("../lib/super-audit", () => ({
  writeSuperAuditLog: (...args: any[]) => mockWriteSuperAuditLog(...args),
  superAuditMiddleware: () => (_req: any, _res: any, next: any) => next(),
}));

let mockReqUser: any = {
  userId: "sa-root-1",
  email: "super@masterhrms.com",
  tenantId: null,
  roles: ["super_admin"],
  permissions: ["*"],
};

vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = mockReqUser;
    next();
  },
  requireSuperAdmin: (req: any, res: any, next: any) => {
    if (!req.user?.roles?.includes("super_admin")) return res.status(403).json({ error: "Forbidden" });
    next();
  },
  requireRole:
    (...roles: string[]) =>
    (req: any, res: any, next: any) => {
      if (!req.user?.roles?.some((r: string) => roles.includes(r))) {
        return res.status(403).json({ error: "Forbidden" });
      }
      next();
    },
}));

vi.mock("../middleware/tenant-context.middleware", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    resolveTenantContext: (req: any, res: any, next: any) => {
      if (!req.user?.tenantId) return res.status(403).json({ error: "Forbidden: Missing tenant context." });
      next();
    },
  };
});

import { wave4ApprovedRouter } from "../routes/wave4-approved-apis.routes";
import { complianceControlRouter } from "../routes/compliance-control.routes";

describe("Phase 2 SA-06: Platform RBAC Role Templates, Compliance Controls & Banned IP RBAC", () => {
  const app = express();
  app.use(express.json());
  app.use("/api/hr/wave4", wave4ApprovedRouter);
  app.use("/api/super/compliance", complianceControlRouter);

  beforeEach(() => {
    vi.clearAllMocks();
    mockReqUser = {
      userId: "sa-root-1",
      email: "super@masterhrms.com",
      tenantId: null,
      roles: ["super_admin"],
      permissions: ["*"],
    };
  });

  it("P2-SA06-001: allows Platform Super Admin (tenantId=null) to read/create role templates without 403", async () => {
    mockFindManyTemplates.mockResolvedValueOnce([
      { code: "super_admin", name: "Super Admin", isSystem: true, permissionsJson: ["platform.roles.manage"] },
    ]);

    const res = await request(app).get("/api/hr/wave4/role-templates");
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].code).toBe("super_admin");
    expect(mockFindManyTemplates).toHaveBeenCalledWith(expect.objectContaining({ take: 200 }));
  });

  it("P2-SA06-001: still blocks Platform Super Admin (tenantId=null) on tenant-scoped routes like /job-grades", async () => {
    const res = await request(app).get("/api/hr/wave4/job-grades");
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/Missing tenant context/i);
  });

  it("P2-SA06-002: validates Zod permissions, blocks overwriting system templates on POST, and writes super audit logs", async () => {
    const badRes = await request(app)
      .post("/api/hr/wave4/role-templates")
      .send({ code: "bad_role", name: "Bad", permissions: ["invalid space permission!"] });
    expect(badRes.status).toBe(400);

    mockFindUniqueTemplate.mockResolvedValueOnce({ code: "super_admin", isSystem: true });
    const sysRes = await request(app)
      .post("/api/hr/wave4/role-templates")
      .send({ code: "super_admin", name: "Overwrite Attempt", permissions: ["hrm.dashboard.view"] });
    expect(sysRes.status).toBe(409);

    mockFindUniqueTemplate.mockResolvedValueOnce(null);
    mockUpsertTemplate.mockResolvedValueOnce({
      code: "auditor_ro",
      name: "Read-Only Auditor",
      permissionsJson: ["hrm.reports.view"],
      isSystem: false,
    });
    const okRes = await request(app)
      .post("/api/hr/wave4/role-templates")
      .send({ code: "auditor_ro", name: "Read-Only Auditor", permissions: ["hrm.reports.view"] });
    expect(okRes.status).toBe(201);
    expect(mockWriteSuperAuditLog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: "role_template.create", entityId: "auditor_ro" })
    );
  });

  it("P2-SA06-004: rejects >100 simulation scenarios and unsafe sourceUrl on compliance draft", async () => {
    const tooMany = Array.from({ length: 101 }, (_, i) => ({ label: `S${i}`, monthlyGross: 25000 }));
    const simRes = await request(app).post("/api/super/compliance/simulate").send({
      candidateRule: { ruleType: "EPF", configJson: { statutoryCeiling: 21000 } },
      scenarios: tooMany,
    });
    expect(simRes.status).toBe(400);

    const draftRes = await request(app).post("/api/super/compliance/rules/draft").send({
      ruleIdentifier: "EPF_TEST_2026",
      ruleType: "EPF",
      configJson: { statutoryCeiling: 21000 },
      effectiveFrom: "2026-04-01",
      sourceUrl: "javascript:alert(1)",
    });
    expect(draftRes.status).toBe(400);
    expect(draftRes.body.error).toMatch(/http/i);
  });

  it("P2-SA06-005: bannedIpRouter includes super_admin role and writes super audit logs on mutations", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../routes/hrm-extensions.routes.ts"), "utf8");
    expect(src).toContain('bannedIpRouter.post("/", requireRole("super_admin"');
    expect(src).toContain('bannedIpRouter.put("/:id", requireRole("super_admin"');
    expect(src).toContain('bannedIpRouter.delete("/:id", requireRole("super_admin"');
    expect(src).toContain('action: "banned_ip.upsert"');
    expect(src).toContain('action: "banned_ip.delete"');
  });
});
