import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";

const SENSITIVE_PII_FIELDS = [
  "pan",
  "aadhaar",
  "bankAccount",
  "bankIfsc",
  "bankName",
  "salary",
  "uan",
  "esicNumber",
  "emergencyContactPhone",
  "dateOfBirth",
] as const;

const FULL_SENSITIVE_EMPLOYEE_ROW: Record<string, any> = {
  id: "emp-001",
  tenantId: "t-1",
  userId: "u-emp-001",
  managerId: "emp-mgr-001",
  branchId: "br-1",
  departmentId: "dept-1",
  employeeCode: "TSV007",
  firstName: "Sarah",
  lastName: "Connor",
  email: "sarah.connor@acme.com",
  position: "Frontend Developer",
  department: { id: "dept-1", name: "Engineering" },
  designation: { id: "desig-1", name: "Senior Frontend Engineer" },
  branch: { id: "br-1", name: "Chennai HQ" },
  // Sensitive fields that MUST NEVER be returned when safe select is applied:
  pan: "ABCDE1234F",
  aadhaar: "1234-5678-9012",
  bankAccount: "998877665544",
  bankIfsc: "HDFC0001234",
  bankName: "HDFC Bank",
  salary: 125000,
  uan: "100998877665",
  esicNumber: "31000123450001001",
  emergencyContactPhone: "+91-9999988888",
  dateOfBirth: "1992-05-14",
};

function applyPrismaSelect(row: Record<string, any>, select?: Record<string, any>): Record<string, any> {
  if (!select) return { ...row };
  const projected: Record<string, any> = {};
  for (const [key, spec] of Object.entries(select)) {
    if (!spec) continue;
    if (spec === true) {
      projected[key] = row[key];
    } else if (typeof spec === "object" && "select" in spec && row[key] && typeof row[key] === "object") {
      projected[key] = applyPrismaSelect(row[key], spec.select);
    } else if (typeof spec === "object" && "include" in spec && row[key] && typeof row[key] === "object") {
      projected[key] = { ...row[key] };
    }
  }
  return projected;
}

