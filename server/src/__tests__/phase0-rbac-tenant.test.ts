import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";

const { state, mockPrisma, mockRevokeAllSessions, mockInvalidateAuthCache } = vi.hoisted(() => {
  let activeUser: any = null;
  const settingStore = new Map<string, any>();

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    $queryRaw: vi.fn(async () => [{ "?column?": 1 }]),
    employee: {
      findFirst: vi.fn(async ({ where }: any) => {
        if (where?.userId === "u-emp") return { id: "emp-1", userId: "u-emp", email: "emp@acme.com", departmentId: "dept-1" };
        if (where?.userId === "u-peer") return { id: "emp-2", userId: "u-peer", email: "peer@acme.com", departmentId: "dept-1" };
        if (where?.userId === "u-mgr") return { id: "emp-mgr", userId: "u-mgr", email: "mgr@acme.com", departmentId: "dept-1" };
        return null;
      }),
      findMany: vi.fn(async (args: any) => {
        // Return strictly selected fields when select is used, or full fake PII if select is missing
        const fullRow: any = {
          id: "emp-1",
          employeeCode: "TSV007",
          firstName: "Sarah",
          lastName: "Connor",
          email: "sarah@acme.com",
          position: "Engineer",
          status: "active",
          departmentId: "dept-1",
          branchId: "br-1",
          designationId: "des-1",
          department: { id: "dept-1", name: "Engineering" },
          shiftRosters: [],
          attendance: [],
          // Sensitive PII fields that MUST be stripped by select allowlist:
          salary: 85000,
          bankAccount: "6383408443",
          bankIfsc: "ICIC0000009",
          pan: "ABCDE1234F",
          aadhaar: "123412341234",
          uan: "123456789102",
          esiNumber: "XXXXXX4455",
        };
        if (args?.select) {
          const out: any = {};
          for (const k of Object.keys(args.select)) {
            if (args.select[k]) out[k] = fullRow[k];
          }
          return [out];
        }
        return [fullRow];
      }),
      count: vi.fn(async () => 13),
      aggregate: vi.fn(async () => ({ _sum: { salary: 500000 }, _count: { id: 13 } })),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    department: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => [{ id: "dept-1", name: "Engineering", status: "active" }]),
      count: vi.fn(async () => 5),
      create: vi.fn(async ({ data }: any) => ({ id: "dept-new", ...data })),
    },
    branch: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => [{ id: "br-1", name: "HQ", status: "active" }]),
      count: vi.fn(async () => 2),
      delete: vi.fn(async () => ({ id: "br-1" })),
    },
    holiday: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => [{ id: "hol-1", name: "Christmas", status: "active" }]),
      count: vi.fn(async () => 1),
      create: vi.fn(async ({ data }: any) => ({ id: "hol-new", ...data })),
    },
    holidayType: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 0),
      create: vi.fn(async ({ data }: any) => ({ id: "ht-new", ...data })),
    },
    leaveRequest: {
      count: vi.fn(async () => 4),
    },
    expenseClaim: {
      count: vi.fn(async () => 2),
    },
    attendance: {
      findMany: vi.fn(async () => []),
    },
    payrollRun: {
      count: vi.fn(async () => 3),
      findFirst: vi.fn(async () => null),
    },
    companyDocument: {
      count: vi.fn(async () => 5),
    },
    storedDocument: {
      count: vi.fn(async () => 7),
    },
    // Intentionally omit `hrDocument` to prove GET /data-summary NEVER touches prisma.hrDocument!
    auditLog: {
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 0),
      create: vi.fn(async () => ({ id: "aud-1" })),
    },
    outboxEvent: {
      create: vi.fn(async () => ({ id: "out-1" })),
    },
    shiftDefinition: {
      findMany: vi.fn(async () => []),
      create: vi.fn(async ({ data }: any) => ({ id: "shift-1", ...data })),
    },
    shiftSwapRequest: {
      findUnique: vi.fn(async ({ where }: any) =>
        where?.id === "swap-1"
          ? {
              id: "swap-1",
              tenantId: "t1",
              requesterEmployeeId: "emp-1",
              targetEmployeeId: "emp-2",
              shiftDate: new Date("2026-12-25"),
              reason: "Family event",
              status: "pending_peer",
            }
          : null
      ),
      update: vi.fn(async ({ where, data }: any) => ({
        id: where.id,
        tenantId: "t1",
        requesterEmployeeId: "emp-1",
        targetEmployeeId: "emp-2",
        status: data.status,
      })),
    },
    platformSupportTicket: {
      count: vi.fn(async () => 1),
      findMany: vi.fn(async () => [{ id: "tic-1", tenantId: "t1", subject: "Secret Admin Ticket", messages: [] }]),
      findFirst: vi.fn(async ({ where }: any) =>
        where?.id === "tic-1" ? { id: "tic-1", tenantId: "t1", status: "open", subject: "Secret Admin Ticket", messages: [] } : null
      ),
      groupBy: vi.fn(async () => []),
    },
    platformTicketMessage: {
      create: vi.fn(async ({ data }: any) => ({ id: "msg-1", ...data })),
    },
    settingAudit: {
      count: vi.fn(async () => 1),
      findMany: vi.fn(async () => [
        { id: "sa-1", createdAt: new Date(), key: "email.smtp_host", oldValueMasked: "a", newValueMasked: "b", changedBy: "u-admin" },
      ]),
    },
    setting: {
      findFirst: vi.fn(async ({ where }: any) => {
        const k = `${where?.scope}:${where?.scopeId}:${where?.key}`;
        return settingStore.get(k) || null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        const prefix = `${where?.scope}:${where?.scopeId}:`;
        const rows: any[] = [];
        for (const [k, v] of settingStore.entries()) {
          if (k.startsWith(prefix)) rows.push(v);
        }
        return rows;
      }),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const keyObj = where?.scope_scopeId_key;
        const k = `${keyObj.scope}:${keyObj.scopeId}:${keyObj.key}`;
        const next = settingStore.has(k) ? { ...settingStore.get(k), ...update, key: keyObj.key } : { ...create };
        settingStore.set(k, next);
        return next;
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        const k = `${where?.scope}:${where?.scopeId}:${where?.key}`;
        const deleted = settingStore.delete(k) ? 1 : 0;
        return { count: deleted };
      }),
    },
    profile: {
      findFirst: vi.fn(async ({ where }: any) => {
        if (where?.userId === "u-fin" && where?.tenantId === "t1") {
          return {
            id: "prof-fin",
            userId: "u-fin",
            tenantId: "t1",
            fullName: "Finance Lead",
            email: "finance@acme.com",
            user: {
              id: "u-fin",
              email: "finance@acme.com",
              roles: [{ id: "ur-1", userId: "u-fin", tenantId: "t1", role: "manager" }],
            },
          };
        }
        return null;
      }),
      findMany: vi.fn(async () => [
        {
          id: "prof-fin",
          userId: "u-fin",
          tenantId: "t1",
          fullName: "Finance Lead",
          email: "finance@acme.com",
          user: {
            id: "u-fin",
            email: "finance@acme.com",
            roles: [{ id: "ur-1", userId: "u-fin", tenantId: "t1", role: "manager" }],
            employees: [{ id: "emp-fin", status: "active" }],
            workspaceRoleAssignments: [
              {
                roleId: "role-fin",
                role: { id: "role-fin", name: "Finance Manager", description: "Finance", isActive: true },
              },
            ],
          },
        },
      ]),
      update: vi.fn(async ({ data }: any) => data),
    },
    userRole: {
      deleteMany: vi.fn(async () => ({ count: 0 })),
      findFirst: vi.fn(async () => ({ id: "ur-1", userId: "u-fin", tenantId: "t1", role: "manager" })),
      create: vi.fn(async ({ data }: any) => data),
    },
    userRoleAssignment: {
      deleteMany: vi.fn(async () => ({ count: 0 })),
      findUnique: vi.fn(async () => ({
        userId: "u-fin",
        tenantId: "t1",
        roleId: "role-fin",
        role: { id: "role-fin", name: "Finance Manager", isActive: true },
      })),
      upsert: vi.fn(async ({ create }: any) => create),
    },
    subscriptionPlan: {
      findUnique: vi.fn(async ({ where }: any) =>
        where?.id === "plan-pro"
          ? {
              id: "plan-pro",
              name: "Pro Plan",
              pricingModel: "fixed",
              priceMonthly: 1000,
              priceAnnual: 10000,
              maxEmployees: 100,
              maxUsers: 100,
              storageLimitGb: 50,
            }
          : null
      ),
    },
    tenantSubscription: {
      findFirst: vi.fn(async () => ({
        id: "sub-1",
        tenantId: "t1",
        planId: "plan-starter",
        status: "active",
        billingCycle: "monthly",
        expiresAt: new Date(Date.now() + 86400_000),
      })),
      update: vi.fn(async ({ data }: any) => ({ id: "sub-1", ...data })),
    },
    billingInvoice: {
      count: vi.fn(async () => 1),
      findMany: vi.fn(async () => [{ id: "inv-1", invoiceNo: "SUB-INV-2026-0001", amount: 10000, status: "open" }]),
      findFirst: vi.fn(async () => ({ id: "inv-1", tenantId: "t1", invoiceNo: "SUB-INV-2026-0001", amount: 10000, status: "open" })),
      create: vi.fn(async ({ data }: any) => ({ id: "inv-new", ...data })),
      update: vi.fn(async ({ data }: any) => ({ id: "inv-1", ...data })),
    },
    biometricDevice: {
      findMany: vi.fn(async () => [{ id: "dev-1", deviceName: "Main Lobby", status: "online" }]),
      count: vi.fn(async () => 1),
    },
    tenant: {
      findUnique: vi.fn(async () => ({ id: "t1", name: "Acme Corp", slug: "acme", timezone: "Asia/Kolkata" })),
      update: vi.fn(async ({ data }: any) => ({ id: "t1", ...data })),
    },
    warehouse: {
      findFirst: vi.fn(async () => ({ id: "wh-1" })),
      update: vi.fn(async ({ data }: any) => ({ id: "wh-1", ...data })),
    },
    zoomMeeting: {
      findMany: vi.fn(async () => [
        {
          id: "zm-1",
          tenantId: "t1",
          topic: "Weekly HR Sync",
          startDate: new Date("2026-12-23"),
          startTime: "10:00",
          durationMinutes: 30,
          status: "scheduled",
          attendeeIds: ["emp-1"],
          hostName: "HR Admin",
          hostEmail: "hr@acme.com",
        },
      ]),
    },
    fileTeamMember: {
      findMany: vi.fn(async () => []),
    },
    mediaFile: {
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 0),
    },
    cashRegister: { count: vi.fn(async () => 0) },
    registerShift: { count: vi.fn(async () => 0) },
  };

  return {
    state: {
      setUser(u: any) {
        activeUser = u;
      },
      getUser() {
        return activeUser;
      },
      clearSettings() {
        settingStore.clear();
      },
      settingStore,
    },
    mockPrisma: dbOps,
    mockRevokeAllSessions: vi.fn(async () => {}),
    mockInvalidateAuthCache: vi.fn(),
  };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockPrisma }));
