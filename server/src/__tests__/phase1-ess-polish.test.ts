import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";

const { state, mockDb } = vi.hoisted(() => {
  const s: {
    user: any;
    approvalRequests: any[];
    leaveRequests: any[];
    holidays: any[];
    branches: any[];
    warnings: any[];
    complaints: any[];
    compOffConfigs: any[];
    encashmentConfigs: any[];
    awards: any[];
    lastHolidayWhere: any;
  } = {
    user: {
      userId: "u-emp-001",
      id: "u-emp-001",
      tenantId: "t-1",
      email: "sarah.connor@acme.com",
      roles: ["employee"],
      permissions: ["hrm.attendance.view"],
    },
    approvalRequests: [],
    leaveRequests: [],
    holidays: [],
    branches: [],
    warnings: [],
    complaints: [],
    compOffConfigs: [],
    encashmentConfigs: [],
    awards: [],
    lastHolidayWhere: null,
  };

  const matchHolidayFilter = (h: any, clause: any): boolean => {
    if (!clause || typeof clause !== "object") return true;
    if (Array.isArray(clause.AND)) {
      return clause.AND.every((c: any) => matchHolidayFilter(h, c));
    }
    if (Array.isArray(clause.OR)) {
      return clause.OR.some((c: any) => matchHolidayFilter(h, c));
    }
    for (const [key, cond] of Object.entries(clause)) {
      if (key === "AND" || key === "OR") continue;
      const val = h[key];
      if (cond && typeof cond === "object" && !Array.isArray(cond)) {
        if ("contains" in cond) {
          const needle = String((cond as any).contains || "").toLowerCase();
          if (!String(val || "").toLowerCase().includes(needle)) return false;
        } else if ("equals" in cond) {
          if (String(val || "").toLowerCase() !== String((cond as any).equals || "").toLowerCase()) {
            return false;
          }
        } else if ("has" in cond) {
          if (!Array.isArray(val) || !val.includes((cond as any).has)) return false;
        } else if ("isEmpty" in cond) {
          const isEmpty = !Array.isArray(val) || val.length === 0;
          if (isEmpty !== Boolean((cond as any).isEmpty)) return false;
        }
      } else {
        if (val !== cond) return false;
      }
    }
    return true;
  };

  const dbOps: any = {
    employee: {
      findFirst: vi.fn(async ({ where }: any) => {
        if (where?.userId === "u-emp-001" || where?.id === "emp-001") {
          return {
            id: "emp-001",
            tenantId: "t-1",
            userId: "u-emp-001",
            firstName: "Sarah",
            lastName: "Connor",
            email: "sarah.connor@acme.com",
            employeeCode: "TSV007",
            position: "Frontend Developer",
            departmentId: "dept-1",
            branchId: "br-chn",
            status: "active",
            department: { id: "dept-1", name: "Engineering" },
          };
        }
        return null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        if (where?.id?.in) {
          return where.id.in.map((id: string) => ({
            id,
            firstName: "Devon",
            lastName: "Lane",
            employeeCode: "TSV002",
          }));
        }
        return [];
      }),
    },
    approvalRequest: {
      findMany: vi.fn(async ({ where }: any) => {
        if (where?.requesterId === s.user?.userId) {
          return s.approvalRequests;
        }
        return [];
      }),
    },
    leaveRequest: {
      findMany: vi.fn(async ({ where }: any) => {
        return s.leaveRequests.filter(
          (l) => l.tenantId === where?.tenantId && l.employeeId === where?.employeeId
        );
      }),
    },
    holiday: {
      findMany: vi.fn(async ({ where, skip = 0, take = 50, orderBy }: any) => {
        s.lastHolidayWhere = where;
        let list = s.holidays.filter((h) => matchHolidayFilter(h, where));
        if (orderBy && typeof orderBy === "object") {
          const [field, dir] = Object.entries(orderBy)[0] || [];
          if (field) {
            list = [...list].sort((a, b) => {
              const av = a[field] instanceof Date ? a[field].getTime() : String(a[field] || "");
              const bv = b[field] instanceof Date ? b[field].getTime() : String(b[field] || "");
              if (av < bv) return dir === "desc" ? 1 : -1;
              if (av > bv) return dir === "desc" ? -1 : 1;
              return 0;
            });
          }
        }
        return list.slice(skip, skip + take);
      }),
      count: vi.fn(async ({ where }: any) => {
        return s.holidays.filter((h) => matchHolidayFilter(h, where)).length;
      }),
    },
    branch: {
      findMany: vi.fn(async ({ where }: any) => {
        return s.branches.filter((b) => b.tenantId === where?.tenantId);
      }),
    },
    disciplinaryWarning: {
      findMany: vi.fn(async ({ where }: any) => {
        return s.warnings.filter(
          (w) => w.tenantId === where?.tenantId && w.employeeId === where?.employeeId
        );
      }),
    },
    employeeComplaint: {
      findMany: vi.fn(async ({ where }: any) => {
        return s.complaints.filter(
          (c) => c.tenantId === where?.tenantId && c.complainantId === where?.complainantId
        );
      }),
    },
    compOffConfig: {
      findMany: vi.fn(async () => s.compOffConfigs),
    },
    leaveEncashmentConfig: {
      findMany: vi.fn(async () => s.encashmentConfigs),
    },
    employeeAwardCertificate: {
      findFirst: vi.fn(async () => null),
    },
    award: {
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          s.awards.find(
            (a) =>
              a.id === where?.id &&
              a.tenantId === where?.tenantId &&
              a.employeeId === where?.employeeId
          ) || null
        );
      }),
    },
    tenant: {
      findUnique: vi.fn(async () => ({ id: "t-1", name: "TSV Global Solutions Pvt Ltd" })),
    },
  };

  return { state: s, mockDb: dbOps };
});

