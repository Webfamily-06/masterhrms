import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import fs from "node:fs";
import path from "node:path";

const mockState = vi.hoisted(() => ({
  user: {
    userId: "user-p6-1",
    id: "user-p6-1",
    tenantId: "tenant-p6-a",
    email: "emp@p6-alpha.test",
    role: "EMPLOYEE",
    roles: ["EMPLOYEE"],
    permissions: [],
  } as any,
  employee: {
    id: "emp-p6-1",
    tenantId: "tenant-p6-a",
    userId: "user-p6-1",
    email: "emp@p6-alpha.test",
    firstName: "Priya",
    lastName: "Krishnan",
    departmentId: "dept-1",
    branchId: "branch-1",
  } as any,
  payslip: null as any,
  currentEmp: null as any,
  pendingReg: null as any,
  existingExit: null as any,
  okrReview: null as any,
  expenseClaim: null as any,
  createdRegs: [] as any[],
  createdExits: [] as any[],
  auditLogs: [] as any[],
}));

const mockDb = vi.hoisted(() => ({
  employee: {
    findFirst: vi.fn(async ({ where }: any) => {
      if (!mockState.currentEmp) return null;
      if (where?.id && mockState.currentEmp.id !== where.id) return null;
      if (where?.tenantId && mockState.currentEmp.tenantId !== where.tenantId) return null;
      return mockState.currentEmp;
    }),
    findUnique: vi.fn(async () => mockState.currentEmp),
    update: vi.fn(async ({ data }: any) => ({
      ...mockState.currentEmp,
      ...data,
      updatedAt: new Date(),
    })),
  },
  payslip: {
    findFirst: vi.fn(async ({ where }: any) => {
      if (!mockState.payslip) return null;
      if (where?.id && mockState.payslip.id !== where.id) return null;
      if (where?.tenantId && mockState.payslip.tenantId !== where.tenantId) return null;
      return mockState.payslip;
    }),
    findUnique: vi.fn(async () => mockState.payslip),
  },
  attendanceRegularization: {
    findFirst: vi.fn(async () => mockState.pendingReg),
    create: vi.fn(async ({ data }: any) => {
      const rec = { id: "reg-new-1", ...data };
      mockState.createdRegs.push(rec);
      return rec;
    }),
  },
  employeeExit: {
    findFirst: vi.fn(async () => mockState.existingExit),
    create: vi.fn(async ({ data }: any) => {
      const rec = { id: "exit-new-1", ...data };
      mockState.createdExits.push(rec);
      return rec;
    }),
  },
  okrReview: {
    findFirst: vi.fn(async ({ where }: any) => {
      if (!mockState.okrReview) return null;
      if (where?.id && mockState.okrReview.id !== where.id) return null;
      if (where?.employeeId && mockState.okrReview.employeeId !== where.employeeId) return null;
      if (where?.cycle?.tenantId && mockState.okrReview.tenantId !== where.cycle.tenantId) return null;
      return mockState.okrReview;
    }),
    update: vi.fn(async ({ data }: any) => ({ ...mockState.okrReview, ...data })),
  },
  expenseClaim: {
    findUnique: vi.fn(async () => mockState.expenseClaim),
    delete: vi.fn(async () => mockState.expenseClaim),
  },
}));

vi.mock("../prisma", () => ({
  prisma: mockDb,
  rawPrisma: mockDb,
}));
vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => mockDb,
}));
vi.mock("../services/tenant-connection-manager.service", () => ({
  TenantConnectionManager: {
    getClient: vi.fn(),
    getClientForTenant: vi.fn(),
  },
}));
vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = mockState.user;
    next();
  },
  requireRole: () => (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId;
    next();
  },
}));
vi.mock("../middleware/entitlements", () => ({
  requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../middleware/employee-context.middleware", () => ({
  requireEmployee: (req: any, _res: any, next: any) => {
    req.employee = mockState.employee;
    next();
  },
}));
vi.mock("../services/audit.service", () => ({
  AuditService: {
    logMutation: vi.fn(async (payload: any) => {
      mockState.auditLogs.push(payload);
    }),
  },
}));
vi.mock("../services/attendance.service", () => ({
  AttendanceService: {
    assertMonthUnlocked: vi.fn(async () => undefined),
  },
}));
vi.mock("../lib/pii-encryption", () => ({
  readEmployeePii: (emp: any) => ({
    pan: emp?.panEnc ? "ABCDE1234F" : emp?.pan || null,
    uan: emp?.uanEnc ? "100987654321" : emp?.uan || null,
    bankAccount: emp?.bankAccountEnc ? "987654321098" : emp?.bankAccount || null,
    bankIfsc: emp?.bankIfscEnc ? "HDFC0001234" : emp?.bankIfsc || null,
  }),
}));