vi.mock("../middleware/auth", () => ({
  WORKSPACE_USER_ACCESS_GROUP: "user_access",
  buildWorkspaceUserDisabledKey: (userId: string) => `user_disabled:${userId}`,
  isWorkspaceUserDisabled: async (tenantId: string, userId: string) => {
    const row = state.settingStore.get(`TENANT:${tenantId}:user_disabled:${userId}`);
    return Boolean(row?.valueJson?.disabled);
  },
  invalidateAuthCache: mockInvalidateAuthCache,
  requireAuth: (req: any, res: any, next: any) => {
    const u = state.getUser();
    if (!u) return res.status(401).json({ error: "Unauthorized" });
    req.user = u;
    req.tenantId = u.tenantId;
    next();
  },
  requirePermission: () => (_req: any, _res: any, next: any) => next(),
  requireRole: (...roles: string[]) => (req: any, res: any, next: any) => {
    const u = req.user;
    if (!u || !u.roles?.some((r: string) => roles.includes(r))) {
      return res.status(403).json({ error: "Forbidden" });
    }
    next();
  },
  requireSuperAdmin: (req: any, res: any, next: any) => {
    if (req.user?.roles?.includes("super_admin")) return next();
    return res.status(403).json({ error: "Forbidden" });
  },
}));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../middleware/entitlements", () => ({
  requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
  checkTenantEntitlement: vi.fn(async () => ({ entitled: true })),
}));
vi.mock("../services/device-session.service", () => ({
  createDeviceSession: vi.fn(async () => ({ id: "sess-1" })),
  revokeAllSessions: mockRevokeAllSessions,
}));
vi.mock("../services/audit.service", () => ({
  AuditService: {
    log: vi.fn(async () => ({})),
    logMutation: vi.fn(async () => ({})),
  },
}));
vi.mock("../services/outbox.service", () => ({
  OutboxService: { createOutboxEvent: vi.fn(async () => ({})) },
}));
vi.mock("../services/integration-hub.service", () => ({
  SUPPORTED_CONNECTORS: {
    razorpay: { entitlementKey: "razorpay-gateway" },
    tally: { entitlementKey: "tally-importer" },
  },
  IntegrationHubService: {
    getConnectorConfig: vi.fn(async () => ({ status: "connected", config: { secretKey: "sec_123" } })),
    getConnectorsStatus: vi.fn(async () => []),
    disconnectConnector: vi.fn(async () => ({ status: "disconnected" })),
    verifyWebhookSignature: vi.fn(() => ({ valid: false, error: "Invalid webhook signature" })),
  },
}));
vi.mock("../services/files/certificate-folder.service", () => ({
  CertificateFolderService: {
    ensureCertificatesFolders: vi.fn(async () => ({})),
    isCertificatesSystemFolder: vi.fn(() => false),
  },
}));
vi.mock("../services/settings/settings.service", () => ({
  normalizeScopeId: (_scope: string, id: string | null) => id || "GLOBAL",
  encryptSecret: (s: string) => s,
  SettingsService: {
    getGroup: vi.fn(async () => ({ values: {}, sources: {} })),
    getGroupsBatch: vi.fn(async () => ({})),
  },
}));
vi.mock("../services/branding/branding-resolver.service", () => ({
  resolveBranding: vi.fn(async () => ({ appName: "MasterHRMS", locale: { defaultCurrency: "INR", currencySymbol: "₹" } })),
}));
vi.mock("../services/company-profile/company-profile.service", () => ({
  CompanyProfileService: { upsertProfile: vi.fn(async () => ({})) },
}));
vi.mock("../modules/activity-logs/activity-logs.service", () => ({
  ActivityLogsService: {
    listActivityLogs: vi.fn(async () => ({ items: [{ id: "act-1" }], pagination: { total: 1 } })),
  },
}));
vi.mock("../lib/allowed-actions", () => ({
  attachAllowedActions: (_entity: string, data: any) => data,
}));
vi.mock("../lib/data-scope", () => ({
  resolveUserSecurityContext: vi.fn(async () => ({ scope: "tenant" })),
  buildDataScopePrismaFilter: vi.fn(() => ({})),
}));