vi.mock("../prisma", () => ({
  prisma: mockDb,
  rawPrisma: mockDb,
}));

vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => mockDb,
}));

vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = { ...state.user };
    req.tenantId = state.user.tenantId;
    next();
  },
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = { ...state.user };
    req.tenantId = state.user.tenantId;
    next();
  },
}));

vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId || "t-1";
    next();
  },
}));

vi.mock("../middleware/employee-context.middleware", () => ({
  requireEmployee: (req: any, _res: any, next: any) => {
    req.employee = {
      id: "emp-001",
      tenantId: "t-1",
      userId: "u-emp-001",
      firstName: "Sarah",
      lastName: "Connor",
      email: "sarah.connor@acme.com",
      employeeCode: "TSV007",
      departmentId: "dept-1",
      branchId: "br-chn",
    };
    next();
  },
}));

vi.mock("../lib/data-scope", () => ({
  resolveUserSecurityContext: vi.fn(async () => ({
    userId: state.user?.userId || "u-emp-001",
    tenantId: "t-1",
    roles: state.user?.roles || ["employee"],
    permissions: state.user?.permissions || [],
  })),
  buildDataScopePrismaFilter: vi.fn(() => ({})),
}));

vi.mock("../lib/allowed-actions", () => ({
  attachAllowedActions: (_entity: string, items: any[]) =>
    (items || []).map((i) => ({ ...i, allowedActions: ["view"] })),
}));

import { employeeSelfServiceRouter } from "../routes/employee-self-service.routes";
import { organizationRouter } from "../routes/organization.routes";
import { meLifecycleRouter } from "../routes/me-lifecycle.routes";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/v1/me", employeeSelfServiceRouter);
  app.use("/api/hr/organization", organizationRouter);
  app.use("/api/me/lifecycle", meLifecycleRouter);
  return app;
}