const { state, mockDb } = vi.hoisted(() => {
  const s: {
    user: any;
    leaveRequestRecord: any;
    capturedCalls: Record<string, any[]>;
  } = {
    user: {
      userId: "u-emp-001",
      id: "u-emp-001",
      tenantId: "t-1",
      email: "sarah.connor@acme.com",
      roles: ["employee"],
      permissions: [],
    },
    leaveRequestRecord: null,
    capturedCalls: {
      leaveCreate: [],
      leaveCancelFind: [],
      announcementUpsert: [],
      careerEmployeeFind: [],
      certsFindMany: [],
    },
  };

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    employee: {
      findFirst: vi.fn(async (args: any) => {
        if (args?.where?.userId === "u-emp-other") {
          return { id: "emp-other", userId: "u-emp-other", managerId: "emp-mgr-002" };
        }
        if (args?.where?.userId === "u-emp-001" || args?.where?.id === "emp-001") {
          s.capturedCalls.careerEmployeeFind.push(args);
          return args?.select
            ? applyPrismaSelect(FULL_SENSITIVE_EMPLOYEE_ROW, args.select)
            : { ...FULL_SENSITIVE_EMPLOYEE_ROW };
        }
        return null;
      }),
      findUnique: vi.fn(async (args: any) => {
        if (args?.where?.id === "emp-001") {
          return args?.select
            ? applyPrismaSelect(FULL_SENSITIVE_EMPLOYEE_ROW, args.select)
            : { ...FULL_SENSITIVE_EMPLOYEE_ROW };
        }
        return null;
      }),
    },
    user: {
      findUnique: vi.fn(async () => ({
        id: "u-emp-other",
        roles: [{ role: "employee" }],
      })),
    },
    approvalDelegation: {
      findFirst: vi.fn(async () => null),
    },
    leaveRequest: {
      findUnique: vi.fn(async (args: any) => {
        if (!s.leaveRequestRecord) return null;
        const empInclude = args?.include?.employee;
        const employee =
          empInclude === true
            ? { ...FULL_SENSITIVE_EMPLOYEE_ROW }
            : empInclude?.select
              ? applyPrismaSelect(FULL_SENSITIVE_EMPLOYEE_ROW, empInclude.select)
              : undefined;
        s.capturedCalls.leaveCancelFind.push(args);
        return {
          ...s.leaveRequestRecord,
          leaveType: { id: "lt-cl", name: "Casual Leave", code: "CL" },
          ...(employee ? { employee } : {}),
        };
      }),
      findFirst: vi.fn(async () => null),
      create: vi.fn(async (args: any) => {
        s.capturedCalls.leaveCreate.push(args);
        const empInclude = args?.include?.employee;
        const employee =
          empInclude === true
            ? { ...FULL_SENSITIVE_EMPLOYEE_ROW }
            : empInclude?.select
              ? applyPrismaSelect(FULL_SENSITIVE_EMPLOYEE_ROW, empInclude.select)
              : undefined;
        return {
          id: "lr-new-1",
          ...args.data,
          leaveType: { id: "lt-cl", name: "Casual Leave", code: "CL" },
          employee,
        };
      }),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    holiday: {
      findMany: vi.fn(async () => []),
    },
    attendance: {
      findMany: vi.fn(async () => []),
    },
    announcement: {
      findFirst: vi.fn(async () => ({ id: "ann-1" })),
    },
    announcementAcknowledgement: {
      upsert: vi.fn(async (args: any) => {
        s.capturedCalls.announcementUpsert.push(args);
        const empSpec = args?.include?.employee;
        const employee = empSpec?.select
          ? applyPrismaSelect(FULL_SENSITIVE_EMPLOYEE_ROW, empSpec.select)
          : { ...FULL_SENSITIVE_EMPLOYEE_ROW };
        return {
          id: "ack-1",
          announcementId: args.create.announcementId,
          employeeId: args.create.employeeId,
          comments: args.create.comments,
          acknowledgedAt: args.create.acknowledgedAt,
          employee,
        };
      }),
    },
    employeeReferral: {
      findMany: vi.fn(async () => []),
    },
    courseEnrollment: {
      findMany: vi.fn(async (args: any) => {
        s.capturedCalls.certsFindMany.push(args);
        const empSpec = args?.include?.employee;
        const employee = empSpec?.select
          ? applyPrismaSelect(FULL_SENSITIVE_EMPLOYEE_ROW, empSpec.select)
          : { ...FULL_SENSITIVE_EMPLOYEE_ROW };
        return [
          {
            id: "enr-1",
            tenantId: "t-1",
            employeeId: "emp-001",
            certificateId: "CERT-2026-001",
            score: 96,
            certifiedAt: new Date("2026-09-01T00:00:00Z"),
            course: { id: "c-1", title: "POSH Compliance" },
            employee,
          },
        ];
      }),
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

vi.mock("../context/tenant-context.js", () => ({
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

vi.mock("../services/audit.service", () => ({
  AuditService: {
    logMutation: vi.fn(async () => {}),
  },
}));

vi.mock("../services/outbox.service", () => ({
  OutboxService: {
    createEvent: vi.fn(async () => {}),
  },
}));

vi.mock("../services/notification.service", () => ({
  NotificationService: {
    createNotification: vi.fn(async () => {}),
  },
}));

vi.mock("../services/attendance.service", () => ({
  AttendanceService: {
    assertMonthUnlocked: vi.fn(async () => {}),
  },
}));

vi.mock("../socket", () => ({
  broadcastToTenant: vi.fn(),
}));

vi.mock("../services/ecosystem/calendar-sync.service", () => ({
  CalendarSyncService: {
    deleteLinkedCalendarEvent: vi.fn(async () => {}),
  },
}));

import { LeaveService, LeaveHttpError } from "../services/leave.service";
import { announcementsRouter } from "../routes/announcements.routes";
import { meRecruitmentRouter } from "../routes/me-recruitment.routes";
import { meTrainingRouter } from "../routes/me-training.routes";

function makeRequest(app: express.Express, method: string, path: string, body?: any) {
  return new Promise<{ status: number; body: any }>((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, () => {
      const addr = server.address() as { port: number };
      const payload = body ? JSON.stringify(body) : undefined;
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path,
          method,
          headers: payload
            ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
            : {},
        },
        (res) => {
          let raw = "";
          res.on("data", (chunk) => (raw += chunk));
          res.on("end", () => {
            server.close();
            try {
              resolve({ status: res.statusCode || 500, body: raw ? JSON.parse(raw) : {} });
            } catch {
              resolve({ status: res.statusCode || 500, body: raw });
            }
          });
        }
      );
      req.on("error", (err) => {
        server.close();
        reject(err);
      });
      if (payload) req.write(payload);
      req.end();
    });
  });
}

function assertNoSensitivePii(employeeObj: any) {
  expect(employeeObj).toBeTruthy();
  for (const key of SENSITIVE_PII_FIELDS) {
    expect(employeeObj).not.toHaveProperty(key);
  }
}

describe("Phase 2 ESS IA — M-P2-16 Leave State-Oracle Fix & M-P2-10 Safe Employee Projections", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.user = {
      userId: "u-emp-001",
      id: "u-emp-001",
      tenantId: "t-1",
      email: "sarah.connor@acme.com",
      roles: ["employee"],
      permissions: [],
    };
    state.leaveRequestRecord = null;
    for (const k of Object.keys(state.capturedCalls)) {
      state.capturedCalls[k] = [];
    }
  });

  describe("M-P2-16: LeaveService.decideApplication enforces 403 before 409", () => {
    it("returns 403 (not 409) when an unauthorized colleague attempts to decide an already-approved leave", async () => {
      state.leaveRequestRecord = {
        id: "lr-approved-1",
        tenantId: "t-1",
        employeeId: "emp-001",
        leaveTypeId: "lt-cl",
        status: "approved",
        startDate: new Date("2026-12-28T00:00:00Z"),
        endDate: new Date("2026-12-29T00:00:00Z"),
        days: 2,
      };

      await expect(
        LeaveService.decideApplication("t-1", "lr-approved-1", "approve", "u-emp-other", "ok", ["employee"])
      ).rejects.toMatchObject({
        status: 403,
        code: "UNAUTHORIZED_APPROVER",
      });
    });

    it("returns 403 (not 409) when an employee attempts to self-decide their own already-rejected leave", async () => {
      state.leaveRequestRecord = {
        id: "lr-rejected-1",
        tenantId: "t-1",
        employeeId: "emp-001",
        leaveTypeId: "lt-cl",
        status: "rejected",
        startDate: new Date("2026-12-28T00:00:00Z"),
        endDate: new Date("2026-12-28T00:00:00Z"),
        days: 1,
      };

      await expect(
        LeaveService.decideApplication("t-1", "lr-rejected-1", "approve", "u-emp-001", "self", ["employee"])
      ).rejects.toMatchObject({
        status: 403,
        code: "SELF_APPROVAL_FORBIDDEN",
      });
    });

    it("still returns 409 INVALID_LEAVE_STATE when an authorized HR admin tries to decide an already-approved leave", async () => {
      state.leaveRequestRecord = {
        id: "lr-approved-2",
        tenantId: "t-1",
        employeeId: "emp-001",
        leaveTypeId: "lt-cl",
        status: "approved",
        startDate: new Date("2026-12-28T00:00:00Z"),
        endDate: new Date("2026-12-29T00:00:00Z"),
        days: 2,
      };

      try {
        await LeaveService.decideApplication("t-1", "lr-approved-2", "approve", "u-hr-001", "re-approve", ["hr_admin"]);
        expect.fail("Expected LeaveHttpError 409");
      } catch (err: any) {
        expect(err).toBeInstanceOf(LeaveHttpError);
        expect(err.status).toBe(409);
        expect(err.code).toBe("INVALID_LEAVE_STATE");
      }
    });
  });

  describe("M-P2-10: Safe minimal Employee projections omit PAN/Aadhaar/Bank/Salary", () => {
    it("LeaveService.submitApplication projects safe employee fields without PII", async () => {
      vi.spyOn(LeaveService, "validateDryRun").mockResolvedValueOnce({
        isValid: true,
        warnings: [],
        totalDays: 1,
        isCompOff: false,
        requiresApproval: true,
        breakdown: [],
      } as any);

      const created = await LeaveService.submitApplication(
        "t-1",
        "emp-001",
        {
          leaveTypeId: "lt-cl",
          startDate: "2027-01-12",
          endDate: "2027-01-12",
          reason: "Family errand",
        },
        "u-emp-001"
      );

      expect(state.capturedCalls.leaveCreate[0]?.include?.employee).toEqual({
        select: LeaveService.SAFE_EMPLOYEE_SELECT,
      });
      assertNoSensitivePii(created.employee);
      expect(created.employee?.firstName).toBe("Sarah");
      expect(created.employee?.email).toBe("sarah.connor@acme.com");
    });

    it("LeaveService.cancelApplication projects safe employee fields without PII", async () => {
      state.leaveRequestRecord = {
        id: "lr-pending-1",
        tenantId: "t-1",
        employeeId: "emp-001",
        leaveTypeId: "lt-cl",
        status: "pending",
        startDate: new Date("2027-01-15T00:00:00Z"),
        endDate: new Date("2027-01-15T00:00:00Z"),
        days: 1,
      };
      vi.spyOn(LeaveService, "isCompOffLeaveType").mockResolvedValueOnce(false);
      vi.spyOn(LeaveService as any, "releaseReservedCompOffLots").mockResolvedValueOnce(undefined);

      const cancelled = await LeaveService.cancelApplication("t-1", "lr-pending-1", "u-emp-001", "Plans changed");

      const finalLookup = state.capturedCalls.leaveCancelFind[state.capturedCalls.leaveCancelFind.length - 1];
      expect(finalLookup?.include?.employee).toEqual({
        select: LeaveService.SAFE_EMPLOYEE_SELECT,
      });
      assertNoSensitivePii(cancelled.employee);
      expect(cancelled.employee?.employeeCode).toBe("TSV007");
    });

    it("POST /hr/organization/announcements/:id/acknowledge strips sensitive employee PII", async () => {
      const app = express();
      app.use(express.json());
      app.use("/api/hr/organization/announcements", announcementsRouter);

      const res = await makeRequest(app, "POST", "/api/hr/organization/announcements/ann-1/acknowledge", {
        comments: "Read and understood",
      });

      expect(res.status).toBe(201);
      expect(state.capturedCalls.announcementUpsert[0]?.include?.employee?.select).toBeDefined();
      assertNoSensitivePii(res.body?.acknowledgement?.employee);
      expect(res.body?.acknowledgement?.employee?.firstName).toBe("Sarah");
    });

    it("GET /me/recruitment/career strips sensitive employee PII", async () => {
      const app = express();
      app.use("/api/me/recruitment", meRecruitmentRouter);

      const res = await makeRequest(app, "GET", "/api/me/recruitment/career");

      expect(res.status).toBe(200);
      expect(state.capturedCalls.careerEmployeeFind[0]?.select).toBeDefined();
      assertNoSensitivePii(res.body?.employee);
      expect(res.body?.employee?.firstName).toBe("Sarah");
      expect(res.body?.employee?.email).toBe("sarah.connor@acme.com");
    });

    it("GET /v1/me/training/certifications strips sensitive employee PII", async () => {
      const app = express();
      app.use("/api/v1/me/training", meTrainingRouter);

      const res = await makeRequest(app, "GET", "/api/v1/me/training/certifications");

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBe(1);
      expect(state.capturedCalls.certsFindMany[0]?.include?.employee?.select).toBeDefined();
      assertNoSensitivePii(res.body[0]?.employee);
      expect(res.body[0]?.employee?.firstName).toBe("Sarah");
    });
  });
});