async function httpJson(
  app: express.Express,
  method: string,
  urlPath: string,
  body?: unknown
): Promise<{ status: number; json: any }> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, "127.0.0.1", async () => {
      try {
        const addr = server.address() as { port: number };
        const res = await fetch(`http://127.0.0.1:${addr.port}${urlPath}`, {
          method,
          headers: body !== undefined ? { "Content-Type": "application/json" } : {},
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        const json = await res.json().catch(() => ({}));
        resolve({ status: res.status, json });
      } catch (err) {
        reject(err);
      } finally {
        server.close();
      }
    });
  });
}

const read = (rel: string) =>
  fs.readFileSync(path.resolve(__dirname, "..", rel), "utf8");

describe("Phase 6 — Employee Self-Service (ESS) Backend Security & Routing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("P6-ESS01-001: employee-self-service.routes.ts has 0 duplicate routes and /team/manager-changes precedes /team/:employeeId", () => {
    const src = read("routes/employee-self-service.routes.ts");
    const routeRegex =
      /^\s*employeeSelfServiceRouter\.(get|post|put|patch|delete)\s*\(\s*['"`]([^'"`]+)['"`]/gm;
    const seen = new Map<string, number>();
    let match: RegExpExecArray | null;
    while ((match = routeRegex.exec(src)) !== null) {
      const key = `${match[1].toUpperCase()} ${match[2]}`;
      expect(seen.has(key), `Duplicate route detected: ${key}`).toBe(false);
      seen.set(key, match.index);
    }

    expect(seen.size).toBeGreaterThanOrEqual(75);
    expect(seen.has("GET /team/manager-changes")).toBe(true);
    expect(seen.has("GET /team/:employeeId")).toBe(true);
    expect(seen.get("GET /team/manager-changes")!).toBeLessThan(
      seen.get("GET /team/:employeeId")!
    );
  });

  it("P6-ESS02-001: PUT /profile validates avatarUrl protocol, length bounds, tenantId, and writes audit log", () => {
    const src = read("routes/employee-self-service.routes.ts");
    expect(src).toContain('code: "INVALID_AVATAR_URL"');
    expect(src).toContain('trimmedAvatar.startsWith("https://")');
    expect(src).toContain('trimmedAvatar.startsWith("http://")');
    expect(src).toContain('!trimmedAvatar.startsWith("//")');
    expect(src).toContain('code: "INVALID_PROFILE_FIELD"');
    expect(src).toContain('action: "ess.profile.updated"');
    expect(src).toMatch(/db\.employee\.findFirst\(\{\s*where:\s*\{\s*id:\s*employeeId,\s*tenantId\s*\}/);
  });

  it("P6-ESS02-002: GET /profile, GET /tickets, and loadDigitalIdEmployeeData enforce tenantId scoping", () => {
    const src = read("routes/employee-self-service.routes.ts");
    expect(src).toContain("where: { tenantId, employeeId },");
    const digitalIdStart = src.indexOf("async function loadDigitalIdEmployeeData");
    const digitalIdSlice = src.slice(digitalIdStart, digitalIdStart + 800);
    expect(digitalIdSlice).toContain("db.employee.findFirst");
    expect(digitalIdSlice).toContain("where: { id: employeeId, tenantId }");
  });

  it("P6-ESS03-001: /regularizations validates date/range/reason, rejects duplicates (409), scopes tenant, and audits withdraw", () => {
    const src = read("routes/employee-self-service.routes.ts");
    expect(src).toContain('code: "INVALID_REASON"');
    expect(src).toContain('code: "INVALID_DATE"');
    expect(src).toContain('code: "INVALID_TIMESTAMP"');
    expect(src).toContain('code: "INVALID_TIME_RANGE"');
    expect(src).toContain('code: "DUPLICATE_REGULARIZATION"');
    expect(src).toContain('action: "ess.regularization.withdrawn"');
    expect(src).toContain("db.attendanceRegularization.findFirst({ where: { id, tenantId } })");
  });

  it("P6-ESS06-001: GET /payslips/:id enforces tenantId, selects *_enc fields, decrypts via readEmployeePii, and masks output", () => {
    const src = read("routes/employee-self-service.routes.ts");
    const idx = src.indexOf('employeeSelfServiceRouter.get("/payslips/:id"');
    expect(idx).toBeGreaterThan(-1);
    const handler = src.slice(idx, idx + 2600);
    expect(handler).toContain("db.payslip.findFirst");
    expect(handler).toContain("where: { id, tenantId }");
    expect(handler).toContain("payslip.tenantId !== tenantId");
    expect(handler).toContain("panEnc: true");
    expect(handler).toContain("uanEnc: true");
    expect(handler).toContain("bankAccountEnc: true");
    expect(handler).toContain("readEmployeePii(");
    expect(handler).toContain("maskTail(pii.pan, 4)");
    expect(handler).toContain("maskTail(pii.uan, 4)");
    expect(handler).toContain("maskTail(pii.bankAccount, 4)");
    expect(handler).not.toContain("return res.json({ success: true, data: payslip });");
  });

  it("P6-ESS06-002: me-payroll statutory forms decrypt PII via readEmployeePii and mask PAN/UAN in JSON and PDF", () => {
    const src = read("routes/me-payroll.routes.ts");
    expect(src).toContain('import { readEmployeePii } from "../lib/pii-encryption"');
    expect(src).toContain("const pii = readEmployeePii(employee as any);");
    expect(src).toContain("const pdfPii = readEmployeePii(employee as any);");
    expect(src).toContain("maskTail(pii.pan)");
    expect(src).toContain("maskTail(pii.uan)");
    expect(src).toContain("maskPdfTail(pdfPii.pan)");
    expect(src).toContain("maskPdfTail(pdfPii.uan)");
  });

  it("P6-ESS06-003: ESS tax-declaration endpoints use Indian Financial Year helpers instead of naive calendar year", () => {
    const src = read("routes/employee-self-service.routes.ts");
    expect(src).toContain("getCurrentFinancialYear");
    expect(src).toContain("normalizeFinancialYear");
    expect(src).not.toContain("const fy = `${currentYear}-${currentYear + 1}`;");
  });

  it("P6-ESS09-001: /resignation validates reason/future LWD, enforces tenantId, and records audit log", () => {
    const src = read("routes/employee-self-service.routes.ts");
    expect(src).toContain('code: "INVALID_RESIGNATION_REASON"');
    expect(src).toContain('code: "INVALID_LWD_DATE"');
    expect(src).toContain('code: "PAST_LWD_DATE"');
    expect(src).toContain('action: "ess.resignation.submitted"');
    const getIdx = src.indexOf('employeeSelfServiceRouter.get("/resignation"');
    const getSlice = src.slice(getIdx, getIdx + 400);
    expect(getSlice).toContain("where: { tenantId, employeeId }");
  });

  it("P6-ESS10-001: me-performance PUT /reviews/:id/acknowledge scopes tenantId, returns 404 (not 500), and is idempotent", () => {
    const src = read("routes/me-performance.routes.ts");
    expect(src).toContain("where: { id: req.params.id, employeeId: employee.id, cycle: { tenantId } }");
    expect(src).toContain('code: "REVIEW_NOT_FOUND"');
    expect(src).toContain('if (review.status === "acknowledged")');
    expect(src).toContain("return res.json(review);");
  });

  it("P6-ESS07-001: expenses DELETE /claims/:id fails closed when tenantId is missing", () => {
    const src = read("routes/expenses.routes.ts");
    const delIdx = src.indexOf('expensesRouter.delete("/claims/:id"');
    const delSlice = src.slice(delIdx, delIdx + 650);
    expect(delSlice).toContain("if (!tenantId)");
    expect(delSlice).toContain('code: "TENANT_CONTEXT_REQUIRED"');
    expect(delSlice).toContain("if (!existing || existing.tenantId !== tenantId)");
  });

  it("P6-ESS08-002: All 7 me-* sub-routers mount router-level requireAuth and resolveTenantContext", () => {
    const routers = [
      ["routes/me-assets.routes.ts", "meAssetsRouter"],
      ["routes/me-collaboration.routes.ts", "meCollaborationRouter"],
      ["routes/me-documents.routes.ts", "meDocumentsRouter"],
      ["routes/me-meetings.routes.ts", "meMeetingsRouter"],
      ["routes/me-performance.routes.ts", "mePerformanceRouter"],
      ["routes/me-recruitment.routes.ts", "meRecruitmentRouter"],
      ["routes/me-training.routes.ts", "meTrainingRouter"],
    ];
    for (const [file, name] of routers) {
      const src = read(file);
      expect(src, `${file} missing resolveTenantContext import`).toContain("resolveTenantContext");
      expect(src, `${file} missing router.use(requireAuth, resolveTenantContext)`).toContain(
        `${name}.use(requireAuth, resolveTenantContext);`
      );
    }

    const collab = read("routes/me-collaboration.routes.ts");
    expect(collab).toContain("if (!tenantId || !userId)");
  });
});

describe("Phase 6 — Live Express Runtime Security & Validation Behavior", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockState.user = {
      userId: "user-p6-1",
      id: "user-p6-1",
      tenantId: "tenant-p6-a",
      email: "emp@p6-alpha.test",
      role: "EMPLOYEE",
      roles: ["EMPLOYEE"],
      permissions: [],
    };
    mockState.employee = {
      id: "emp-p6-1",
      tenantId: "tenant-p6-a",
      userId: "user-p6-1",
      email: "emp@p6-alpha.test",
      firstName: "Priya",
      lastName: "Krishnan",
      departmentId: "dept-1",
      branchId: "branch-1",
    };
    mockState.currentEmp = {
      id: "emp-p6-1",
      tenantId: "tenant-p6-a",
      firstName: "Priya",
      lastName: "Krishnan",
      presentAddress: "12 Anna Salai",
      addressLine1: "12 Anna Salai",
    };
    mockState.payslip = null;
    mockState.pendingReg = null;
    mockState.existingExit = null;
    mockState.okrReview = null;
    mockState.expenseClaim = null;
    mockState.createdRegs = [];
    mockState.createdExits = [];
    mockState.auditLogs = [];
  });

  it("GET /api/v1/me/payslips/:id decrypts *_enc fields, masks tail 4 chars, omits *_enc ciphertext, and rejects cross-tenant with 404", async () => {
    const { employeeSelfServiceRouter } = await import("../routes/employee-self-service.routes");
    const app = express();
    app.use(express.json());
    app.use("/api/v1/me", employeeSelfServiceRouter);

    mockState.payslip = {
      id: "ps-1",
      tenantId: "tenant-p6-a",
      employeeId: "emp-p6-1",
      isPublished: true,
      netSalary: 50000,
      employee: {
        id: "emp-p6-1",
        firstName: "Priya",
        lastName: "Krishnan",
        employeeCode: "EMP-001",
        pan: null,
        panEnc: "enc:v1:k1:pan-cipher",
        uan: null,
        uanEnc: "enc:v1:k1:uan-cipher",
        bankAccount: null,
        bankAccountEnc: "enc:v1:k1:bank-cipher",
        bankIfsc: null,
        bankIfscEnc: "enc:v1:k1:ifsc-cipher",
        department: { name: "Engineering" },
        designation: { name: "Engineer" },
      },
    };

    const okRes = await httpJson(app, "GET", "/api/v1/me/payslips/ps-1");
    expect(okRes.status).toBe(200);
    expect(okRes.json.data.employee.pan).toBe("••••••234F");
    expect(okRes.json.data.employee.uan).toBe("••••••••4321");
    expect(okRes.json.data.employee.bankAccount).toBe("••••••••1098");
    expect(okRes.json.data.employee.bankIfsc).toBe("HDFC0001234");
    expect(okRes.json.data.employee.panEnc).toBeUndefined();
    expect(okRes.json.data.employee.uanEnc).toBeUndefined();
    expect(okRes.json.data.employee.bankAccountEnc).toBeUndefined();
    expect(okRes.json.data.employee.bankIfscEnc).toBeUndefined();

    mockState.payslip.tenantId = "tenant-p6-other";
    const crossTenant = await httpJson(app, "GET", "/api/v1/me/payslips/ps-1");
    expect(crossTenant.status).toBe(404);
  });

  it("PUT /api/v1/me/profile rejects javascript: avatarUrl (400) and oversized phone (400)", async () => {
    const { employeeSelfServiceRouter } = await import("../routes/employee-self-service.routes");
    const app = express();
    app.use(express.json());
    app.use("/api/v1/me", employeeSelfServiceRouter);

    const xssRes = await httpJson(app, "PUT", "/api/v1/me/profile", {
      avatarUrl: "javascript:alert(1)",
    });
    expect(xssRes.status).toBe(400);
    expect(xssRes.json.code).toBe("INVALID_AVATAR_URL");

    const lenRes = await httpJson(app, "PUT", "/api/v1/me/profile", {
      phone: "9".repeat(40),
    });
    expect(lenRes.status).toBe(400);
    expect(lenRes.json.code).toBe("INVALID_PROFILE_FIELD");
  });

  it("POST /api/v1/me/regularizations rejects invalid date (400), inverted range (400), and duplicate PENDING (409)", async () => {
    const { employeeSelfServiceRouter } = await import("../routes/employee-self-service.routes");
    const app = express();
    app.use(express.json());
    app.use("/api/v1/me", employeeSelfServiceRouter);

    const badDate = await httpJson(app, "POST", "/api/v1/me/regularizations", {
      attendanceDate: "not-a-date",
      reason: "Forgot punch out",
    });
    expect(badDate.status).toBe(400);
    expect(badDate.json.code).toBe("INVALID_DATE");

    const badRange = await httpJson(app, "POST", "/api/v1/me/regularizations", {
      attendanceDate: "2026-12-20",
      proposedIn: "2026-12-20T18:00:00Z",
      proposedOut: "2026-12-20T09:00:00Z",
      reason: "Time swap test",
    });
    expect(badRange.status).toBe(400);
    expect(badRange.json.code).toBe("INVALID_TIME_RANGE");

    mockState.pendingReg = { id: "reg-existing" };
    const dupRes = await httpJson(app, "POST", "/api/v1/me/regularizations", {
      attendanceDate: "2026-12-20",
      proposedIn: "2026-12-20T09:00:00Z",
      proposedOut: "2026-12-20T18:00:00Z",
      reason: "Duplicate check",
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.json.code).toBe("DUPLICATE_REGULARIZATION");
  });

  it("POST /api/v1/me/resignation rejects short reason (400) and past LWD (400)", async () => {
    const { employeeSelfServiceRouter } = await import("../routes/employee-self-service.routes");
    const app = express();
    app.use(express.json());
    app.use("/api/v1/me", employeeSelfServiceRouter);

    const shortReason = await httpJson(app, "POST", "/api/v1/me/resignation", {
      reason: "bye",
      preferredLastWorkingDay: "2027-02-28",
    });
    expect(shortReason.status).toBe(400);
    expect(shortReason.json.code).toBe("INVALID_RESIGNATION_REASON");

    const pastLwd = await httpJson(app, "POST", "/api/v1/me/resignation", {
      reason: "Pursuing a new career opportunity.",
      preferredLastWorkingDay: "2020-01-01",
    });
    expect(pastLwd.status).toBe(400);
    expect(pastLwd.json.code).toBe("PAST_LWD_DATE");
  });

  it("PUT /api/v1/me/performance/reviews/:id/acknowledge returns 404 REVIEW_NOT_FOUND when missing in caller tenant", async () => {
    const { mePerformanceRouter } = await import("../routes/me-performance.routes");
    const app = express();
    app.use(express.json());
    app.use("/api/v1/me/performance", mePerformanceRouter);

    mockState.okrReview = {
      id: "rev-other",
      employeeId: "emp-p6-1",
      tenantId: "tenant-other",
      status: "approved",
    };

    const res = await httpJson(app, "PUT", "/api/v1/me/performance/reviews/rev-other/acknowledge");
    expect(res.status).toBe(404);
    expect(res.json.code).toBe("REVIEW_NOT_FOUND");
  });

  it("DELETE /api/expenses/claims/:id fails closed with 403 TENANT_CONTEXT_REQUIRED when tenantId is missing", async () => {
    const { expensesRouter } = await import("../routes/expenses.routes");
    const app = express();
    app.use(express.json());
    app.use("/api/expenses", expensesRouter);

    mockState.user = {
      userId: "user-p6-1",
      id: "user-p6-1",
      tenantId: undefined,
      email: "emp@p6-alpha.test",
      role: "EMPLOYEE",
      roles: ["EMPLOYEE"],
      permissions: [],
    };
    mockState.expenseClaim = {
      id: "clm-1",
      tenantId: "tenant-p6-a",
      employeeId: "emp-p6-1",
      status: "pending",
    };

    const res = await httpJson(app, "DELETE", "/api/expenses/claims/clm-1");
    expect(res.status).toBe(403);
    expect(res.json.code).toBe("TENANT_CONTEXT_REQUIRED");
  });
});