function requestRaw(
  app: express.Express,
  method: string,
  path: string
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        server.close();
        return reject(new Error("Invalid server address"));
      }
      const req = http.request(
        { hostname: "127.0.0.1", port: addr.port, path, method },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (c) => chunks.push(c));
          res.on("end", () => {
            server.close(() => {
              resolve({
                status: res.statusCode || 0,
                headers: res.headers,
                body: Buffer.concat(chunks),
              });
            });
          });
        }
      );
      req.on("error", (err) => {
        server.close(() => reject(err));
      });
      req.end();
    });
  });
}

async function requestJson(app: express.Express, method: string, path: string) {
  const res = await requestRaw(app, method, path);
  return {
    status: res.status,
    body: JSON.parse(res.body.toString("utf8")),
  };
}

describe("Phase 1 ESS Polish — Approvals, Holidays, Lifecycle & Award Certificates", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.user = {
      userId: "u-emp-001",
      id: "u-emp-001",
      tenantId: "t-1",
      email: "sarah.connor@acme.com",
      roles: ["employee"],
      permissions: ["hrm.attendance.view"],
    };
    state.approvalRequests = [
      {
        id: "appr-1",
        tenantId: "t-1",
        requesterId: "u-emp-001",
        entityType: "AWARD_NOMINATION",
        entityId: "nom-1",
        status: "PENDING",
        createdAt: new Date("2026-12-20T09:00:00Z"),
        workflow: { name: "Award Nomination" },
        actions: [],
      },
    ];
    state.leaveRequests = [
      {
        id: "lr-2027-01",
        tenantId: "t-1",
        employeeId: "emp-001",
        status: "approved",
        days: 2,
        startDate: new Date("2027-01-04T00:00:00Z"),
        endDate: new Date("2027-01-05T00:00:00Z"),
        reason: "New Year family travel",
        createdAt: new Date("2026-12-22T10:00:00Z"),
        leaveType: { id: "lt-al", name: "Annual Leave", color: "#10B981" },
      },
    ];
    state.branches = [
      { id: "br-chn", tenantId: "t-1", name: "Chennai HQ" },
      { id: "br-blr", tenantId: "t-1", name: "Bengaluru Tech Park" },
    ];
    state.holidays = [
      {
        id: "hol-1",
        tenantId: "t-1",
        name: "Christmas",
        date: new Date("2026-12-25T00:00:00Z"),
        type: "National Holiday",
        year: 2026,
        description: "Year-end national holiday",
        branchIds: ["br-chn"],
        status: "active",
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
      {
        id: "hol-2",
        tenantId: "t-1",
        name: "Pongal",
        date: new Date("2026-01-14T00:00:00Z"),
        type: "Religious",
        year: 2026,
        description: "Tamil harvest festival",
        branchIds: ["br-chn"],
        status: "active",
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
      {
        id: "hol-3",
        tenantId: "t-1",
        name: "Karnataka Rajyotsava",
        date: new Date("2026-11-01T00:00:00Z"),
        type: "Regional",
        year: 2026,
        description: "Bengaluru regional holiday",
        branchIds: ["br-blr"],
        status: "active",
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
      {
        id: "hol-4",
        tenantId: "t-1",
        name: "New Year Day",
        date: new Date("2027-01-01T00:00:00Z"),
        type: "Public Holiday",
        year: 2027,
        description: "Company-wide holiday",
        branchIds: [],
        status: "active",
        createdAt: new Date("2026-12-01T00:00:00Z"),
      },
    ];
    state.warnings = [
      {
        id: "warn-1",
        tenantId: "t-1",
        employeeId: "emp-001",
        subject: "Late attendance compliance",
        severity: "written",
        warningDate: new Date("2026-12-15T00:00:00Z"),
        description: "Please adhere to core shift hours.",
        status: "issued",
        acknowledgedAt: null,
        employeeResponse: null,
        warningType: { id: "wt-1", name: "Attendance Notice" },
        employee: {
          id: "emp-001",
          firstName: "Sarah",
          lastName: "Connor",
          employeeCode: "TSV007",
          position: "Frontend Developer",
          department: { id: "dept-1", name: "Engineering" },
        },
      },
    ];
    state.complaints = [
      {
        id: "cmp-named",
        tenantId: "t-1",
        complainantId: "emp-001",
        ticketCode: "CMP-1001",
        isAnonymous: false,
        accusedEmployeeId: "emp-002",
        category: "Workplace Conduct",
        severity: "medium",
        incidentDate: new Date("2026-12-18T00:00:00Z"),
        subject: "Equipment allocation delay",
        description: "Monitor request pending for 3 weeks",
        status: "submitted",
        actionTaken: null,
        resolutionNotes: null,
        resolvedAt: null,
        createdAt: new Date("2026-12-18T12:00:00Z"),
      },
      {
        id: "cmp-anon",
        tenantId: "t-1",
        complainantId: "emp-001",
        ticketCode: "CMP-1002",
        isAnonymous: true,
        accusedEmployeeId: null,
        category: "Policy Violation",
        severity: "high",
        incidentDate: new Date("2026-12-19T00:00:00Z"),
        subject: "Confidential report",
        description: "Reported anonymously",
        status: "submitted",
        actionTaken: null,
        resolutionNotes: null,
        resolvedAt: null,
        createdAt: new Date("2026-12-19T12:00:00Z"),
      },
    ];
    state.compOffConfigs = [];
    state.encashmentConfigs = [];
    state.awards = [
      {
        id: "awd-1",
        tenantId: "t-1",
        employeeId: "emp-001",
        certificateNo: "AWD-2026-NKW83",
        awardDate: new Date("2026-12-20T00:00:00Z"),
        presentedBy: "VP Engineering",
        description: "Exceptional delivery on Q4 production reliability.",
        giftItem: "Star Performer",
        awardType: { id: "at-1", name: "Star Performer Award" },
        employee: {
          id: "emp-001",
          firstName: "Sarah",
          lastName: "Connor",
          employeeCode: "TSV007",
          position: "Frontend Developer",
          department: { name: "Engineering" },
        },
      },
    ];
  });

  it("M-P1-13: GET /api/v1/me/approvals includes employee LeaveRequest rows inside submitted", async () => {
    const app = buildApp();
    const res = await requestJson(app, "GET", "/api/v1/me/approvals");

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.submitted)).toBe(true);
    expect(res.body.submitted.length).toBe(2);

    const leaveItem = res.body.submitted.find((item: any) => item.type === "leave");
    expect(leaveItem).toBeDefined();
    expect(leaveItem.entityId).toBe("lr-2027-01");
    expect(leaveItem.title).toContain("Annual Leave");
    expect(leaveItem.days).toBe(2);
    expect(leaveItem.status).toBe("APPROVED");
    expect(leaveItem.createdAt).toBeTruthy();

    // Sorted newest first (leave created Dec 22 before nomination created Dec 20)
    expect(res.body.submitted[0].type).toBe("leave");
    expect(res.body.submitted[1].entityType).toBe("AWARD_NOMINATION");
  });

  it("M-P1-14: GET /api/hr/organization/holidays filters by search, branchId, type, year & pagination and resolves branch.name", async () => {
    const app = buildApp();

    // 1. Combined search + branchId + year filter (must not clobber OR clauses)
    const filtered = await requestJson(
      app,
      "GET",
      "/api/hr/organization/holidays?year=2026&branchId=br-chn&search=Christmas"
    );
    expect(filtered.status).toBe(200);
    expect(filtered.body.total).toBe(1);
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0].name).toBe("Christmas");
    expect(filtered.body.data[0].branch).toEqual({ id: "br-chn", name: "Chennai HQ" });
    expect(filtered.body.data[0].branchName).toBe("Chennai HQ");
    expect(filtered.body.data[0].branchNames).toEqual(["Chennai HQ"]);

    // 2. Non-matching search returns 0 results (not a no-op!)
    const noMatch = await requestJson(
      app,
      "GET",
      "/api/hr/organization/holidays?year=2026&search=ZZZZ_NO_MATCH_999"
    );
    expect(noMatch.status).toBe(200);
    expect(noMatch.body.total).toBe(0);
    expect(noMatch.body.data).toHaveLength(0);

    // 3. Type filter + pagination
    const typeRes = await requestJson(
      app,
      "GET",
      "/api/hr/organization/holidays?year=2026&type=Religious&page=1&limit=1"
    );
    expect(typeRes.status).toBe(200);
    expect(typeRes.body.total).toBe(1);
    expect(typeRes.body.data[0].name).toBe("Pongal");
    expect(typeRes.body.page).toBe(1);
    expect(typeRes.body.limit).toBe(1);

    // 4. All-branches holiday (empty branchIds) resolves cleanly to "All Branches"
    const year2027 = await requestJson(app, "GET", "/api/hr/organization/holidays?year=2027");
    expect(year2027.status).toBe(200);
    expect(year2027.body.data).toHaveLength(1);
    expect(year2027.body.data[0].branchName).toBe("All Branches");
  });

  it("M-P1-14: GET /api/v1/me/organization/holidays applies server-side search/type/year and resolves branch names", async () => {
    const app = buildApp();

    const miss = await requestJson(
      app,
      "GET",
      "/api/v1/me/organization/holidays?year=2026&search=NON_EXISTENT_HOLIDAY"
    );
    expect(miss.status).toBe(200);
    expect(miss.body.data).toHaveLength(0);
    expect(miss.body.total).toBe(0);

    const hit = await requestJson(
      app,
      "GET",
      "/api/v1/me/organization/holidays?year=2026&type=National"
    );
    expect(hit.status).toBe(200);
    expect(hit.body.data).toHaveLength(1);
    expect(hit.body.data[0].name).toBe("Christmas");
    expect(hit.body.data[0].branchName).toBe("Chennai HQ");
    expect(hit.body.data[0].branch).toEqual({ id: "br-chn", name: "Chennai HQ" });
  });

  it("M-P1-14: GET /api/v1/me/leave/encashment-compoff/policy-status reports disabled Comp-Off clearly", async () => {
    const app = buildApp();
    const res = await requestJson(app, "GET", "/api/v1/me/leave/encashment-compoff/policy-status");
    expect(res.status).toBe(200);
    expect(res.body.compOffEnabled).toBe(false);
    expect(res.body.compOffEssAllowed).toBe(false);
    expect(res.body.compOffReason).toContain("disabled");
  });

  it("M-P1-15: GET /api/me/lifecycle/warnings includes employee details (no 'Unknown')", async () => {
    const app = buildApp();
    const res = await requestJson(app, "GET", "/api/me/lifecycle/warnings");

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].employee).toBeDefined();
    expect(res.body[0].employee.firstName).toBe("Sarah");
    expect(res.body[0].employee.lastName).toBe("Connor");
    expect(res.body[0].employee.employeeCode).toBe("TSV007");
    expect(res.body[0].employeeName).toBe("Sarah Connor");
  });

  it("M-P1-15: GET /api/me/lifecycle/complaints accurately distinguishes named vs anonymous complaints", async () => {
    const app = buildApp();
    const res = await requestJson(app, "GET", "/api/me/lifecycle/complaints");

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);

    const named = res.body.find((c: any) => c.id === "cmp-named");
    expect(named.isAnonymous).toBe(false);
    expect(named.complainantName).toBe("Sarah Connor");
    expect(named.againstEmployeeName).toBe("Devon Lane");

    const anon = res.body.find((c: any) => c.id === "cmp-anon");
    expect(anon.isAnonymous).toBe(true);
    expect(anon.complainantName).toBe("Anonymous");
  });

  it("M-P1-16: GET /api/v1/me/awards/:id/certificate/download streams a valid PDF dynamically instead of 404", async () => {
    const app = buildApp();
    const res = await requestRaw(app, "GET", "/api/v1/me/awards/awd-1/certificate/download");

    expect(res.status).toBe(200);
    expect(String(res.headers["content-type"] || "")).toContain("application/pdf");
    expect(res.body.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });
});