import { hasAdminPermissionGrant, isHrOrAdminUser } from "../middleware/hr-rbac.middleware";
import { shiftsRouter } from "../routes/shifts.routes";
import { workspaceRouter } from "../routes/workspace.routes";
import { integrationRouter } from "../routes/integration.routes";
import { platformSupportRouter } from "../routes/platform-support.routes";
import { activityLogsRouter } from "../modules/activity-logs/activity-logs.routes";
import { settingsRouter } from "../routes/settings.routes";
import { billingRouter, resolveAndValidateChangePlanDuration } from "../routes/billing.routes";
import { dashboardRouter } from "../routes/dashboard.routes";
import { biometricRouter } from "../routes/biometric.routes";
import { organizationRouter } from "../routes/organization.routes";
import { hrZoomMeetingsRouter } from "../routes/hr-zoom-meetings.routes";
import { FilesService } from "../services/files/files.service";
import {
  DIRECT_TENANT_MODELS,
  getModelClassification,
  validateTenantModelClassifications,
} from "../config/tenant-models.config";
import {
  sanitizeErrorMessage,
  sanitizeApiErrorPayload,
  apiErrorSanitizerMiddleware,
} from "../lib/sanitize-error";

async function reqJson(
  app: express.Express,
  method: string,
  path: string,
  body?: any
): Promise<{ status: number; body: any }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as any;
  const payload = body !== undefined ? JSON.stringify(body) : undefined;
  try {
    const res = await new Promise<{ status: number; text: string }>((resolve, reject) => {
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
        (r) => {
          let text = "";
          r.setEncoding("utf8");
          r.on("data", (chunk) => (text += chunk));
          r.on("end", () => resolve({ status: r.statusCode || 0, text }));
        }
      );
      req.on("error", reject);
      if (payload) req.write(payload);
      req.end();
    });
    let parsed: any = res.text;
    try {
      parsed = JSON.parse(res.text);
    } catch {
      // keep raw text
    }
    return { status: res.status, body: parsed };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

