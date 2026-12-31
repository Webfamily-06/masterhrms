import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import http from "http";
import jwt from "jsonwebtoken";
import {
  BoundedMemorySecurityStore,
  setDefaultSecurityCacheStoreForTest,
  resetDefaultSecurityCacheStoreForTest,
} from "../lib/security-cache";

const {
  mockPrisma,
  mockSettingsStore,
  mockMediaStore,
  mockBroadcastToUser,
  mockBroadcastToTenant,
  mockFileAclVerify,
} = vi.hoisted(() => {
  const settingsStore = new Map<string, any>();
  const mediaStore = new Map<string, any>();
  const broadcastToUser = vi.fn();
  const broadcastToTenant = vi.fn();
  const fileAclVerify = vi.fn();

  const db: any = {
    $transaction: vi.fn(async (fn: any) => fn(db)),
    user: {
      findUnique: vi.fn(),
      update: vi.fn(async () => ({})),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    profile: {
      findFirst: vi.fn(),
    },
    deviceSession: {
      findUnique: vi.fn(),
      create: vi.fn(async () => ({ id: "sess-impersonate-1" })),
      update: vi.fn(async () => ({})),
    },
    userRole: {
      findFirst: vi.fn(),
      findMany: vi.fn(async () => []),
    },
    userRoleAssignment: {
      findUnique: vi.fn(),
      findMany: vi.fn(async () => []),
      upsert: vi.fn(async () => ({})),
      updateMany: vi.fn(async () => ({ count: 1 })),
      deleteMany: vi.fn(async () => ({ count: 1 })),
      count: vi.fn(async () => 2),
    },
    workspaceRole: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(async () => []),
      update: vi.fn(async () => ({})),
    },
    rolePermission: {
      deleteMany: vi.fn(async () => ({ count: 0 })),
      createMany: vi.fn(async () => ({ count: 0 })),
    },
    permission: {
      findMany: vi.fn(async () => []),
    },
    userPermissionOverride: {
      findMany: vi.fn(async () => []),
      upsert: vi.fn(async () => ({})),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
    tenantModule: {
      findMany: vi.fn(async () => []),
    },
    setting: {
      findFirst: vi.fn(async ({ where }: any) => {
        for (const row of settingsStore.values()) {
          if (where.scope && row.scope !== where.scope) continue;
          if (where.scopeId && row.scopeId !== where.scopeId) continue;
          if (where.group && row.group !== where.group) continue;
          if (where.key && row.key !== where.key) continue;
          return row;
        }
        return null;
      }),
      findUnique: vi.fn(async ({ where }: any) => {
        const k = where?.scope_scopeId_key
          ? `${where.scope_scopeId_key.scope}:${where.scope_scopeId_key.scopeId}:${where.scope_scopeId_key.key}`
          : "";
        return settingsStore.get(k) || null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        const res: any[] = [];
        for (const row of settingsStore.values()) {
          if (where?.scope && row.scope !== where.scope) continue;
          if (where?.scopeId && row.scopeId !== where.scopeId) continue;
          if (where?.group && row.group !== where.group) continue;
          res.push(row);
        }
        return res;
      }),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const k = `${where.scope_scopeId_key.scope}:${where.scope_scopeId_key.scopeId}:${where.scope_scopeId_key.key}`;
        const existing = settingsStore.get(k);
        const next = existing
          ? { ...existing, ...update, valueJson: update.valueJson }
          : { id: `set-${settingsStore.size + 1}`, ...create };
        settingsStore.set(k, next);
        return next;
      }),
      create: vi.fn(async ({ data }: any) => {
        const k = `${data.scope}:${data.scopeId}:${data.key}`;
        const row = { id: `set-${settingsStore.size + 1}`, ...data };
        settingsStore.set(k, row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        for (const [k, row] of settingsStore.entries()) {
          if (row.id === where.id) {
            const updated = { ...row, ...data };
            settingsStore.set(k, updated);
            return updated;
          }
        }
        return data;
      }),
      delete: vi.fn(async ({ where }: any) => {
        for (const [k, row] of settingsStore.entries()) {
          if (row.id === where.id) {
            settingsStore.delete(k);
            return row;
          }
        }
        return null;
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        let count = 0;
        for (const [k, row] of settingsStore.entries()) {
          if (where?.scope && row.scope !== where.scope) continue;
          if (where?.scopeId && row.scopeId !== where.scopeId) continue;
          if (where?.group && row.group !== where.group) continue;
          if (where?.key && row.key !== where.key) continue;
          settingsStore.delete(k);
          count++;
        }
        return { count };
      }),
    },
    employee: {
      findFirst: vi.fn(),
      findMany: vi.fn(async () => []),
    },
    payrollRun: {
      findMany: vi.fn(async () => []),
    },
    payslip: {
      findFirst: vi.fn(),
      findMany: vi.fn(async () => []),
    },
    employeeLoan: {
      findMany: vi.fn(async () => []),
    },
    expenseClaim: {
      findMany: vi.fn(async () => []),
    },
    contractorProfile: {
      findMany: vi.fn(async () => []),
    },
    workspaceTodo: {
      findMany: vi.fn(async () => []),
    },
    timesheet: {
      count: vi.fn(async () => 0),
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    companyDocument: {
      findFirst: vi.fn(async () => null),
    },
    storedDocument: {
      findFirst: vi.fn(async () => null),
    },
    mediaFile: {
      findFirst: vi.fn(async () => null),
    },
    project: {
      findFirst: vi.fn(async () => null),
    },
    projectMember: {
      findFirst: vi.fn(async () => null),
    },
    cmsPage: {
      findUnique: vi.fn(async () => null),
      upsert: vi.fn(async () => ({})),
    },
    auditLog: {
      create: vi.fn(async () => ({})),
    },
  };

  return {
    mockPrisma: db,
    mockSettingsStore: settingsStore,
    mockMediaStore: mediaStore,
    mockBroadcastToUser: broadcastToUser,
    mockBroadcastToTenant: broadcastToTenant,
    mockFileAclVerify: fileAclVerify,
  };
});

vi.mock("../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
}));