const PLAIN_EMPLOYEE = {
  userId: "u-emp",
  id: "u-emp",
  email: "emp@acme.com",
  tenantId: "t1",
  roles: ["employee"],
  workspaceRole: "Employee",
  permissions: [
    "hrm.dashboard.view",
    "hrm.attendance.view",
    "hrm.attendance.create",
    "hrm.attendance.clock_in",
    "hrm.attendance.clock_out",
    "hrm.shifts.view",
    "me.dashboard.view",
  ],
};

const TARGET_PEER_EMPLOYEE = {
  userId: "u-peer",
  id: "u-peer",
  email: "peer@acme.com",
  tenantId: "t1",
  roles: ["employee"],
  workspaceRole: "Employee",
  permissions: ["hrm.attendance.view", "hrm.shifts.view"],
};

const TENANT_ADMIN = {
  userId: "u-ta",
  id: "u-ta",
  email: "company@acme.com",
  tenantId: "t1",
  roles: ["tenant_admin", "workspace_admin"],
  workspaceRole: "Workspace Admin",
  permissions: ["*"],
};

const HR_ADMIN = {
  userId: "u-hr",
  id: "u-hr",
  email: "hr@acme.com",
  tenantId: "t1",
  roles: ["hr_admin", "hr_manager"],
  workspaceRole: "HR Manager",
  permissions: ["hrm.attendances.manage_all", "hrm.shifts.manage", "hrm.organization.manage"],
};

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(apiErrorSanitizerMiddleware);
  app.use("/api/shifts", shiftsRouter);
  app.use("/api/workspace", workspaceRouter);
  app.use("/api/integrations", integrationRouter);
  app.use("/api/support/platform", platformSupportRouter);
  app.use("/api/activity-logs", activityLogsRouter);
  app.use("/api/v1/settings", settingsRouter);
  app.use("/api/billing", billingRouter);
  app.use("/api/dashboard", dashboardRouter);
  app.use("/api/biometric", biometricRouter);
  app.use("/api/hr/organization", organizationRouter);
  app.use("/api/hr/zoom-meetings", hrZoomMeetingsRouter);
  return app;
}