vi.mock("../socket", () => ({
  broadcastToUser: mockBroadcastToUser,
  broadcastToTenant: mockBroadcastToTenant,
}));

vi.mock("../services/workspace-policy.service", () => ({
  getWorkspacePolicy: vi.fn(async () => ({ status: "active" })),
  assertWorkspaceActive: vi.fn(() => undefined),
}));

vi.mock("../services/tenant-ip-restriction.service", () => ({
  checkTenantIpAccess: vi.fn(async () => ({ allowed: true })),
  extractClientIp: vi.fn(() => "127.0.0.1"),
  invalidateTenantIpCache: vi.fn(),
  isValidIpOrCidr: vi.fn(() => true),
}));

vi.mock("../services/device-session.service", () => ({
  touchSession: vi.fn(async () => undefined),
  createDeviceSession: vi.fn(async () => ({ sessionId: "sess-login-as-1" })),
  revokeAllSessions: vi.fn(async () => undefined),
}));

vi.mock("../services/audit.service", () => ({
  AuditService: {
    log: vi.fn(async () => undefined),
    record: vi.fn(async () => undefined),
    logMutation: vi.fn(async () => undefined),
  },
}));

vi.mock("../middleware/entitlements", () => ({
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../services/notification.service", () => ({
  NotificationService: {
    createNotification: vi.fn(async () => ({ id: "notif-1" })),
  },
}));

vi.mock("../services/whatsapp-platform.service", () => ({
  resolveWhatsAppGatewayConfig: vi.fn(async () => ({
    phoneNumberId: "",
    accessToken: "",
    source: "sandbox",
  })),
  sendMetaWhatsAppTemplate: vi.fn(async () => ({ ok: true, messageId: "wamid.1" })),
  sendMetaWhatsAppText: vi.fn(async () => ({ ok: true, messageId: "wamid.1" })),
  verifyMetaWebhookSignature: vi.fn(() => true),
}));

vi.mock("../services/messaging-gateway.service", () => ({
  MessagingGatewayService: {
    dispatchMessage: vi.fn(async () => ({ id: "sms-1", status: "sent" })),
    testProviderConnection: vi.fn(async () => ({ ok: true })),
  },
}));

vi.mock("../services/media/media.service", () => ({
  MediaService: {
    getMedia: vi.fn(async (id: string) => mockMediaStore.get(id) || null),
    deleteMedia: vi.fn(async (id: string) => ({ success: true, deletedId: id })),
  },
  getUploadsRoot: vi.fn(() => "/tmp"),
}));

vi.mock("../services/files/file-acl.service", () => ({
  FileAclService: {
    verifyPermission: mockFileAclVerify,
  },
}));

vi.mock("../services/chat.service", () => ({
  ChatService: {
    authorizeChatMediaAccess: vi.fn(async () => true),
  },
}));

import {
  requireAuth,
  requirePermission,
  invalidateAuthCache,
  bumpDistributedPermissionVersion,
  authAccountCache,
} from "../middleware/auth";
import { generateToken, verifyToken } from "../lib/jwt";
import { resolveUserSecurityContext } from "../lib/data-scope";
import { PaydeskPayrollService } from "../services/paydesk-payroll.service";
import {
  assignMultiRolesToUser,
  revokeRoleFromUser,
} from "../services/rbac/role-templates.service";
import { timesheetsRouter } from "../routes/timesheets.routes";
import { alertsRouter } from "../routes/alerts.routes";
import { figmaSuiteRouter } from "../routes/figma-suite.routes";
import { mediaRouter } from "../routes/media.routes";
import { workspaceRouter } from "../routes/workspace.routes";

async function invokeApp(
  app: express.Express,
  method: string,
  urlPath: string,
  options?: { headers?: Record<string, string>; body?: any }
): Promise<{ status: number; body: any; headers: http.IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as any;
      const payload = options?.body !== undefined ? JSON.stringify(options.body) : undefined;
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path: urlPath,
          method,
          headers: {
            ...(payload ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}),
            ...(options?.headers || {}),
          },
        },
        (res) => {
          let raw = "";
          res.on("data", (chunk) => {
            raw += chunk;
          });
          res.on("end", () => {
            server.close();
            let parsed: any = raw;
            try {
              parsed = raw ? JSON.parse(raw) : {};
            } catch {}
            resolve({ status: res.statusCode || 500, body: parsed, headers: res.headers });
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

function buildInjectedUserApp(
  mountPath: string,
  router: express.Router,
  user: Record<string, any>
) {
  const app = express();
  app.use(express.json());
  app.use((req: any, _res, next) => {
    req.user = user;
    req.tenantId = user.tenantId;
    next();
  });
  app.use(mountPath, router);
  return app;
}

describe("Phase 1 — Module 3: RBAC & Permission Management Security Suite", () => {
  const TENANT_A = "tenant-a";
  const TENANT_B = "tenant-b";

  beforeEach(() => {
    vi.clearAllMocks();
    mockSettingsStore.clear();
    mockMediaStore.clear();
    setDefaultSecurityCacheStoreForTest(new BoundedMemorySecurityStore(500));
    invalidateAuthCache();
  });

  afterEach(() => {
    resetDefaultSecurityCacheStoreForTest();
  });

  // =========================================================================
  // 1. GAP-M058 / P1-RBAC-000: Global Search Actor RBAC & Ownership Scoping
  // =========================================================================
  describe("GAP-M058 / P1-RBAC-000: PaydeskPayrollService.globalSearch RBAC scoping", () => {
    beforeEach(() => {
      mockPrisma.employee.findMany.mockResolvedValue([
        { id: "emp-1", employeeCode: "E001", firstName: "Alice", lastName: "Emp", email: "alice@a.test", position: "Eng", status: "active", department: { name: "Tech" } },
        { id: "emp-2", employeeCode: "E002", firstName: "Bob", lastName: "Boss", email: "bob@a.test", position: "VP", status: "active", department: { name: "Exec" } },
      ]);
      mockPrisma.payrollRun.findMany.mockResolvedValue([
        { id: "run-1", periodMonth: 11, periodYear: 2026, runType: "regular", employeeCount: 10, totalNet: 500000, status: "paid", approvalStatus: "paid" },
      ]);
      mockPrisma.payslip.findMany.mockImplementation(async ({ where }: any) => {
        const all = [
          { id: "ps-own-pub", tenantId: TENANT_A, employeeId: "emp-1", isPublished: true, periodMonth: 11, periodYear: 2026, netSalary: 90000, status: "paid", employee: { id: "emp-1", firstName: "Alice", lastName: "Emp" } },
          { id: "ps-own-draft", tenantId: TENANT_A, employeeId: "emp-1", isPublished: false, periodMonth: 12, periodYear: 2026, netSalary: 92000, status: "draft", employee: { id: "emp-1", firstName: "Alice", lastName: "Emp" } },
          { id: "ps-other-pub", tenantId: TENANT_A, employeeId: "emp-2", isPublished: true, periodMonth: 11, periodYear: 2026, netSalary: 250000, status: "paid", employee: { id: "emp-2", firstName: "Bob", lastName: "Boss" } },
        ];
        return all.filter((p) => {
          if (where.employeeId && p.employeeId !== where.employeeId) return false;
          if (where.isPublished !== undefined && p.isPublished !== where.isPublished) return false;
          return true;
        });
      });
      mockPrisma.employeeLoan.findMany.mockImplementation(async ({ where }: any) => {
        const all = [
          { id: "loan-1", employeeId: "emp-1", loanType: "Salary Advance", outstandingBalance: 5000, monthlyEmi: 1000, status: "active", employee: { firstName: "Alice", lastName: "Emp" } },
          { id: "loan-2", employeeId: "emp-2", loanType: "Housing", outstandingBalance: 90000, monthlyEmi: 5000, status: "active", employee: { firstName: "Bob", lastName: "Boss" } },
        ];
        return where.employeeId ? all.filter((l) => l.employeeId === where.employeeId) : all;
      });
      mockPrisma.expenseClaim.findMany.mockImplementation(async ({ where }: any) => {
        const all = [
          { id: "exp-1", employeeId: "emp-1", claimCode: "EXP-1", title: "Flight", merchant: "Air", amount: 4000, status: "approved" },
          { id: "exp-2", employeeId: "emp-2", claimCode: "EXP-2", title: "Hotel", merchant: "Inn", amount: 18000, status: "pending" },
        ];
        return where.employeeId ? all.filter((e) => e.employeeId === where.employeeId) : all;
      });
      mockPrisma.contractorProfile.findMany.mockResolvedValue([
        { id: "con-1", name: "Acme Vendor", serviceCategory: "Legal", withholdingSection: "194J", withholdingRatePct: 10, status: "active" },
      ]);
      mockPrisma.workspaceTodo.findMany.mockImplementation(async ({ where }: any) => {
        const all = [
          { id: "todo-alice", tenantId: TENANT_A, userId: "user-emp", title: "Alice private todo", completed: false },
          { id: "todo-admin", tenantId: TENANT_A, userId: "user-admin", title: "Admin M&A confidential todo", completed: false },
        ];
        return all.filter((t) => (!where.userId || t.userId === where.userId));
      });
    });

    it("NEG: ESS Employee receives zero runs/contractors/employees/payroll-actions, only own published payslips/loans/expenses, and only own todos", async () => {
      const res = await PaydeskPayrollService.globalSearch(TENANT_A, "", "all", {
        userId: "user-emp",
        employeeId: "emp-1",
        roles: ["employee"],
        workspaceRole: "Employee",
        permissions: ["me.payroll.view_own"],
        deniedPermissions: [],
      });

      expect(res.runs).toEqual([]);
      expect(res.contractors).toEqual([]);
      expect(res.employees).toEqual([]);
      expect(res.payslips.map((p: any) => p.id)).toEqual(["ps-own-pub"]);
      expect(res.payslips[0].href).toMatch(/^\/me\/payslips/);
      expect(res.loans.map((l: any) => l.id)).toEqual(["loan-1"]);
      expect(res.expenses.map((e: any) => e.id)).toEqual(["exp-1"]);
      expect(res.tasks.map((t: any) => t.id)).toEqual(["todo-alice"]);
      expect(res.actions.every((a: any) => !String(a.href).startsWith("/hr/payroll"))).toBe(true);
    });

    it("POS: Payroll Admin / Company Admin sees tenant runs, contractors, employees, payslips, and still ONLY their own workspaceTodo", async () => {
      const res = await PaydeskPayrollService.globalSearch(TENANT_A, "", "all", {
        userId: "user-admin",
        employeeId: "emp-2",
        roles: ["tenant_admin"],
        workspaceRole: "Workspace Admin",
        permissions: ["hrm.payroll.view", "hrm.employees.view"],
        deniedPermissions: [],
      });

      expect(res.runs.length).toBe(1);
      expect(res.contractors.length).toBe(1);
      expect(res.employees.length).toBe(2);
      expect(res.payslips.length).toBe(3);
      expect(res.tasks.map((t: any) => t.id)).toEqual(["todo-admin"]);
      expect(res.actions.some((a: any) => String(a.href).startsWith("/hr/payroll"))).toBe(true);
    });

    it("NEG: Explicit DENY on hrm.payroll.view blocks payroll search even for HR Admin", async () => {
      const res = await PaydeskPayrollService.globalSearch(TENANT_A, "", "all", {
        userId: "user-hr",
        employeeId: "emp-1",
        roles: ["hr_admin"],
        workspaceRole: "HR Admin",
        permissions: ["hrm.employees.view", "hrm.payroll.view"],
        deniedPermissions: ["hrm.payroll.view"],
      });

      expect(res.runs).toEqual([]);
      expect(res.contractors).toEqual([]);
      expect(res.payslips.map((p: any) => p.id)).toEqual(["ps-own-pub"]);
      expect(res.employees.length).toBe(2);
      expect(res.employees[0].href).toBe("/hr/employees/emp-1");
    });
  });

  // =========================================================================
  // 2. P1-RBAC-001 & P1-RBAC-002: Stale JWT Permissions, Login-As, Distributed Cache, X-Permission-Version & Multi-Role requirePermission
  // =========================================================================
  describe("P1-RBAC-001 & P1-RBAC-002: Auth middleware, distributed cache invalidation, X-Permission-Version & multi-role", () => {
    it("NEG (P1-RBAC-001): requireAuth NEVER re-injects revoked permissions from stale JWT decoded.permissions for tenant users", async () => {
      const token = generateToken({
        userId: "u-stale",
        email: "stale@a.test",
        tenantId: TENANT_A,
        roles: ["employee"] as any,
        permissions: ["hrm.payroll.run", "hrm.employees.delete"],
        sessionId: "sess-stale",
      } as any);

      mockPrisma.deviceSession.findUnique.mockResolvedValue({
        id: "sess-stale",
        userId: "u-stale",
        tenantId: TENANT_A,
        revoked: false,
        expiresAt: new Date(Date.now() + 60_000),
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: "u-stale",
        email: "stale@a.test",
        permissionVersion: 4,
        profile: { tenantId: TENANT_A, fullName: "Stale User" },
        roles: [{ role: "employee", tenantId: TENANT_A }],
      });
      mockPrisma.userRoleAssignment.findUnique.mockResolvedValue({
        userId: "u-stale",
        tenantId: TENANT_A,
        role: {
          id: "role-emp",
          name: "Employee",
          tenantId: TENANT_A,
          isActive: true,
          permissions: [{ permission: { code: "me.dashboard.view" } }],
        },
      });
      mockPrisma.userPermissionOverride.findMany.mockResolvedValue([]);

      const app = express();
      app.get("/check", requireAuth, (req: any, res) => {
        res.json({ permissions: req.user.permissions, permissionVersion: req.user.permissionVersion });
      });

      const resp = await invokeApp(app, "GET", "/check", {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(resp.status).toBe(200);
      expect(resp.body.permissions).toEqual(["me.dashboard.view"]);
      expect(resp.body.permissions).not.toContain("hrm.payroll.run");
      expect(resp.body.permissions).not.toContain("hrm.employees.delete");
      expect(resp.headers["x-permission-version"]).toBe("4");
    });

    it("POS (P1-RBAC-001): Super Admin with null tenantId preserves decoded.permissions fallback", async () => {
      const token = generateToken({
        userId: "u-super",
        email: "root@platform.test",
        tenantId: null,
        roles: ["super_admin"] as any,
        permissions: ["platform.tenants.manage"],
        sessionId: "sess-super",
      } as any);

      mockPrisma.deviceSession.findUnique.mockResolvedValue({
        id: "sess-super",
        userId: "u-super",
        tenantId: null,
        revoked: false,
        expiresAt: new Date(Date.now() + 60_000),
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: "u-super",
        email: "root@platform.test",
        permissionVersion: 1,
        profile: { tenantId: null, fullName: "Root" },
        roles: [{ role: "super_admin", tenantId: null }],
      });

      const app = express();
      app.get("/super-check", requireAuth, (req: any, res) => {
        res.json({ permissions: req.user.permissions });
      });

      const resp = await invokeApp(app, "GET", "/super-check", {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(resp.status).toBe(200);
      expect(resp.body.permissions).toContain("platform.tenants.manage");
    });

    it("POS (P1-RBAC-001): POST /api/workspace/users/:userId/login-as omits permissions from JWT and records tenant_admin impersonation claims", async () => {
      mockPrisma.profile.findFirst.mockResolvedValue({
        id: "prof-target",
        fullName: "Target Emp",
        tenantId: TENANT_A,
        user: {
          id: "u-target",
          email: "target@a.test",
          roles: [{ role: "employee", tenantId: TENANT_A }],
          workspaceRoleAssignments: [
            {
              role: {
                id: "role-emp",
                name: "Employee",
                permissions: [{ permission: { code: "me.dashboard.view" } }],
              },
            },
          ],
        },
      });

      const app = buildInjectedUserApp("/api/workspace", workspaceRouter, {
        userId: "u-tadmin",
        email: "admin@a.test",
        tenantId: TENANT_A,
        roles: ["tenant_admin", "admin"],
        workspaceRole: "Workspace Admin",
        permissions: ["*"],
      });

      const resp = await invokeApp(app, "POST", "/api/workspace/users/u-target/login-as", {
        body: {},
      });

      expect(resp.status).toBe(200);
      expect(typeof resp.body.token).toBe("string");
      const decoded: any = verifyToken(resp.body.token);
      expect(decoded.permissions).toBeUndefined();
      expect(decoded.impersonatorUserId).toBe("u-tadmin");
      expect(decoded.impersonatorEmail).toBe("admin@a.test");
      expect(decoded.impersonationType).toBe("tenant_admin");
    });

    it("POS (P1-RBAC-002): Distributed permission version counter busts warm cache across nodes immediately", async () => {
      const token = generateToken({
        userId: "u-dist",
        email: "dist@a.test",
        tenantId: TENANT_A,
        roles: ["employee"] as any,
        sessionId: "sess-dist",
      } as any);

      mockPrisma.deviceSession.findUnique.mockResolvedValue({
        id: "sess-dist",
        userId: "u-dist",
        tenantId: TENANT_A,
        revoked: false,
        expiresAt: new Date(Date.now() + 60_000),
      });

      let dbPermissionVersion = 1;
      let dbPermCodes = ["hrm.payroll.view"];
      mockPrisma.user.findUnique.mockImplementation(async () => ({
        id: "u-dist",
        email: "dist@a.test",
        permissionVersion: dbPermissionVersion,
        profile: { tenantId: TENANT_A, fullName: "Dist User" },
        roles: [{ role: "employee", tenantId: TENANT_A }],
      }));
      mockPrisma.userRoleAssignment.findUnique.mockImplementation(async () => ({
        userId: "u-dist",
        tenantId: TENANT_A,
        role: {
          id: "role-custom",
          name: "Custom",
          tenantId: TENANT_A,
          isActive: true,
          permissions: dbPermCodes.map((code) => ({ permission: { code } })),
        },
      }));
      mockPrisma.userPermissionOverride.findMany.mockResolvedValue([]);

      const app = express();
      app.get("/pv", requireAuth, (req: any, res) => {
        res.json({ permissions: req.user.permissions, pv: req.user.permissionVersion });
      });

      const r1 = await invokeApp(app, "GET", "/pv", { headers: { Authorization: `Bearer ${token}` } });
      expect(r1.status).toBe(200);
      expect(r1.body.permissions).toEqual(["hrm.payroll.view"]);
      expect(r1.headers["x-permission-version"]).toBe("1");

      // Simulate ANOTHER serverless node revoking permission & bumping distributed counter (local cache STILL holds old entry!)
      dbPermissionVersion = 2;
      dbPermCodes = [];
      await bumpDistributedPermissionVersion("u-dist", TENANT_A);
      // Verify local cache wasn't manually cleared — distributed version check must detect drift!
      expect(authAccountCache.get(`u-dist:${TENANT_A}`)).toBeDefined();

      const r2 = await invokeApp(app, "GET", "/pv", { headers: { Authorization: `Bearer ${token}` } });
      expect(r2.status).toBe(200);
      expect(r2.body.permissions).toEqual([]);
      expect(r2.headers["x-permission-version"]).toBe("2");
    });

    it("POS & NEG (P1-RBAC-002): requirePermission cache miss resolves secondary multi-role permissions AND enforces explicit DENY over Workspace Admin", async () => {
      mockSettingsStore.set(`TENANT:${TENANT_A}:u-multi`, {
        id: "set-multi-1",
        scope: "TENANT",
        scopeId: TENANT_A,
        group: "multi_role_assignments",
        key: "u-multi",
        valueJson: { primaryRoleId: "role-emp", roleIds: ["role-emp", "role-payroll-sec"] },
      });
      mockPrisma.userRoleAssignment.findUnique.mockResolvedValue({
        userId: "u-multi",
        tenantId: TENANT_A,
        role: {
          id: "role-emp",
          name: "Employee",
          tenantId: TENANT_A,
          isActive: true,
          permissions: [{ permission: { code: "me.dashboard.view" } }],
        },
      });
      mockPrisma.workspaceRole.findMany.mockResolvedValue([
        {
          id: "role-payroll-sec",
          name: "Payroll Admin",
          templateKey: "payroll_admin",
          tenantId: TENANT_A,
          isActive: true,
          permissions: [{ permission: { code: "hrm.payroll.run" } }],
        },
      ]);

      const app = express();
      app.get(
        "/run-payroll",
        (req: any, _res, next) => {
          req.user = {
            userId: "u-multi",
            tenantId: TENANT_A,
            roles: ["employee"],
            permissions: [],
            deniedPermissions: [],
          };
          next();
        },
        requirePermission("hrm.payroll.run"),
        (_req, res) => res.json({ ok: true })
      );
      app.get(
        "/admin-denied",
        (req: any, _res, next) => {
          req.user = {
            userId: "u-admin",
            tenantId: TENANT_A,
            roles: ["tenant_admin"],
            permissions: ["*"],
            deniedPermissions: ["hrm.payroll.run"],
          };
          next();
        },
        requirePermission("hrm.payroll.run"),
        (_req, res) => res.json({ ok: true })
      );

      // Secondary role grants hrm.payroll.run on cache miss
      const pos = await invokeApp(app, "GET", "/run-payroll");
      expect(pos.status).toBe(200);

      // Explicit DENY overrides Workspace Admin
      const neg = await invokeApp(app, "GET", "/admin-denied");
      expect(neg.status).toBe(403);
      expect(neg.body.code).toBe("RBAC_EXPLICIT_DENY");
    });

    it("POS (P1-RBAC-002): assignMultiRolesToUser & revokeRoleFromUser bump permissionVersion, invalidate cache & emit socket event", async () => {
      mockPrisma.workspaceRole.findMany.mockResolvedValue([
        { id: "r1", name: "HR Admin", templateKey: "hr_admin", isActive: true, permissions: [] },
        { id: "r2", name: "Recruiter", templateKey: "recruiter", isActive: true, permissions: [] },
      ]);
      mockPrisma.userRoleAssignment.findUnique.mockResolvedValue({
        userId: "u-target",
        tenantId: TENANT_A,
        role: { id: "r1", name: "HR Admin", isActive: true, permissions: [] },
      });

      await assignMultiRolesToUser(mockPrisma, {
        tenantId: TENANT_A,
        actorId: "u-owner",
        actorRoles: ["tenant_admin"],
        actorPermissions: ["*"],
        targetUserId: "u-target",
        roleIds: ["r1", "r2"],
      });

      expect(mockPrisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "u-target" },
          data: { permissionVersion: { increment: 1 } },
        })
      );
      expect(mockBroadcastToUser).toHaveBeenCalledWith(
        "u-target",
        "rbac:permissions_updated",
        expect.objectContaining({ tenantId: TENANT_A, reason: "multi_roles_assigned" })
      );

      mockPrisma.user.update.mockClear();
      mockBroadcastToUser.mockClear();

      await revokeRoleFromUser(mockPrisma, {
        tenantId: TENANT_A,
        actorId: "u-owner",
        targetUserId: "u-target",
        roleIdToRevoke: "r2",
      });

      expect(mockPrisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "u-target" },
          data: { permissionVersion: { increment: 1 } },
        })
      );
      expect(mockBroadcastToUser).toHaveBeenCalledWith(
        "u-target",
        "rbac:permissions_updated",
        expect.objectContaining({ tenantId: TENANT_A, reason: "role_revoked" })
      );
    });

    it("POS (P1-RBAC-002): PUT /api/workspace/roles/:id bumps permissionVersion for secondary multi-role holders & DELETE removes from multi_role_assignments", async () => {
      mockPrisma.workspaceRole.findFirst.mockResolvedValue({
        id: "r-sec",
        tenantId: TENANT_A,
        name: "Custom Approver",
        description: "Approver",
        isActive: true,
        isSystem: false,
      });
      mockPrisma.userRoleAssignment.findMany.mockResolvedValue([{ userId: "u-primary" }]);
      mockSettingsStore.set(`TENANT:${TENANT_A}:u-secondary`, {
        id: "set-sec-1",
        scope: "TENANT",
        scopeId: TENANT_A,
        group: "multi_role_assignments",
        key: "u-secondary",
        valueJson: { primaryRoleId: "r-emp", roleIds: ["r-emp", "r-sec"] },
      });

      const app = buildInjectedUserApp("/api/workspace", workspaceRouter, {
        userId: "u-admin",
        email: "admin@a.test",
        tenantId: TENANT_A,
        roles: ["tenant_admin"],
        workspaceRole: "Workspace Admin",
        permissions: ["*"],
      });

      const putRes = await invokeApp(app, "PUT", "/api/workspace/roles/r-sec", {
        body: { permissionCodes: [] },
      });
      expect(putRes.status).toBe(200);
      expect(mockPrisma.user.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: { in: expect.arrayContaining(["u-primary", "u-secondary"]) } },
          data: { permissionVersion: { increment: 1 } },
        })
      );
      expect(mockBroadcastToUser).toHaveBeenCalledWith(
        "u-secondary",
        "rbac:permissions_updated",
        expect.objectContaining({ roleId: "r-sec" })
      );

      mockPrisma.workspaceRole.findUnique.mockResolvedValue({ id: "r-emp" });
      const delRes = await invokeApp(app, "DELETE", "/api/workspace/roles/r-sec/users/u-secondary");
      expect(delRes.status).toBe(200);
      const updatedSetting = mockSettingsStore.get(`TENANT:${TENANT_A}:u-secondary`);
      expect(updatedSetting?.valueJson?.roleIds).toEqual(["r-emp"]);
    });
  });

  // =========================================================================
  // 3. GAP-M032: Timesheets Fail-Closed Hierarchy Scoping
  // =========================================================================
  describe("GAP-M032: Timesheets fail-closed RBAC & reporting hierarchy scoping", () => {
    it("NEG: Non-HR custom role (Cashier) is strictly scoped to own employeeId and denied other employees", async () => {
      mockPrisma.employee.findFirst.mockResolvedValue({ id: "emp-cashier" });
      mockPrisma.timesheet.count.mockResolvedValue(1);
      mockPrisma.timesheet.findMany.mockResolvedValue([
        {
          id: "ts-1",
          employeeId: "emp-cashier",
          employee: { id: "emp-cashier", firstName: "Carl", lastName: "Cashier", employeeCode: "C1" },
          projectId: null,
          project: null,
          taskId: null,
          date: new Date("2026-11-10"),
          hours: 8,
          description: "Shift",
          status: "pending",
          reviewedBy: null,
          reviewedAt: null,
          reviewNotes: null,
          createdAt: new Date("2026-11-10"),
        },
      ]);

      const cashierApp = buildInjectedUserApp("/api/timesheets", timesheetsRouter, {
        userId: "u-cashier",
        tenantId: TENANT_A,
        roles: ["cashier"],
        workspaceRole: "Cashier",
        permissions: ["pos.terminal.view"],
      });

      const ownRes = await invokeApp(cashierApp, "GET", "/api/timesheets");
      expect(ownRes.status).toBe(200);
      expect(mockPrisma.timesheet.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ tenantId: TENANT_A, employeeId: "emp-cashier" }),
        })
      );

      const leakRes = await invokeApp(cashierApp, "GET", "/api/timesheets?employeeId=emp-other");
      expect(leakRes.status).toBe(403);
    });

    it("POS & NEG: Manager sees/approves subordinates, gets 403 for outside-team employees & self-approval", async () => {
      mockPrisma.employee.findFirst.mockResolvedValue({
        id: "emp-mgr",
        employeeCode: "M1",
        departmentId: "d1",
        branchId: "b1",
        managerId: null,
      });
      mockPrisma.employee.findMany.mockImplementation(async ({ where }: any) => {
        if (where.managerId === "emp-mgr") return [{ id: "emp-sub1" }];
        return [];
      });
      mockPrisma.timesheet.findFirst.mockImplementation(async ({ where }: any) => {
        if (where.id === "ts-sub") return { id: "ts-sub", tenantId: TENANT_A, employeeId: "emp-sub1", status: "pending" };
        if (where.id === "ts-outside") return { id: "ts-outside", tenantId: TENANT_A, employeeId: "emp-outsider", status: "pending" };
        if (where.id === "ts-self") return { id: "ts-self", tenantId: TENANT_A, employeeId: "emp-mgr", status: "pending" };
        return null;
      });

      const mgrApp = buildInjectedUserApp("/api/timesheets", timesheetsRouter, {
        userId: "u-mgr",
        tenantId: TENANT_A,
        roles: ["manager"],
        workspaceRole: "Manager",
        permissions: ["hrm.attendance.approve"],
      });

      // Querying outside-team employee fails 403
      const outQuery = await invokeApp(mgrApp, "GET", "/api/timesheets?employeeId=emp-outsider");
      expect(outQuery.status).toBe(403);
      expect(outQuery.body.code).toBe("TIMESHEET_OUT_OF_SCOPE");

      // Approving subordinate succeeds 200
      const okApprove = await invokeApp(mgrApp, "PUT", "/api/timesheets/ts-sub/approve", { body: {} });
      expect(okApprove.status).toBe(200);

      // Approving outsider fails 403
      const badApprove = await invokeApp(mgrApp, "PUT", "/api/timesheets/ts-outside/approve", { body: {} });
      expect(badApprove.status).toBe(403);
      expect(badApprove.body.code).toBe("TIMESHEET_OUT_OF_SCOPE");

      // Rejecting outsider fails 403
      const badReject = await invokeApp(mgrApp, "PUT", "/api/timesheets/ts-outside/reject", { body: { reason: "nope" } });
      expect(badReject.status).toBe(403);

      // Self-approval fails 403
      const selfApprove = await invokeApp(mgrApp, "PUT", "/api/timesheets/ts-self/approve", { body: {} });
      expect(selfApprove.status).toBe(403);
    });
  });

  // =========================================================================
  // 4. P1-RBAC-004: alerts.routes.ts Outbound Messaging RBAC & Payslip Scoping
  // =========================================================================
  describe("P1-RBAC-004: alerts.routes.ts WhatsApp/SMS RBAC & caller-scoped payslip simulation", () => {
    it("NEG: Employee gets 403 on /whatsapp/send, /whatsapp, /whatsapp/simulate, and /sms/send", async () => {
      const empApp = buildInjectedUserApp("/api/alerts", alertsRouter, {
        userId: "u-emp",
        tenantId: TENANT_A,
        roles: ["employee"],
        workspaceRole: "Employee",
        permissions: ["me.dashboard.view"],
      });

      expect((await invokeApp(empApp, "POST", "/api/alerts/whatsapp/send", { body: { phone: "+919876543210", message: "spam" } })).status).toBe(403);
      expect((await invokeApp(empApp, "POST", "/api/alerts/whatsapp", { body: { phone: "+919876543210", message: "spam" } })).status).toBe(403);
      expect((await invokeApp(empApp, "POST", "/api/alerts/whatsapp/simulate", { body: { keyword: "PAYSLIP" } })).status).toBe(403);
      expect((await invokeApp(empApp, "POST", "/api/alerts/sms/send", { body: { phone: "+919876543210", message: "spam" } })).status).toBe(403);
    });

    it("POS: HR Admin simulate PAYSLIP scopes strictly to caller's own employeeId & isPublished: true", async () => {
      mockPrisma.employee.findFirst.mockResolvedValue({ id: "emp-hr" });
      mockPrisma.payslip.findFirst.mockResolvedValue({
        id: "ps-hr",
        netSalary: 120000,
        createdAt: new Date("2026-11-30"),
        employee: { firstName: "Hannah", lastName: "HR" },
      });

      const hrApp = buildInjectedUserApp("/api/alerts", alertsRouter, {
        userId: "u-hr",
        tenantId: TENANT_A,
        roles: ["hr_admin"],
        workspaceRole: "HR Admin",
        permissions: ["hrm.communications.manage"],
      });

      const res = await invokeApp(hrApp, "POST", "/api/alerts/whatsapp/simulate", {
        body: { keyword: "PAYSLIP" },
      });

      expect(res.status).toBe(200);
      expect(mockPrisma.payslip.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { tenantId: TENANT_A, employeeId: "emp-hr", isPublished: true },
        })
      );
    });
  });

  // =========================================================================
  // 5. P1-RBAC-005: figma-suite.routes.ts 4 Missing Ownership & RBAC Checks
  // =========================================================================
  describe("P1-RBAC-005: figma-suite.routes.ts ownership & RBAC enforcement", () => {
    it("POS & NEG: /me/payslips/:id/ask verifies ownership and derives role server-side (ignores req.body.role)", async () => {
      mockPrisma.payslip.findFirst.mockImplementation(async ({ where }: any) => {
        if (where.id === "ps-own") return { id: "ps-own", employeeId: "emp-1" };
        if (where.id === "ps-other") return { id: "ps-other", employeeId: "emp-2" };
        return null;
      });
      mockPrisma.employee.findFirst.mockResolvedValue({ id: "emp-1", email: "alice@a.test" });

      const empApp = buildInjectedUserApp("/api/figma-suite", figmaSuiteRouter, {
        userId: "u-emp-1",
        email: "alice@a.test",
        tenantId: TENANT_A,
        roles: ["employee"],
        workspaceRole: "Employee",
        permissions: ["me.payroll.view_own"],
      });

      // Reading coworker's payslip Q&A -> 403
      expect((await invokeApp(empApp, "GET", "/api/figma-suite/me/payslips/ps-other/ask")).status).toBe(403);
      // Posting on coworker's payslip Q&A -> 403
      expect(
        (await invokeApp(empApp, "POST", "/api/figma-suite/me/payslips/ps-other/ask", { body: { message: "spy" } })).status
      ).toBe(403);

      // Posting on own payslip with spoofed role: "payroll_admin" -> stored as "employee"!
      const ownPost = await invokeApp(empApp, "POST", "/api/figma-suite/me/payslips/ps-own/ask", {
        body: { message: "Question on TDS", role: "payroll_admin" },
      });
      expect(ownPost.status).toBe(201);
      expect(ownPost.body.messages[0].role).toBe("employee");
    });

    it("NEG & POS: PUT /analytics/widgets and POST /analytics/schedules require HR/Admin RBAC", async () => {
      const empApp = buildInjectedUserApp("/api/figma-suite", figmaSuiteRouter, {
        userId: "u-emp",
        tenantId: TENANT_A,
        roles: ["employee"],
        permissions: [],
      });
      expect((await invokeApp(empApp, "PUT", "/api/figma-suite/analytics/widgets", { body: { widgets: [] } })).status).toBe(403);
      expect(
        (await invokeApp(empApp, "POST", "/api/figma-suite/analytics/schedules", { body: { name: "Weekly", recipients: "a@b.test" } })).status
      ).toBe(403);

      const hrApp = buildInjectedUserApp("/api/figma-suite", figmaSuiteRouter, {
        userId: "u-hr",
        tenantId: TENANT_A,
        roles: ["hr_admin"],
        permissions: ["hrm.analytics.manage"],
      });
      expect((await invokeApp(hrApp, "PUT", "/api/figma-suite/analytics/widgets", { body: { widgets: ["enps"] } })).status).toBe(200);
      expect(
        (await invokeApp(hrApp, "POST", "/api/figma-suite/analytics/schedules", { body: { name: "Weekly", recipients: "hr@a.test" } })).status
      ).toBe(201);
    });

    it("NEG & POS: /documents/:docId/workspace and /markup verify ownership/ACL/HR RBAC", async () => {
      mockPrisma.companyDocument.findFirst.mockResolvedValue({
        id: "doc-secret",
        employeeId: "emp-other",
        uploadedByEmail: "hr@a.test",
      });
      mockPrisma.employee.findFirst.mockResolvedValue({ id: "emp-1", email: "alice@a.test" });

      const empApp = buildInjectedUserApp("/api/figma-suite", figmaSuiteRouter, {
        userId: "u-emp-1",
        email: "alice@a.test",
        tenantId: TENANT_A,
        roles: ["employee"],
        permissions: [],
      });

      expect((await invokeApp(empApp, "GET", "/api/figma-suite/documents/doc-secret/workspace")).status).toBe(403);
      expect(
        (await invokeApp(empApp, "POST", "/api/figma-suite/documents/doc-secret/markup", { body: { comment: "tamper" } })).status
      ).toBe(403);

      // Owner succeeds
      mockPrisma.companyDocument.findFirst.mockResolvedValue({
        id: "doc-own",
        employeeId: "emp-1",
        uploadedByEmail: "alice@a.test",
      });
      expect((await invokeApp(empApp, "GET", "/api/figma-suite/documents/doc-own/workspace")).status).toBe(200);
      expect(
        (await invokeApp(empApp, "POST", "/api/figma-suite/documents/doc-own/markup", { body: { comment: "ok" } })).status
      ).toBe(201);
    });

    it("NEG & POS: /projects/:projectId/config verifies tenant project existence & owner/member/admin authorization", async () => {
      mockPrisma.project.findFirst.mockImplementation(async ({ where }: any) => {
        if (where.id === "proj-1" && where.tenantId === TENANT_A) {
          return { id: "proj-1", tenantId: TENANT_A, ownerId: "u-owner" };
        }
        return null;
      });
      mockPrisma.projectMember.findFirst.mockResolvedValue(null);

      const outsiderApp = buildInjectedUserApp("/api/figma-suite", figmaSuiteRouter, {
        userId: "u-outsider",
        email: "out@a.test",
        tenantId: TENANT_A,
        roles: ["employee"],
        permissions: [],
      });

      // Missing/cross-tenant project -> 404
      expect((await invokeApp(outsiderApp, "GET", "/api/figma-suite/projects/proj-foreign/config")).status).toBe(404);
      // Non-member -> 403
      expect((await invokeApp(outsiderApp, "GET", "/api/figma-suite/projects/proj-1/config")).status).toBe(403);
      expect((await invokeApp(outsiderApp, "PUT", "/api/figma-suite/projects/proj-1/config", { body: {} })).status).toBe(403);

      // Project member with can_edit -> 200
      mockPrisma.projectMember.findFirst.mockResolvedValue({ id: "pm-1", accessLevel: "can_edit" });
      expect((await invokeApp(outsiderApp, "GET", "/api/figma-suite/projects/proj-1/config")).status).toBe(200);
      expect((await invokeApp(outsiderApp, "PUT", "/api/figma-suite/projects/proj-1/config", { body: { hiddenWidgets: [] } })).status).toBe(200);

      // View-only project member -> GET 200, PUT 403
      mockPrisma.projectMember.findFirst.mockResolvedValue({ id: "pm-2", accessLevel: "view_only" });
      expect((await invokeApp(outsiderApp, "GET", "/api/figma-suite/projects/proj-1/config")).status).toBe(200);
      expect((await invokeApp(outsiderApp, "PUT", "/api/figma-suite/projects/proj-1/config", { body: { hiddenWidgets: [] } })).status).toBe(403);
    });
  });

  // =========================================================================
  // 6. P1-RBAC-011 & P1-RBAC-012: Media Delete Tenant Check First & Data-Scope Role Aliases
  // =========================================================================
  describe("P1-RBAC-011 & P1-RBAC-012: Media cross-tenant 404 & Data-Scope role aliases", () => {
    it("NEG (P1-RBAC-011): DELETE /api/v1/media/:id returns 404 immediately for cross-tenant chat file (no 403 oracle)", async () => {
      mockMediaStore.set("media-tenant-b-chat", {
        id: "media-tenant-b-chat",
        tenantId: TENANT_B,
        systemModule: "chat",
        folder: "communication",
        uploadedBy: "u-tenant-b",
      });

      const empTenantA = buildInjectedUserApp("/api/v1/media", mediaRouter, {
        userId: "u-tenant-a",
        tenantId: TENANT_A,
        roles: ["employee"],
      });

      const res = await invokeApp(empTenantA, "DELETE", "/api/v1/media/media-tenant-b-chat");
      expect(res.status).toBe(404);
      expect(res.body.code).toBeUndefined();
    });

    it("POS & NEG (P1-RBAC-012): resolveUserSecurityContext recognizes tenant_admin, workspace_admin, owner, hr_manager case-insensitively", async () => {
      mockPrisma.employee.findFirst.mockResolvedValue(null);

      for (const role of ["super_admin", "tenant_admin", "TENANT_ADMIN", "workspace_admin", "owner", "hr_manager", "HR_MANAGER", "admin", "hr_admin", "Workspace Admin"]) {
        const ctx = await resolveUserSecurityContext("u1", TENANT_A, [role], mockPrisma);
        expect(ctx.isTenantAdmin, `expected ${role} to be isTenantAdmin=true`).toBe(true);
      }

      for (const role of ["employee", "manager", "cashier", "recruiter"]) {
        const ctx = await resolveUserSecurityContext("u2", TENANT_A, [role], mockPrisma);
        expect(ctx.isTenantAdmin, `expected ${role} to be isTenantAdmin=false`).toBe(false);
      }
    });
  });
});