describe("Phase 0 RBAC, Tenant Isolation, Billing & Error Sanitizer Regressions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.clearSettings();
    state.setUser(null);
  });

  // -------------------------------------------------------------------------
  // M-P0-01: HR RBAC prefix escalation & Shifts PII / Self-Swap fixes
  // -------------------------------------------------------------------------
  describe("M-P0-01: hr-rbac.middleware & shifts.routes", () => {
    it("blocks hrm.attendance.view / hrm.shifts.view from escalating into admin/manage permissions", () => {
      const empPerms = PLAIN_EMPLOYEE.permissions;
      expect(hasAdminPermissionGrant(empPerms, ["hrm.attendance"])).toBe(false);
      expect(hasAdminPermissionGrant(empPerms, ["hrm.shifts"])).toBe(false);
      expect(hasAdminPermissionGrant(empPerms, ["hrm.shifts.manage", "shifts.manage"])).toBe(false);
      expect(
        isHrOrAdminUser({ user: PLAIN_EMPLOYEE } as any, ["hrm.shifts", "hrm.attendance", "shifts.manage"])
      ).toBe(false);

      // Legitimate admin roles & explicit manage/write/wildcard permissions still pass
      expect(hasAdminPermissionGrant(["hrm.shifts.manage"], ["hrm.shifts.manage"])).toBe(true);
      expect(hasAdminPermissionGrant(["hrm.attendances.manage_all"], ["hrm.attendance"])).toBe(true);
      expect(hasAdminPermissionGrant(["hrm.attendance.write"], ["hrm.attendance"])).toBe(true);
      expect(hasAdminPermissionGrant(["hrm.*"], ["hrm.shifts.manage"])).toBe(true);
      expect(hasAdminPermissionGrant(["*"], ["hrm.shifts.manage"])).toBe(true);
      expect(isHrOrAdminUser({ user: HR_ADMIN } as any, ["hrm.shifts.manage"])).toBe(true);
      expect(isHrOrAdminUser({ user: TENANT_ADMIN } as any, ["hrm.shifts.manage"])).toBe(true);
    });

    it("returns 403 for plain employee on POST /api/shifts (never bypasses into 400 validation)", async () => {
      const app = createTestApp();
      state.setUser(PLAIN_EMPLOYEE);
      const res = await reqJson(app, "POST", "/api/shifts", { name: "" });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe("HR_ROLE_REQUIRED");
    });

    it("strips salary/bank/PAN/Aadhaar/UAN/ESI from GET /api/shifts/roster and scopes non-HR caller to self", async () => {
      const app = createTestApp();
      state.setUser(PLAIN_EMPLOYEE);
      const res = await reqJson(app, "GET", "/api/shifts/roster");
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBe(1);
      const row = res.body[0];
      expect(row.salary).toBeUndefined();
      expect(row.bankAccount).toBeUndefined();
      expect(row.bankIfsc).toBeUndefined();
      expect(row.pan).toBeUndefined();
      expect(row.aadhaar).toBeUndefined();
      expect(row.uan).toBeUndefined();
      expect(row.esiNumber).toBeUndefined();
      // Verify Prisma query scoped employee to caller's own ID
      const callArgs = mockPrisma.employee.findMany.mock.calls[0][0];
      expect(callArgs.where.id).toBe("emp-1");
    });

    it("forbids requester from peer-actioning their own outgoing shift swap, but allows target peer", async () => {
      const app = createTestApp();

      // Outgoing requester tries to self-decline/accept -> 403
      state.setUser(PLAIN_EMPLOYEE);
      const selfRes = await reqJson(app, "PUT", "/api/shifts/swaps/swap-1/peer-action", { action: "decline" });
      expect(selfRes.status).toBe(403);
      expect(selfRes.body.code).toBe("SELF_SWAP_PEER_ACTION_FORBIDDEN");

      // Even if requester also had manager role, self peer-action is forbidden
      state.setUser({ ...PLAIN_EMPLOYEE, roles: ["manager"] });
      const selfMgrRes = await reqJson(app, "PUT", "/api/shifts/swaps/swap-1/peer-action", { action: "accept" });
      expect(selfMgrRes.status).toBe(403);
      expect(selfMgrRes.body.code).toBe("SELF_SWAP_PEER_ACTION_FORBIDDEN");

      // Actual target peer succeeds
      state.setUser(TARGET_PEER_EMPLOYEE);
      const peerRes = await reqJson(app, "PUT", "/api/shifts/swaps/swap-1/peer-action", { action: "accept" });
      expect(peerRes.status).toBe(200);
      expect(peerRes.body.success).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  // M-P0-03: Tenant Admin RBAC Lockdown across all 8 routers
  // -------------------------------------------------------------------------
  describe("M-P0-03: Tenant Admin RBAC lockdown (403 for employee, 200 for tenant_admin)", () => {
    it("denies plain employee with 403 on all protected tenant-admin endpoints", async () => {
      const app = createTestApp();
      state.setUser(PLAIN_EMPLOYEE);

      const blockedProbes: Array<[string, string, any?]> = [
        ["POST", "/api/workspace/onboarding", { orgName: "Hacked Corp" }],
        ["GET", "/api/workspace/data-summary"],
        ["GET", "/api/workspace/data-export"],
        ["GET", "/api/workspace/billing/invoices"],
        ["GET", "/api/workspace/integrations/status"],
        ["GET", "/api/workspace/email-templates"],
        ["GET", "/api/integrations/status"],
        ["GET", "/api/integrations/razorpay/config"],
        ["POST", "/api/integrations/razorpay/disconnect", {}],
        ["GET", "/api/support/platform/tickets"],
        ["GET", "/api/support/platform/tickets/tic-1"],
        ["POST", "/api/support/platform/tickets/tic-1/messages", { message: "Spoofed tenant admin reply" }],
        ["GET", "/api/activity-logs"],
        ["GET", "/api/v1/settings/changes"],
        ["GET", "/api/v1/settings/system-health"],
        ["GET", "/api/billing/invoices"],
        ["GET", "/api/billing/invoices/inv-1/download"],
        ["POST", "/api/billing/change-plan", { planId: "plan-pro", billingCycle: "annual" }],
        ["POST", "/api/billing/retry/inv-1", {}],
        ["GET", "/api/dashboard/hrm-hub"],
        ["GET", "/api/dashboard/hrm"],
        ["GET", "/api/dashboard/tenant"],
        ["GET", "/api/biometric/devices"],
        ["GET", "/api/biometric/cloud-config"],
      ];

      for (const [method, url, body] of blockedProbes) {
        const res = await reqJson(app, method, url, body);
        expect(res.status, `Expected 403 on ${method} ${url}, got ${res.status}`).toBe(403);
      }
      // Ensure platform ticket message was NEVER written by plain employee
      expect(mockPrisma.platformTicketMessage.create).not.toHaveBeenCalled();
    });

    it("allows tenant_admin / workspace_admin on protected endpoints and preserves signed webhook + safe employee reads", async () => {
      const app = createTestApp();
      state.setUser(TENANT_ADMIN);

      expect((await reqJson(app, "POST", "/api/workspace/onboarding", { orgName: "Acme Corp" })).status).toBe(200);
      expect((await reqJson(app, "GET", "/api/integrations/status")).status).toBe(200);
      expect((await reqJson(app, "GET", "/api/support/platform/tickets")).status).toBe(200);
      expect((await reqJson(app, "GET", "/api/activity-logs")).status).toBe(200);
      expect((await reqJson(app, "GET", "/api/v1/settings/changes")).status).toBe(200);
      expect((await reqJson(app, "GET", "/api/dashboard/hrm-hub")).status).toBe(200);
      expect((await reqJson(app, "GET", "/api/biometric/devices")).status).toBe(200);
      expect((await reqJson(app, "GET", "/api/biometric/cloud-config")).status).toBe(200);

      // Inbound webhook is NOT blocked with 403 RBAC (reaches cryptographic signature check -> 401)
      state.setUser(PLAIN_EMPLOYEE);
      const webhookRes = await reqJson(app, "POST", "/api/integrations/razorpay/webhook", { event: "payment.captured" });
      expect(webhookRes.status).toBe(401);

      // Safe self-read endpoints remain accessible to employees for WorkspaceShell
      expect((await reqJson(app, "GET", "/api/workspace/holidays")).status).toBe(200);
      expect((await reqJson(app, "GET", "/api/v1/settings/effective")).status).toBe(200);
      expect((await reqJson(app, "GET", "/api/v1/settings/USER/user")).status).toBe(200);
    });
  });

  // -------------------------------------------------------------------------
  // M-P0-04: Organization master-data write lockdown
  // -------------------------------------------------------------------------
  describe("M-P0-04: organization.routes & master-data.blueprint", () => {
    it("blocks plain employee with 403 on all organization write/delete endpoints while preserving GET reads", async () => {
      const app = createTestApp();
      state.setUser(PLAIN_EMPLOYEE);

      // Must fail with 403 BEFORE holidayDateNormalizer validation ("Holiday title is required")!
      const holidayPost = await reqJson(app, "POST", "/api/hr/organization/holidays", { name: "" });
      expect(holidayPost.status).toBe(403);

      expect((await reqJson(app, "POST", "/api/hr/organization/departments", { name: "Rogue" })).status).toBe(403);
      expect((await reqJson(app, "DELETE", "/api/hr/organization/branches/br-1")).status).toBe(403);
      expect((await reqJson(app, "POST", "/api/hr/organization/branches/bulk-delete", { ids: ["br-1"] })).status).toBe(403);
      expect((await reqJson(app, "POST", "/api/hr/organization/holiday-types", { name: "Fake" })).status).toBe(403);
      expect((await reqJson(app, "POST", "/api/hr/organization/manager-change-request", { employeeId: "emp-1" })).status).toBe(403);

      // GET reads still work for employees
      expect((await reqJson(app, "GET", "/api/hr/organization/holidays")).status).toBe(200);
      expect((await reqJson(app, "GET", "/api/hr/organization/departments")).status).toBe(200);

      // HR Admin reaches holiday validation (400, not 403)
      state.setUser(HR_ADMIN);
      const hrHolidayPost = await reqJson(app, "POST", "/api/hr/organization/holidays", { name: "" });
      expect(hrHolidayPost.status).toBe(400);
    });
  });

  // -------------------------------------------------------------------------
  // M-P0-09: Files view=my isolation
  // -------------------------------------------------------------------------
  describe("M-P0-09: FilesService view=my folder scoping", () => {
    it("never includes blanket { isFolder: true, parentId } in view=my Prisma query", async () => {
      await FilesService.listFiles({
        tenantId: "t1",
        userId: "u-emp",
        userRoles: ["employee"],
        view: "my",
        parentId: null,
      });

      const findCall = mockPrisma.mediaFile.findMany.mock.calls[0][0];
      const serializedWhere = JSON.stringify(findCall.where);
      expect(serializedWhere).not.toContain('"isFolder":true,"parentId"');
      expect(serializedWhere).not.toContain('"ownerType":null');
      expect(serializedWhere).toContain('"ownerType":{"not":"SYSTEM"}');
      expect(serializedWhere).toContain('"ownerId":"u-emp"');
      expect(serializedWhere).toContain('"sharedWith":"u-emp"');
    });
  });

  // -------------------------------------------------------------------------
  // M-P0-17: Disable/Re-enable user without wiping Finance Manager role
  // -------------------------------------------------------------------------
  describe("M-P0-17: Workspace user disable/re-enable preserves RBAC role assignment", () => {
    it("sets durable disabled flag and revokes sessions WITHOUT calling userRoleAssignment.deleteMany()", async () => {
      const app = createTestApp();
      state.setUser(TENANT_ADMIN);

      // 1. Disable Finance Manager
      const disableRes = await reqJson(app, "PUT", "/api/workspace/users/u-fin", { loginStatus: "disabled" });
      expect(disableRes.status).toBe(200);
      expect(mockPrisma.userRoleAssignment.deleteMany).not.toHaveBeenCalled();
      expect(mockPrisma.userRole.deleteMany).not.toHaveBeenCalled();
      expect(mockRevokeAllSessions).toHaveBeenCalledWith("u-fin");

      // GET /users shows loginStatus: "disabled" while preserving assignedRole = Finance Manager
      const listWhileDisabled = await reqJson(app, "GET", "/api/workspace/users");
      expect(listWhileDisabled.status).toBe(200);
      expect(listWhileDisabled.body[0].loginStatus).toBe("disabled");
      expect(listWhileDisabled.body[0].assignedRole?.name).toBe("Finance Manager");

      // 2. Re-enable Finance Manager -> role intact, never demoted to employee
      const enableRes = await reqJson(app, "PUT", "/api/workspace/users/u-fin", { loginStatus: "enabled" });
      expect(enableRes.status).toBe(200);
      expect(mockPrisma.userRole.create).not.toHaveBeenCalled();

      const listAfterEnable = await reqJson(app, "GET", "/api/workspace/users");
      expect(listAfterEnable.status).toBe(200);
      expect(listAfterEnable.body[0].loginStatus).toBe("enabled");
      expect(listAfterEnable.body[0].assignedRole?.name).toBe("Finance Manager");
    });
  });

  // -------------------------------------------------------------------------
  // M-P0-18: Annual billing change-plan duration/billingCycle handling
  // -------------------------------------------------------------------------
  describe("M-P0-18: POST /api/billing/change-plan duration & billingCycle parity", () => {
    it("resolves both duration and billingCycle and rejects invalid or conflicting values", () => {
      expect(resolveAndValidateChangePlanDuration({ billingCycle: "annual" })).toEqual({ ok: true, durationKey: "1_year" });
      expect(resolveAndValidateChangePlanDuration({ duration: "1_year" })).toEqual({ ok: true, durationKey: "1_year" });
      expect(resolveAndValidateChangePlanDuration({ duration: "1_year", billingCycle: "annual" })).toEqual({
        ok: true,
        durationKey: "1_year",
      });
      expect(resolveAndValidateChangePlanDuration({ duration: "1_month", billingCycle: "annual" }).ok).toBe(false);
      expect(resolveAndValidateChangePlanDuration({ billingCycle: "weekly" }).ok).toBe(false);
    });

    it("bills annual plan (1_year) when tenant_admin or workspace_admin sends billingCycle: 'annual'", async () => {
      const app = createTestApp();
      state.setUser(TENANT_ADMIN);

      const res = await reqJson(app, "POST", "/api/billing/change-plan", {
        planId: "plan-pro",
        billingCycle: "annual",
      });
      expect(res.status).toBe(201);
      const createArgs = mockPrisma.billingInvoice.create.mock.calls[0][0];
      expect(createArgs.data.billingCycle).toBe("annual");
      expect(createArgs.data.amount).toBe(10000);

      // Also verify workspace_admin with canonical duration: "1_year" + billingCycle: "annual"
      state.setUser({
        ...TENANT_ADMIN,
        roles: ["workspace_admin"],
        workspaceRole: "Workspace Admin",
      });
      const wsRes = await reqJson(app, "POST", "/api/billing/change-plan", {
        planId: "plan-pro",
        duration: "1_year",
        billingCycle: "annual",
      });
      expect(wsRes.status).toBe(201);

      // Conflicting params return 400
      const conflictRes = await reqJson(app, "POST", "/api/billing/change-plan", {
        planId: "plan-pro",
        duration: "1_month",
        billingCycle: "annual",
      });
      expect(conflictRes.status).toBe(400);
      expect(conflictRes.body.code).toBe("CONFLICTING_BILLING_CYCLE");
    });
  });

  // -------------------------------------------------------------------------
  // M-P0-22: GET /api/workspace/data-summary uses valid Prisma models
  // -------------------------------------------------------------------------
  describe("M-P0-22: GET /api/workspace/data-summary", () => {
    it("returns 200 with combined CompanyDocument + StoredDocument count without touching prisma.hrDocument", async () => {
      const app = createTestApp();
      state.setUser(TENANT_ADMIN);

      const res = await reqJson(app, "GET", "/api/workspace/data-summary");
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.counts.employees).toBe(13);
      expect(res.body.counts.documents).toBe(12); // 5 CompanyDocument + 7 StoredDocument
    });
  });

  // -------------------------------------------------------------------------
  // M-P0-23: ZoomMeeting registered in tenant-models.config.ts
  // -------------------------------------------------------------------------
  describe("M-P0-23: ZoomMeeting tenant model classification & route", () => {
    it("classifies ZoomMeeting as DIRECT_TENANT with zero conflicts and serves GET /api/hr/zoom-meetings", async () => {
      expect(DIRECT_TENANT_MODELS.has("ZoomMeeting")).toBe(true);
      expect(getModelClassification("ZoomMeeting")).toBe("DIRECT_TENANT");
      expect(validateTenantModelClassifications()).toEqual({ valid: true, conflicts: [] });

      const app = createTestApp();
      state.setUser(HR_ADMIN);
      const res = await reqJson(app, "GET", "/api/hr/zoom-meetings");
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body[0].topic).toBe("Weekly HR Sync");
    });
  });

  // -------------------------------------------------------------------------
  // Global API Error Sanitizer
  // -------------------------------------------------------------------------
  describe("Global API Error Sanitizer", () => {
    it("strips Prisma invocation frames and Windows/POSIX filesystem paths while preserving clean errors", async () => {
      const prismaLeak =
        "Invalid `prisma.employee.create()` invocation in\nC:\\Users\\TSV Global Solutions\\Documents\\hrms\\server\\src\\services\\employee.service.ts:416:33\nArgument `email` is missing.";
      const sanitizedPrisma = sanitizeErrorMessage(prismaLeak, 400);
      expect(sanitizedPrisma).not.toContain("C:\\Users");
      expect(sanitizedPrisma).not.toContain("prisma.");
      expect(sanitizedPrisma).not.toContain("employee.service.ts");

      const txTimeoutLeak =
        "Transaction API error: Transaction already closed: A query cannot be executed on an expired transaction. at C:\\Users\\TSV Global Solutions\\Documents\\hrms\\server\\src\\services\\outbox.service.ts:36:33";
      expect(sanitizeErrorMessage(txTimeoutLeak, 400)).toBe(
        "The request took too long to complete. Please try again."
      );

      const posixPathLeak = "Failed reading /Users/admin/hrms/server/src/routes/foo.ts:12:4";
      expect(sanitizeErrorMessage(posixPathLeak, 500)).not.toContain("/Users/");

      // Clean validation message is preserved verbatim
      expect(sanitizeErrorMessage("Holiday title is required", 400)).toBe("Holiday title is required");

      // Middleware intercepts res.status(500).json({ error: ... }) cleanly
      const app = express();
      app.use(apiErrorSanitizerMiddleware);
      app.get("/boom", (_req, res) => {
        return res.status(500).json({
          error: "PrismaClientValidationError: Invalid `prisma.pip.create()` in C:\\Users\\dev\\server\\src\\services\\performance.service.ts:148:12",
          stack: "Error: boom\n    at C:\\Users\\dev\\index.ts:1:1",
        });
      });
      const boomRes = await reqJson(app, "GET", "/boom");
      expect(boomRes.status).toBe(500);
      expect(boomRes.body.error).not.toContain("C:\\Users");
      expect(boomRes.body.error).not.toContain("PrismaClient");
      expect(boomRes.body.stack).toBeUndefined();

      // Sanitize helper directly on object payload
      const cleanPayload = sanitizeApiErrorPayload({ error: "Plan not found." }, 404) as any;
      expect(cleanPayload.error).toBe("Plan not found.");
    });
  });
});
