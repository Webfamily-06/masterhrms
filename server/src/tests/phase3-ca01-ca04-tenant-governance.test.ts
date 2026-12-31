import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import fs from "fs";
import path from "path";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-phase3-ca01-ca04";
process.env.SETTINGS_ENCRYPTION_KEY =
  process.env.SETTINGS_ENCRYPTION_KEY ||
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const {
  mockState,
  mockDb,
  mockSettingsStore,
  mockAuditLogs,
  mockInvalidateAuthCache,
  mockRevokeAllSessions,
  mockCreateTransport,
  mockLeaveDecide,
} = vi.hoisted(() => {
  const settingsStore = new Map<string, any>();
  const auditLogs: any[] = [];
  const state = {
    authUser: null as any,
    blockIpBanned: false,
    failDashboardDb: false,
    failSettingWrite: false,
    disabledUsers: new Set<string>(),
    storageUsedBytes: BigInt(2 * 1024 * 1024 * 1024), // 2 GiB
    leaveRequests: [] as any[],
    profiles: [] as any[],
    users: new Map<string, any>(),
    roles: new Map<string, any>(),
    roleAssignments: [] as any[],
    userRoles: [] as any[],
    loginHistories: [] as any[],
    deviceSessions: [] as any[],
    tenants: new Map<string, any>(),
    companyProfiles: new Map<string, any>(),
    transactionCalls: 0,
    deletedOverridesCalls: 0,
    deletedSettingsCalls: 0,
    lastLoginHistoryFindManyArgs: null as any,
    lastProfileFindManyArgs: null as any,
  };

  function settingKey(scope: string, scopeId: string | null, group: string, key: string) {
    return `${scope}::${scopeId ?? "NULL"}::${group}::${key}`;
  }

  const db: any = {
    $transaction: vi.fn(async (fn: any) => {
      state.transactionCalls++;
      return fn(db);
    }),
    tenant: {
      findUnique: vi.fn(async ({ where }: any) => {
        if (state.failDashboardDb) throw new Error("Simulated DB outage");
        return state.tenants.get(where?.id) || null;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const cur = state.tenants.get(where.id) || { id: where.id };
        const next = { ...cur, ...data };
        state.tenants.set(where.id, next);
        return next;
      }),
    },
    user: {
      findUnique: vi.fn(async ({ where }: any) => {
        if (where?.id) return state.users.get(where.id) || null;
        if (where?.email) {
          for (const u of state.users.values()) {
            if (u.email === where.email) return u;
          }
        }
        return null;
      }),
      create: vi.fn(async ({ data }: any) => {
        const id = `u-${state.users.size + 100}`;
        const rec = {
          id,
          email: data.email,
          passwordHash: data.passwordHash,
          permissionVersion: 1,
          profile: data.profile?.create ? { id: `p-${id}`, userId: id, ...data.profile.create } : null,
          roles: data.roles?.create ? [data.roles.create] : [],
          createdAt: new Date(),
        };
        state.users.set(id, rec);
        if (rec.profile) state.profiles.push({ ...rec.profile, user: rec });
        return rec;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const cur = state.users.get(where.id) || { id: where.id, permissionVersion: 1 };
        const nextVersion =
          data?.permissionVersion?.increment !== undefined
            ? (cur.permissionVersion || 1) + data.permissionVersion.increment
            : cur.permissionVersion || 1;
        const next = { ...cur, ...data, permissionVersion: nextVersion };
        state.users.set(where.id, next);
        return next;
      }),
      updateMany: vi.fn(async () => ({ count: 1 })),
      delete: vi.fn(async ({ where }: any) => {
        state.users.delete(where.id);
        return { id: where.id };
      }),
    },
    profile: {
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          state.profiles.find(
            (p) =>
              (!where?.userId || p.userId === where.userId) &&
              (!where?.tenantId || p.tenantId === where.tenantId)
          ) || null
        );
      }),
      findUnique: vi.fn(async ({ where }: any) => {
        return state.profiles.find((p) => p.userId === where?.userId) || null;
      }),
      findMany: vi.fn(async (args: any) => {
        state.lastProfileFindManyArgs = args;
        return state.profiles.filter((p) => {
          if (args?.where?.tenantId && p.tenantId !== args.where.tenantId) return false;
          if (args?.where?.userId?.in && !args.where.userId.in.includes(p.userId)) return false;
          return true;
        });
      }),
      count: vi.fn(async ({ where }: any) => {
        return state.profiles.filter((p) => !where?.userId || p.userId === where.userId).length;
      }),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const idx = state.profiles.findIndex((p) => p.userId === where.userId);
        if (idx >= 0) {
          state.profiles[idx] = { ...state.profiles[idx], ...update };
          return state.profiles[idx];
        }
        const rec = { id: `p-${state.profiles.length + 1}`, ...create };
        state.profiles.push(rec);
        return rec;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = state.profiles.findIndex((p) => p.id === where.id || p.userId === where.userId);
        if (idx >= 0) {
          state.profiles[idx] = { ...state.profiles[idx], ...data };
          return state.profiles[idx];
        }
        return { id: where.id, ...data };
      }),
      delete: vi.fn(async ({ where }: any) => {
        state.profiles = state.profiles.filter((p) => p.id !== where.id);
        return { id: where.id };
      }),
    },
    employee: {
      count: vi.fn(async () => 12),
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => [
        {
          id: "emp-1",
          firstName: "Asha",
          lastName: "Rao",
          employeeCode: "EMP-001",
          status: "active",
          employmentType: "full_time",
          departmentId: "d-1",
          department: { id: "d-1", name: "Engineering" },
          designation: { id: "des-1", name: "Lead" },
        },
      ]),
      aggregate: vi.fn(async () => ({ _sum: { salary: 120000 } })),
      updateMany: vi.fn(async () => ({ count: 0 })),
      update: vi.fn(async () => ({})),
    },
    department: {
      count: vi.fn(async () => 3),
      findMany: vi.fn(async () => [{ id: "d-1", name: "Engineering" }]),
    },
    branch: {
      findMany: vi.fn(async () => []),
    },
    designation: {
      findMany: vi.fn(async () => []),
    },
    leaveType: {
      findMany: vi.fn(async () => []),
    },
    attendance: {
      findMany: vi.fn(async () => []),
    },
    leaveRequest: {
      findMany: vi.fn(async () => state.leaveRequests),
    },
    jobPosting: {
      findMany: vi.fn(async () => []),
    },
    trainingCourse: {
      findMany: vi.fn(async () => []),
    },
    payrollRun: {
      findMany: vi.fn(async () => []),
    },
    holiday: {
      findMany: vi.fn(async () => []),
    },
    meeting: {
      findMany: vi.fn(async () => []),
    },
    userRole: {
      count: vi.fn(async () => 5),
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          state.userRoles.find(
            (r) =>
              (!where?.userId || r.userId === where.userId) &&
              (!where?.tenantId || r.tenantId === where.tenantId)
          ) || null
        );
      }),
      findMany: vi.fn(async ({ where }: any) => {
        return state.userRoles.filter((r) => {
          if (where?.tenantId && r.tenantId !== where.tenantId) return false;
          if (where?.userId?.not && r.userId === where.userId.not) return false;
          if (typeof where?.userId === "string" && r.userId !== where.userId) return false;
          return true;
        });
      }),
      create: vi.fn(async ({ data }: any) => {
        state.userRoles.push(data);
        return data;
      }),
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    workspaceRole: {
      count: vi.fn(async () => 4),
      findFirst: vi.fn(async ({ where }: any) => {
        for (const r of state.roles.values()) {
          if (where?.id && r.id !== where.id) continue;
          if (where?.tenantId && r.tenantId !== where.tenantId) continue;
          return r;
        }
        return null;
      }),
      findUnique: vi.fn(async ({ where }: any) => {
        if (where?.tenantId_name) {
          for (const r of state.roles.values()) {
            if (r.tenantId === where.tenantId_name.tenantId && r.name === where.tenantId_name.name) {
              return r;
            }
          }
        }
        return null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        return Array.from(state.roles.values()).filter(
          (r) => !where?.tenantId || r.tenantId === where.tenantId
        );
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `role-${state.roles.size + 10}`, permissions: [], ...data };
        state.roles.set(rec.id, rec);
        return rec;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const cur = state.roles.get(where.id) || { id: where.id };
        const next = { ...cur, ...data };
        state.roles.set(where.id, next);
        return next;
      }),
    },
    userRoleAssignment: {
      findUnique: vi.fn(async ({ where }: any) => {
        const k = where?.userId_tenantId;
        if (!k) return null;
        return (
          state.roleAssignments.find((a) => a.userId === k.userId && a.tenantId === k.tenantId) || null
        );
      }),
      findMany: vi.fn(async ({ where }: any) => {
        return state.roleAssignments.filter((a) => {
          if (where?.tenantId && a.tenantId !== where.tenantId) return false;
          if (where?.roleId && a.roleId !== where.roleId) return false;
          if (where?.userId?.not && a.userId === where.userId.not) return false;
          return true;
        });
      }),
      create: vi.fn(async ({ data }: any) => {
        state.roleAssignments.push(data);
        return data;
      }),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const k = where.userId_tenantId;
        const idx = state.roleAssignments.findIndex(
          (a) => a.userId === k.userId && a.tenantId === k.tenantId
        );
        if (idx >= 0) {
          state.roleAssignments[idx] = { ...state.roleAssignments[idx], ...update };
          return state.roleAssignments[idx];
        }
        state.roleAssignments.push(create);
        return create;
      }),
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    rolePermission: {
      deleteMany: vi.fn(async () => ({ count: 1 })),
      createMany: vi.fn(async () => ({ count: 1 })),
    },
    permission: {
      findMany: vi.fn(async ({ where }: any) => {
        const codes: string[] = where?.code?.in || [];
        return codes.map((c, idx) => ({ id: `perm-${idx + 1}`, code: c, module: c.split(".")[0], resource: c.split(".")[1] || "general", action: c.split(".")[2] || "view" }));
      }),
    },
    userPermissionOverride: {
      findMany: vi.fn(async () => []),
      deleteMany: vi.fn(async () => {
        state.deletedOverridesCalls++;
        return { count: 1 };
      }),
    },
    tenantSubscription: {
      findFirst: vi.fn(async () => ({
        planType: "Enterprise",
        status: "active",
        billingCycle: "annual",
        storageLimitGb: 10,
        employeeLimit: 100,
      })),
    },
    tenantAddon: {
      findMany: vi.fn(async () => []),
    },
    tenantModule: {
      findMany: vi.fn(async () => []),
    },
    settingAudit: {
      findMany: vi.fn(async () => []),
    },
    auditLog: {
      findMany: vi.fn(async () => []),
      create: vi.fn(async ({ data }: any) => {
        auditLogs.push(data);
        return { id: `al-${auditLogs.length}`, ...data };
      }),
    },
    storageUsage: {
      aggregate: vi.fn(async () => ({
        _sum: { usedBytes: state.storageUsedBytes },
        _count: { id: 1 },
      })),
    },
    tenantUsage: {
      findUnique: vi.fn(async () => null),
    },
    storedDocument: {
      aggregate: vi.fn(async () => ({ _sum: { sizeBytes: null }, _count: { id: 0 } })),
    },
    loginHistory: {
      findMany: vi.fn(async (args: any) => {
        state.lastLoginHistoryFindManyArgs = args;
        return state.loginHistories;
      }),
    },
    deviceSession: {
      findMany: vi.fn(async () => state.deviceSessions),
    },
    companyProfile: {
      findUnique: vi.fn(async ({ where }: any) => state.companyProfiles.get(where?.tenantId) || null),
    },
    gSTRegistration: {
      findFirst: vi.fn(async () => null),
      create: vi.fn(async () => ({ id: "gst-1" })),
      update: vi.fn(async () => ({ id: "gst-1" })),
    },
    cmsPage: {
      findUnique: vi.fn(async () => null),
      upsert: vi.fn(async () => ({ id: "cms-1" })),
    },
    setting: {
      findUnique: vi.fn(async ({ where }: any) => {
        if (where?.scope_scopeId_key) {
          const { scope, scopeId, key } = where.scope_scopeId_key;
          for (const rec of settingsStore.values()) {
            if (rec.scope === scope && (rec.scopeId ?? null) === (scopeId ?? null) && rec.key === key) {
              return rec;
            }
          }
        }
        return null;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        for (const rec of settingsStore.values()) {
          if (where?.scope !== undefined && rec.scope !== where.scope) continue;
          if (where?.scopeId !== undefined && (rec.scopeId ?? null) !== (where.scopeId ?? null)) continue;
          if (where?.group !== undefined && rec.group !== where.group) continue;
          if (where?.key !== undefined && rec.key !== where.key) continue;
          return rec;
        }
        return null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        const out: any[] = [];
        for (const rec of settingsStore.values()) {
          if (where?.scope !== undefined && rec.scope !== where.scope) continue;
          if (where?.scopeId !== undefined && (rec.scopeId ?? null) !== (where.scopeId ?? null)) continue;
          if (where?.group !== undefined && rec.group !== where.group) continue;
          if (where?.key?.startsWith && !String(rec.key || "").startsWith(where.key.startsWith)) continue;
          out.push(rec);
        }
        return out;
      }),
      create: vi.fn(async ({ data }: any) => {
        if (state.failSettingWrite) throw new Error("Simulated Setting DB write error");
        const rec = { id: `set-${settingsStore.size + 1}`, ...data, scopeId: data.scopeId ?? null };
        settingsStore.set(settingKey(rec.scope, rec.scopeId, rec.group || "", rec.key), rec);
        return rec;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        if (state.failSettingWrite) throw new Error("Simulated Setting DB write error");
        for (const [k, rec] of settingsStore.entries()) {
          if (rec.id === where.id) {
            const next = { ...rec, ...data };
            settingsStore.set(k, next);
            return next;
          }
        }
        throw new Error("Setting not found");
      }),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        if (state.failSettingWrite) throw new Error("Simulated Setting DB write error");
        const { scope, scopeId, key } = where.scope_scopeId_key;
        for (const [k, rec] of settingsStore.entries()) {
          if (rec.scope === scope && (rec.scopeId ?? null) === (scopeId ?? null) && rec.key === key) {
            const next = { ...rec, ...update };
            settingsStore.set(k, next);
            return next;
          }
        }
        const created = { id: `set-${settingsStore.size + 1}`, ...create, scopeId: create.scopeId ?? null };
        settingsStore.set(settingKey(created.scope, created.scopeId, created.group || "", created.key), created);
        return created;
      }),
      deleteMany: vi.fn(async () => {
        state.deletedSettingsCalls++;
        return { count: 1 };
      }),
    },
  };

  return {
    mockState: state,
    mockDb: db,
    mockSettingsStore: settingsStore,
    mockAuditLogs: auditLogs,
    mockInvalidateAuthCache: vi.fn(),
    mockRevokeAllSessions: vi.fn(async () => undefined),
    mockCreateTransport: vi.fn(() => ({ sendMail: vi.fn(async () => ({ messageId: "ok-1" })) })),
    mockLeaveDecide: vi.fn(async () => ({ id: "lr-1", status: "approved" })),
  };
});

vi.mock("../prisma", () => ({
  prisma: mockDb,
  rawPrisma: mockDb,
}));

vi.mock("nodemailer", () => ({
  default: { createTransport: mockCreateTransport },
  createTransport: mockCreateTransport,
}));

vi.mock("../middleware/auth", async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    requireAuth: (req: any, res: any, next: any) => {
      if (!mockState.authUser) return res.status(401).json({ error: "Unauthorized" });
      req.user = { ...mockState.authUser };
      next();
    },
    invalidateAuthCache: mockInvalidateAuthCache,
    WORKSPACE_USER_ACCESS_GROUP: "user_access",
    buildWorkspaceUserDisabledKey: (userId: string) => `user_disabled:${userId}`,
    isWorkspaceUserDisabled: vi.fn(async (tenantId: string, userId: string) => {
      if (mockState.disabledUsers.has(`${tenantId}:${userId}`)) return true;
      for (const rec of mockSettingsStore.values()) {
        if (
          rec.scope === "TENANT" &&
          rec.scopeId === tenantId &&
          rec.group === "user_access" &&
          rec.key === `user_disabled:${userId}` &&
          (rec.valueJson === true || rec.valueJson?.disabled === true)
        ) {
          return true;
        }
      }
      return false;
    }),
    markWorkspaceUserDisabled: vi.fn(async (tenantId: string, userId: string, disabled = true) => {
      if (disabled) mockState.disabledUsers.add(`${tenantId}:${userId}`);
      else mockState.disabledUsers.delete(`${tenantId}:${userId}`);
    }),
  };
});

vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, res: any, next: any) => {
    if (mockState.blockIpBanned) {
      return res.status(403).json({
        error: "Access Denied: Your IP address is blocked by workspace security firewall.",
        code: "IP_BANNED",
      });
    }
    if (!req.user?.tenantId) {
      return res.status(403).json({ error: "Forbidden: Missing tenant context." });
    }
    next();
  },
}));

vi.mock("../services/audit.service", () => ({
  AuditService: {
    logMutation: vi.fn(async (entry: any) => {
      mockAuditLogs.push(entry);
      return entry;
    }),
  },
}));

vi.mock("../services/device-session.service", () => ({
  createDeviceSession: vi.fn(async () => ({ sessionId: "sess-test-1", refreshToken: "ref-1" })),
  revokeSession: vi.fn(async () => undefined),
  revokeAllSessions: mockRevokeAllSessions,
}));

vi.mock("../services/leave.service", () => ({
  LeaveService: {
    decideApplication: mockLeaveDecide,
  },
}));

vi.mock("../services/branding/branding-resolver.service", () => ({
  resolveBranding: vi.fn(async () => ({
    appName: "Acme Workspace",
    primaryColor: "#2563EB",
    logoLightUrl: "/logo.webp",
    logoDarkUrl: "/white-logo.webp",
    faviconUrl: "/favicon.webp",
    footerText: "© 2026 Acme",
    supportEmail: "support@acme.test",
    locale: { timezone: "Asia/Kolkata", defaultCurrency: "INR", currencySymbol: "₹", dateFormat: "DD/MM/YYYY", timeFormat: "12h" },
    version: 1,
  })),
  resolveBrandingContext: vi.fn(() => ({ scope: "TENANT", tenantId: "t-1", context: "TENANT_APP" })),
}));

vi.mock("../services/tenant-lifecycle-sync.service", () => ({
  invalidateTenantCaches: vi.fn(),
}));

vi.mock("../services/company-profile/company-profile.service", async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    CompanyProfileService: {
      getProfile: vi.fn(async (tenantId: string) => ({
        id: `cp-${tenantId}`,
        tenantId,
        legalName: "Acme Pvt Ltd",
        email: "legal@acme.test",
        gstRegistrations: [],
      })),
      upsertProfile: vi.fn(async (tenantId: string, body: any) => ({
        id: `cp-${tenantId}`,
        tenantId,
        legalName: body.legalName || "Acme Pvt Ltd",
        email: body.email || "legal@acme.test",
      })),
      upsertGstRegistration: vi.fn(async () => ({ id: "gst-1" })),
      resolveTenantCompanyIdentity: vi.fn(async () => ({ legalName: "Acme Pvt Ltd" })),
    },
  };
});

vi.mock("../services/supergroups.service", () => ({
  SupergroupsService: {
    getBuilderOptions: vi.fn(async () => ({ departments: [], branches: [], designations: [], roles: [], workflows: [], lmsCourses: [], assetKits: [], employmentTypes: [], statuses: [], workModes: [], employees: [] })),
    listSupergroups: vi.fn(async () => ({ supergroups: [], summary: {} })),
  },
  SCIM_SCHEMA_ERROR: "urn:ietf:params:scim:api:messages:2.0:Error",
  SCIM_SCHEMA_SPC: "urn:ietf:params:scim:schemas:core:2.0:ServiceProviderConfig",
  SCIM_SCHEMA_USER: "urn:ietf:params:scim:schemas:core:2.0:User",
  SCIM_SCHEMA_ENTERPRISE_USER: "urn:ietf:params:scim:schemas:extension:enterprise:2.0:User",
  SCIM_SCHEMA_GROUP: "urn:ietf:params:scim:schemas:core:2.0:Group",
  OUTBOUND_SAAS_PROVIDERS: ["slack"],
  VALID_IMPLICIT_ROLES: ["manager"],
}));

vi.mock("../lib/password-worker-pool", () => ({
  hashPasswordQueued: vi.fn(async (pw: string) => `hashed::${pw}`),
}));

vi.mock("../lib/email", () => ({
  sendSubscriptionLifecycleEmail: vi.fn(async () => ({ success: true })),
  sendEmailVerificationEmail: vi.fn(async () => ({ success: true, messageId: "m-1" })),
}));

vi.mock("../services/whatsapp-template.service", () => ({
  WhatsAppTemplateService: { dispatchEventTemplate: vi.fn(async () => ({ ok: true })) },
}));

vi.mock("../socket", () => ({
  broadcastToUser: vi.fn(),
  broadcastToTenant: vi.fn(),
  broadcastToAll: vi.fn(),
  broadcastToPlatform: vi.fn(),
}));

vi.mock("../lib/retail-roles-sync", () => ({
  ensureTenantRetailRoles: vi.fn(async () => ({ syncedRoles: [] })),
}));

vi.mock("../lib/hrm-permissions-catalog", () => ({
  ensureHrmPermissionsSeeded: vi.fn(async () => undefined),
  HR_DEFAULT_PERMISSION_CODES: [],
  syncHrRoleDefaultPermissions: vi.fn(async () => ({ updatedRoles: [], permissionsAssigned: 0 })),
}));

vi.mock("../services/core-modules.service", () => ({
  resolveTenantCoreModules: vi.fn(async () => []),
}));

vi.mock("../services/media/media.service", () => ({
  getUploadsRoot: () => path.join(process.cwd(), ".tmp-test-uploads-ca01"),
}));

import { HR_ADMIN_ROLE_TOKENS, isHrOrAdminUser } from "../middleware/hr-rbac.middleware";
import {
  isWorkspaceAdminActor,
  isPermissionExplicitlyDenied,
  requireWorkspaceAdminRoleGuard,
} from "../middleware/domain-rbac.middleware";
import { dashboardRouter } from "../routes/dashboard.routes";
import { hrDashboardRouter } from "../routes/hr-dashboard.routes";
import { tenantOnboardingRouter } from "../routes/tenant-onboarding.routes";
import { workspaceBootstrapRouter } from "../routes/workspace-bootstrap.routes";
import { companyProfileRouter } from "../routes/company-profile.routes";
import { workspaceRouter } from "../routes/workspace.routes";
import { supergroupsRouter } from "../routes/supergroups-scim.routes";
import {
  issueAndDispatchTenantInvitation,
  saveTenantOnboardingState,
  getTenantOnboardingState,
  issuePasswordSetupToken,
} from "../services/tenant-onboarding.service";

function buildApp() {
  const app = express();
  app.use(express.json({ limit: "5mb" }));
  app.use("/api/dashboard", dashboardRouter);
  app.use("/api/hr/dashboard", hrDashboardRouter);
  app.use("/api/onboarding", tenantOnboardingRouter);
  app.use("/api/v1/workspace/bootstrap", workspaceBootstrapRouter);
  app.use("/api/v1/company-profile", companyProfileRouter);
  app.use("/api/workspace", workspaceRouter);
  app.use("/api/v1/supergroups", supergroupsRouter);
  return app;
}

describe("Phase 3 — Cluster A (CA-01 to CA-04 + CA-06/CA-09): Tenant Admin Governance & Security", () => {
  const TENANT_ID = "tenant-ca-01";
  const ADMIN_ID = "u-admin-1";
  const TARGET_ID = "u-target-2";

  beforeEach(() => {
    vi.clearAllMocks();
    mockSettingsStore.clear();
    mockAuditLogs.length = 0;
    mockState.authUser = null;
    mockState.blockIpBanned = false;
    mockState.failDashboardDb = false;
    mockState.failSettingWrite = false;
    mockState.disabledUsers.clear();
    mockState.storageUsedBytes = BigInt(2 * 1024 * 1024 * 1024);
    mockState.leaveRequests = [];
    mockState.profiles = [];
    mockState.users.clear();
    mockState.roles.clear();
    mockState.roleAssignments = [];
    mockState.userRoles = [];
    mockState.loginHistories = [];
    mockState.deviceSessions = [];
    mockState.tenants.clear();
    mockState.companyProfiles.clear();
    mockState.transactionCalls = 0;
    mockState.deletedOverridesCalls = 0;
    mockState.deletedSettingsCalls = 0;
    mockState.lastLoginHistoryFindManyArgs = null;
    mockState.lastProfileFindManyArgs = null;

    mockState.tenants.set(TENANT_ID, {
      id: TENANT_ID,
      name: "Acme Corp",
      slug: "acme",
      timezone: "Asia/Kolkata",
      currency: "INR",
      isOnboarded: false,
      createdAt: new Date(),
    });

    const adminUser = {
      id: ADMIN_ID,
      email: "admin@acme.test",
      permissionVersion: 1,
      roles: [{ tenantId: TENANT_ID, role: "tenant_admin" }],
      workspaceRoleAssignments: [
        { role: { id: "role-ws-admin", name: "Workspace Admin", isActive: true, permissions: [] } },
      ],
      employees: [],
    };
    const targetUser = {
      id: TARGET_ID,
      email: "staff@acme.test",
      permissionVersion: 1,
      roles: [{ tenantId: TENANT_ID, role: "employee" }],
      workspaceRoleAssignments: [
        { role: { id: "role-emp", name: "Employee", isActive: true, permissions: [] } },
      ],
      employees: [],
    };
    mockState.users.set(ADMIN_ID, adminUser);
    mockState.users.set(TARGET_ID, targetUser);
    mockState.profiles.push(
      { id: "p-admin", userId: ADMIN_ID, tenantId: TENANT_ID, fullName: "Admin User", email: "admin@acme.test", user: adminUser },
      { id: "p-target", userId: TARGET_ID, tenantId: TENANT_ID, fullName: "Staff User", email: "staff@acme.test", user: targetUser }
    );
    mockState.userRoles.push(
      { userId: ADMIN_ID, tenantId: TENANT_ID, role: "tenant_admin" },
      { userId: TARGET_ID, tenantId: TENANT_ID, role: "employee" }
    );
    mockState.roleAssignments.push(
      { userId: ADMIN_ID, tenantId: TENANT_ID, roleId: "role-ws-admin", role: { id: "role-ws-admin", name: "Workspace Admin", isActive: true } },
      { userId: TARGET_ID, tenantId: TENANT_ID, roleId: "role-emp", role: { id: "role-emp", name: "Employee", isActive: true } }
    );
    mockState.roles.set("role-custom", {
      id: "role-custom",
      tenantId: TENANT_ID,
      name: "HR Specialist",
      description: "HR ops",
      isActive: true,
      isSystem: false,
      templateKey: "hr_specialist",
      permissionScopes: { "hrm.employees.view": "department" },
      permissions: [{ permissionId: "perm-1", permission: { code: "hrm.employees.view" } }],
      _count: { userAssignments: 0, permissions: 1 },
      userAssignments: [],
    });
    mockState.roles.set("role-super-reserved", {
      id: "role-super-reserved",
      tenantId: TENANT_ID,
      name: "Super Admin",
      description: "Reserved",
      isActive: true,
      isSystem: true,
      permissions: [],
      _count: { userAssignments: 0, permissions: 0 },
      userAssignments: [],
    });
  });

  // =========================================================================
  // 1. P3-CA01-001: Role Aliases & Explicit DENY Override Precedence
  // =========================================================================
  describe("P3-CA01-001: company_admin/administrator aliases & explicit DENY precedence", () => {
    it("recognizes company_admin, companyadmin, and administrator in HR_ADMIN_ROLE_TOKENS and isWorkspaceAdminActor", () => {
      expect(HR_ADMIN_ROLE_TOKENS).toContain("company_admin");
      expect(HR_ADMIN_ROLE_TOKENS).toContain("companyadmin");
      expect(HR_ADMIN_ROLE_TOKENS).toContain("administrator");

      for (const role of ["company_admin", "companyadmin", "administrator"]) {
        const req = { user: { userId: "u1", tenantId: TENANT_ID, roles: [role] } } as any;
        expect(isWorkspaceAdminActor(req)).toBe(true);
        expect(isHrOrAdminUser(req)).toBe(true);
      }
    });

    it("honors explicit deniedPermissions over Workspace Admin / Company Admin roles in domain-rbac and workspace routes", async () => {
      const deniedReq = {
        user: {
          userId: ADMIN_ID,
          tenantId: TENANT_ID,
          roles: ["company_admin"],
          deniedPermissions: ["tenant.dashboard.view"],
        },
      } as any;
      expect(isWorkspaceAdminActor(deniedReq, ["tenant.dashboard.view"])).toBe(false);
      // Denying .manage does NOT deny a pure .view check
      expect(isPermissionExplicitlyDenied("tenant.users.view", ["tenant.users.manage"])).toBe(false);
      expect(isPermissionExplicitlyDenied("tenant.users.manage", ["tenant.users.manage"])).toBe(true);

      const app = buildApp();
      // Workspace admin explicitly denied tenant.users.view is blocked on GET /api/workspace/users
      mockState.authUser = {
        userId: ADMIN_ID,
        tenantId: TENANT_ID,
        roles: ["workspace_admin"],
        deniedPermissions: ["tenant.users.view"],
      };
      const resDenied = await request(app).get("/api/workspace/users");
      expect(resDenied.status).toBe(403);
      expect(resDenied.body.code).toBe("PERMISSION_EXPLICITLY_DENIED");

      // Delegated RBAC user holding tenant.users.view can read GET /users but is blocked on POST /users
      mockState.authUser = {
        userId: "u-delegated",
        tenantId: TENANT_ID,
        roles: ["employee"],
        permissions: ["tenant.users.view", "tenant.roles.view"],
        deniedPermissions: [],
      };
      const resReadUsers = await request(app).get("/api/workspace/users");
      expect(resReadUsers.status).toBe(200);
      const resReadRoles = await request(app).get("/api/workspace/roles");
      expect(resReadRoles.status).toBe(200);
      const resMutateUsers = await request(app)
        .post("/api/workspace/users")
        .send({ fullName: "Nope", email: "nope@acme.test", password: "StrongPassword@1" });
      expect(resMutateUsers.status).toBe(403);
    });

    it("domain guard middleware blocks explicitly denied admin even when allowedRoles matches", () => {
      const guard = requireWorkspaceAdminRoleGuard({
        allowedRoles: ["company_admin"],
        allowedPermissions: ["tenant.settings.manage"],
      });
      const req = {
        method: "PUT",
        path: "/settings",
        user: {
          userId: ADMIN_ID,
          tenantId: TENANT_ID,
          roles: ["company_admin"],
          deniedPermissions: ["tenant.settings.manage"],
        },
      } as any;
      const status = vi.fn().mockReturnThis();
      const json = vi.fn();
      const next = vi.fn();
      guard(req, { status, json } as any, next);
      expect(next).not.toHaveBeenCalled();
      expect(status).toHaveBeenCalledWith(403);
    });
  });

  // =========================================================================
  // 2. P3-CA01-002: HR Dashboard Pending Count & Leave Decision RBAC
  // =========================================================================
  describe("P3-CA01-002: true un-sliced pendingCount & strict leave decision RBAC", () => {
    it("computes leaveSummary.pendingCount BEFORE .slice(0, 6)", async () => {
      const app = buildApp();
      mockState.authUser = {
        userId: ADMIN_ID,
        tenantId: TENANT_ID,
        roles: ["company_admin"],
      };
      mockState.leaveRequests = Array.from({ length: 10 }, (_, idx) => ({
        id: `lr-${idx + 1}`,
        status: "pending",
        days: 1,
        startDate: new Date("2026-06-01"),
        endDate: new Date("2026-06-01"),
        employee: { id: "emp-1", firstName: "Asha", lastName: "Rao", employeeCode: "EMP-001" },
        leaveType: { id: "lt-1", name: "Annual Leave" },
      }));

      const res = await request(app).get("/api/hr/dashboard?from=2026-06-01&to=2026-06-30");
      expect(res.status).toBe(200);
      expect(res.body.data.leaveSummary.pendingCount).toBe(10);
      expect(res.body.data.pendingApprovals).toHaveLength(6);
    });

    it("rejects read-only hrm.view / hrm.dashboard.view users on POST leave/:id/decision and allows approvers", async () => {
      const app = buildApp();
      mockState.authUser = {
        userId: "u-viewer",
        tenantId: TENANT_ID,
        roles: ["employee"],
        permissions: ["hrm.view", "hrm.dashboard.view", "hrm.leave.view"],
        deniedPermissions: [],
      };
      const viewerRes = await request(app)
        .post("/api/hr/dashboard/masterhrms-widgets/leave/lr-1/decision")
        .send({ action: "approve" });
      expect(viewerRes.status).toBe(403);
      expect(viewerRes.body.code).toBe("LEAVE_APPROVAL_REQUIRED");
      expect(mockLeaveDecide).not.toHaveBeenCalled();

      // Explicit DENY blocks even an HR admin
      mockState.authUser = {
        userId: "u-hr",
        tenantId: TENANT_ID,
        roles: ["hr_admin"],
        deniedPermissions: ["hrm.leave.approve"],
      };
      const deniedRes = await request(app)
        .post("/api/hr/dashboard/masterhrms-widgets/leave/lr-1/decision")
        .send({ action: "approve" });
      expect(deniedRes.status).toBe(403);

      // Explicit hrm.leave.approve succeeds
      mockState.authUser = {
        userId: "u-approver",
        tenantId: TENANT_ID,
        roles: ["employee"],
        permissions: ["hrm.view", "hrm.leave.approve"],
        deniedPermissions: [],
      };
      const okRes = await request(app)
        .post("/api/hr/dashboard/masterhrms-widgets/leave/lr-1/decision")
        .send({ action: "approve" });
      expect(okRes.status).toBe(200);
      expect(mockLeaveDecide).toHaveBeenCalledTimes(1);
    });
  });

  // =========================================================================
  // 3. P3-CA01-003: GET /api/dashboard/tenant Real Storage & Honest 500
  // =========================================================================
  describe("P3-CA01-003: GET /api/dashboard/tenant delegated view, real storage & 500 on DB error", () => {
    it("allows delegated tenant.dashboard.view, returns real StorageUsage & null systemHealth", async () => {
      const app = buildApp();
      mockState.authUser = {
        userId: "u-dash-viewer",
        tenantId: TENANT_ID,
        roles: ["employee"],
        permissions: ["tenant.dashboard.view"],
        deniedPermissions: [],
      };
      const res = await request(app).get("/api/dashboard/tenant");
      expect(res.status).toBe(200);
      expect(res.body.storageUsage.usedGB).toBe(2);
      expect(res.body.storageUsage.percentage).toBe(20);
      expect(res.body.systemHealth).toBeNull();
    });

    it("returns HTTP 500 instead of fabricated HTTP 200 Starter/100.0% on DB failure", async () => {
      const app = buildApp();
      mockState.authUser = { userId: ADMIN_ID, tenantId: TENANT_ID, roles: ["company_admin"] };
      mockState.failDashboardDb = true;
      const res = await request(app).get("/api/dashboard/tenant");
      expect(res.status).toBe(500);
      expect(res.body.code).toBe("TENANT_DASHBOARD_LOAD_FAILED");
    });
  });

  // =========================================================================
  // 4. P3-CA02-001 & P3-CA02-002: Onboarding, Bootstrap & Company Profile
  // =========================================================================
  describe("P3-CA02-001 & P3-CA02-002: onboarding security, GSTIN, audit & IP ban enforcement", () => {
    it("does NOT re-issue setupToken on unauthenticated GET /invitation/:token once ACTIVATED", async () => {
      const app = buildApp();
      const issued = await issueAndDispatchTenantInvitation({
        tenantId: TENANT_ID,
        tenantName: "Acme Corp",
        tenantSlug: "acme",
        userId: ADMIN_ID,
        adminEmail: "admin@acme.test",
        adminName: "Admin User",
        sendNotifications: false,
      });

      const state = await getTenantOnboardingState(TENANT_ID);
      state.status = "ACTIVATED";
      state.steps.emailVerifiedAt = new Date().toISOString();
      await saveTenantOnboardingState(TENANT_ID, state, ADMIN_ID);

      // Unauthenticated GET without existing setupToken must NOT mint a fresh setupToken
      const getNoToken = await request(app).get(`/api/onboarding/invitation/${issued.rawToken}`);
      expect(getNoToken.status).toBe(200);
      expect(getNoToken.body.emailVerified).toBe(true);
      expect(getNoToken.body.setupToken).toBeNull();
      expect(getNoToken.body.requiresOtpReverification).toBe(true);

      // Supplying a valid existing setupToken echoes it back
      const validSetupToken = issuePasswordSetupToken({
        tenantId: TENANT_ID,
        userId: ADMIN_ID,
        email: "admin@acme.test",
        inviteTokenHash: issued.tokenHash,
      });
      const getWithValid = await request(app)
        .get(`/api/onboarding/invitation/${issued.rawToken}`)
        .set("x-setup-token", validSetupToken);
      expect(getWithValid.status).toBe(200);
      expect(getWithValid.body.setupToken).toBe(validSetupToken);
      expect(getWithValid.body.requiresOtpReverification).toBe(false);

      // POST /setup-password sets password & emits ONBOARDING_PASSWORD_CONFIGURED audit
      const setupPwRes = await request(app)
        .post("/api/onboarding/setup-password")
        .send({
          token: issued.rawToken,
          setupToken: validSetupToken,
          password: "StrongPassword@2026",
          confirmPassword: "StrongPassword@2026",
        });
      expect(setupPwRes.status).toBe(200);
      expect(setupPwRes.body.status).toBe("PASSWORD_CONFIGURED");
      expect(mockAuditLogs.some((a) => a.action === "ONBOARDING_PASSWORD_CONFIGURED")).toBe(true);
    });

    it("enforces requireOnboardingAdmin on PUT /tour, returns fiscal fields in GET /state, validates strict 15-char GSTIN & audits mutations", async () => {
      const app = buildApp();

      // Non-admin blocked on PUT /tour
      mockState.authUser = { userId: TARGET_ID, tenantId: TENANT_ID, roles: ["employee"] };
      const empTour = await request(app)
        .put("/api/onboarding/tour")
        .send({ status: "skipped", currentStep: 0 });
      expect(empTour.status).toBe(403);
      expect(empTour.body.code).toBe("TENANT_ADMIN_ONLY");

      // Banned IP blocked by resolveTenantContext on authenticated onboarding & workspace bootstrap routes
      mockState.authUser = { userId: ADMIN_ID, tenantId: TENANT_ID, roles: ["company_admin"] };
      mockState.blockIpBanned = true;
      const bannedOnboarding = await request(app).get("/api/onboarding/state");
      expect(bannedOnboarding.status).toBe(403);
      expect(bannedOnboarding.body.code).toBe("IP_BANNED");
      const bannedBootstrap = await request(app).get("/api/v1/workspace/bootstrap");
      expect(bannedBootstrap.status).toBe(403);
      expect(bannedBootstrap.body.code).toBe("IP_BANNED");
      mockState.blockIpBanned = false;

      // Advance onboarding state to PERSONAL_PROFILE
      const st = await getTenantOnboardingState(TENANT_ID);
      st.status = "PERSONAL_PROFILE";
      st.steps.personalProfileCompletedAt = new Date().toISOString();
      await saveTenantOnboardingState(TENANT_ID, st, ADMIN_ID);

      // Invalid GSTIN rejected with 400 INVALID_GSTIN
      const badGstin = await request(app).put("/api/onboarding/company-profile").send({
        companyName: "Acme Corp",
        industry: "IT",
        phone: "+919876543210",
        email: "ops@acme.test",
        addressLine1: "100 Main Rd",
        country: "India",
        state: "Karnataka",
        city: "Bengaluru",
        pincode: "560001",
        gstin: "BADGSTIN1234",
      });
      expect(badGstin.status).toBe(400);
      expect(badGstin.body.code).toBe("INVALID_GSTIN");

      // Valid 15-char GSTIN + fiscal metadata succeeds & audits
      const okComp = await request(app).put("/api/onboarding/company-profile").send({
        companyName: "Acme Corp",
        industry: "IT",
        phone: "+919876543210",
        email: "ops@acme.test",
        addressLine1: "100 Main Rd",
        country: "India",
        state: "Karnataka",
        city: "Bengaluru",
        pincode: "560001",
        gstin: "29AABCT1234F1Z5",
        incorporationDate: "2020-05-15",
        financialYearStartMonth: 4,
      });
      expect(okComp.status).toBe(200);
      expect(mockAuditLogs.some((a) => a.action === "ONBOARDING_COMPANY_PROFILE_SAVED")).toBe(true);

      // GET /state includes incorporationDate & financialYearStartMonth
      const stateRes = await request(app).get("/api/onboarding/state");
      expect(stateRes.status).toBe(200);
      expect(stateRes.body.companyProfile.incorporationDate).toBe("2020-05-15");
      expect(stateRes.body.companyProfile.financialYearStartMonth).toBe(4);

      // DB save failure in company-profile surfaces HTTP 500 instead of silently swallowing
      mockState.failSettingWrite = true;
      const failSave = await request(app).put("/api/onboarding/company-profile").send({
        companyName: "Acme Corp",
        industry: "IT",
        phone: "+919876543210",
        email: "ops@acme.test",
        addressLine1: "100 Main Rd",
        country: "India",
        state: "Karnataka",
        city: "Bengaluru",
        pincode: "560001",
      });
      expect(failSave.status).toBe(500);
      mockState.failSettingWrite = false;

      // Welcome action emits ONBOARDING_COMPLETED audit
      const stInit = await getTenantOnboardingState(TENANT_ID);
      stInit.status = "INITIALIZED";
      await saveTenantOnboardingState(TENANT_ID, stInit, ADMIN_ID);
      const welRes = await request(app)
        .post("/api/onboarding/welcome-action")
        .send({ action: "skip_tour" });
      expect(welRes.status).toBe(200);
      expect(mockAuditLogs.some((a) => a.action === "ONBOARDING_COMPLETED")).toBe(true);
    });

    it("company-profile recognizes owner/company_admin/hr_manager/hr, honors deniedPermissions, and returns fiscal meta in Super Admin GET /tenant/:tenantId", async () => {
      const app = buildApp();

      // company_admin allowed
      mockState.authUser = { userId: ADMIN_ID, tenantId: TENANT_ID, roles: ["company_admin"] };
      const putRes = await request(app).put("/api/v1/company-profile").send({
        legalName: "Acme Global Pvt Ltd",
        email: "legal@acme.test",
        incorporationDate: "2021-01-10",
        financialYearStartMonth: 1,
      });
      expect(putRes.status).toBe(200);
      expect(putRes.body.profile.incorporationDate).toBe("2021-01-10");
      expect(putRes.body.profile.financialYearStartMonth).toBe(1);

      // hr_manager allowed
      mockState.authUser = { userId: "u-hrm", tenantId: TENANT_ID, roles: ["hr_manager"] };
      const hrPutRes = await request(app).put("/api/v1/company-profile").send({
        legalName: "Acme Global Pvt Ltd",
        email: "legal@acme.test",
      });
      expect(hrPutRes.status).toBe(200);

      // Explicit DENY blocks even company_admin
      mockState.authUser = {
        userId: ADMIN_ID,
        tenantId: TENANT_ID,
        roles: ["company_admin"],
        deniedPermissions: ["tenant.settings.manage"],
      };
      const deniedPut = await request(app).put("/api/v1/company-profile").send({
        legalName: "Blocked",
        email: "legal@acme.test",
      });
      expect(deniedPut.status).toBe(403);

      // Super Admin GET /tenant/:tenantId includes incorporationDate & financialYearStartMonth
      mockState.authUser = { userId: "u-super", tenantId: null, roles: ["super_admin"] };
      const superGet = await request(app).get(`/api/v1/company-profile/tenant/${TENANT_ID}`);
      expect(superGet.status).toBe(200);
      expect(superGet.body.profile.incorporationDate).toBe("2021-01-10");
      expect(superGet.body.profile.financialYearStartMonth).toBe(1);
    });
  });

  // =========================================================================
  // 5. P3-CA03-001..003: Users Reset, Login-As Disabled, Disabled Persist, Last Admin Guard
  // =========================================================================
  describe("P3-CA03-001..003: Workspace user security & lifecycle invariants", () => {
    it("accepts newPassword and legacy password defensively on reset-password", async () => {
      const app = buildApp();
      mockState.authUser = { userId: ADMIN_ID, tenantId: TENANT_ID, roles: ["company_admin"] };

      const r1 = await request(app)
        .post(`/api/workspace/users/${TARGET_ID}/reset-password`)
        .send({ newPassword: "StrongPass#2026" });
      expect(r1.status).toBe(200);
      expect(r1.body.temporaryPassword).toBe("StrongPass#2026");

      const r2 = await request(app)
        .post(`/api/workspace/users/${TARGET_ID}/reset-password`)
        .send({ password: "FallbackPass#2026" });
      expect(r2.status).toBe(200);
      expect(r2.body.temporaryPassword).toBe("FallbackPass#2026");
    });

    it("rejects login-as for disabled user (HTTP 400 TARGET_USER_DISABLED) and persists user_disabled on POST /users even with roleId", async () => {
      const app = buildApp();
      mockState.authUser = { userId: ADMIN_ID, tenantId: TENANT_ID, roles: ["tenant_admin"] };

      // Create disabled user WITH roleId
      const createDisabled = await request(app).post("/api/workspace/users").send({
        fullName: "Locked Contractor",
        email: "locked@acme.test",
        password: "StrongPassword@2026",
        roleId: "role-custom",
        loginStatus: "disabled",
      });
      expect(createDisabled.status).toBe(201);
      const createdId = createDisabled.body.user.id;
      const disabledSetting = Array.from(mockSettingsStore.values()).find(
        (s) => s.key === `user_disabled:${createdId}` && s.scopeId === TENANT_ID
      );
      expect(disabledSetting).toBeDefined();
      expect(disabledSetting.valueJson.disabled).toBe(true);

      // Login-as that disabled user MUST fail with 400 TARGET_USER_DISABLED
      const loginAsRes = await request(app).post(`/api/workspace/users/${createdId}/login-as`).send({});
      expect(loginAsRes.status).toBe(400);
      expect(loginAsRes.body.code).toBe("TARGET_USER_DISABLED");
    });

    it("blocks reserved role assignment on PUT /users/:userId, bumps permissionVersion, audits, and protects last active Workspace Admin on DELETE", async () => {
      const app = buildApp();
      mockState.authUser = { userId: ADMIN_ID, tenantId: TENANT_ID, roles: ["tenant_admin"] };

      // Reserved Super Admin role blocked on PUT /users/:userId
      const escRes = await request(app)
        .put(`/api/workspace/users/${TARGET_ID}`)
        .send({ roleId: "role-super-reserved" });
      expect(escRes.status).toBe(403);
      expect(escRes.body.code).toBe("ROLE_ESCALATION_FORBIDDEN");

      // Valid PUT /users/:userId increments permissionVersion, invalidates cache & audits
      const prevVersion = mockState.users.get(TARGET_ID).permissionVersion;
      const updRes = await request(app)
        .put(`/api/workspace/users/${TARGET_ID}`)
        .send({ fullName: "Staff Updated", roleId: "role-custom" });
      expect(updRes.status).toBe(200);
      expect(mockState.users.get(TARGET_ID).permissionVersion).toBe(prevVersion + 1);
      expect(mockInvalidateAuthCache).toHaveBeenCalledWith(TARGET_ID, TENANT_ID);
      expect(mockAuditLogs.some((a) => a.action === "USER_UPDATED")).toBe(true);

      // DELETE last remaining active Workspace Admin is blocked with 400 LAST_WORKSPACE_ADMIN
      mockState.authUser = { userId: "u-super", tenantId: TENANT_ID, roles: ["super_admin"] };
      const delLastAdmin = await request(app).delete(`/api/workspace/users/${ADMIN_ID}`);
      expect(delLastAdmin.status).toBe(400);
      expect(delLastAdmin.body.code).toBe("LAST_WORKSPACE_ADMIN");

      // DELETE regular user cleans up UserPermissionOverride & Setting and audits
      mockState.authUser = { userId: ADMIN_ID, tenantId: TENANT_ID, roles: ["tenant_admin"] };
      const delStaff = await request(app).delete(`/api/workspace/users/${TARGET_ID}`);
      expect(delStaff.status).toBe(200);
      expect(mockState.deletedOverridesCalls).toBeGreaterThan(0);
      expect(mockState.deletedSettingsCalls).toBeGreaterThan(0);
      expect(mockAuditLogs.some((a) => a.action === "USER_DELETED")).toBe(true);
    });
  });

  // =========================================================================
  // 6. P3-CA04-001 & P3-CA04-003: Role Escalation, Transactions & Supergroups RBAC
  // =========================================================================
  describe("P3-CA04-001 & P3-CA04-003: role escalation guard, transactional mutations & canonical supergroups perms", () => {
    it("rejects '*' and 'super.*' on PUT /roles/:id and wraps PUT /roles/:id + POST /roles/:id/duplicate in $transaction with audit", async () => {
      const app = buildApp();
      mockState.authUser = { userId: ADMIN_ID, tenantId: TENANT_ID, roles: ["tenant_admin"] };

      const wildcardRes = await request(app)
        .put("/api/workspace/roles/role-custom")
        .send({ permissionCodes: ["*"] });
      expect(wildcardRes.status).toBe(403);
      expect(wildcardRes.body.code).toBe("ROLE_ESCALATION_FORBIDDEN");

      const superPermRes = await request(app)
        .put("/api/workspace/roles/role-custom")
        .send({ permissionCodes: ["super.tenants.manage"] });
      expect(superPermRes.status).toBe(403);
      expect(superPermRes.body.code).toBe("ROLE_ESCALATION_FORBIDDEN");

      const txBefore = mockState.transactionCalls;
      const okUpdate = await request(app)
        .put("/api/workspace/roles/role-custom")
        .send({ description: "Updated HR", permissionCodes: ["hrm.employees.view"] });
      expect(okUpdate.status).toBe(200);
      expect(mockState.transactionCalls).toBeGreaterThan(txBefore);
      expect(mockAuditLogs.some((a) => a.action === "rbac.role_updated")).toBe(true);

      const txBeforeDup = mockState.transactionCalls;
      const dupRes = await request(app).post("/api/workspace/roles/role-custom/duplicate").send({});
      expect(dupRes.status).toBe(201);
      expect(mockState.transactionCalls).toBeGreaterThan(txBeforeDup);
      expect(mockAuditLogs.some((a) => a.action === "rbac.role_duplicated")).toBe(true);
    });

    it("supergroups router accepts canonical tenant.roles.manage & tenant.settings.manage permissions", async () => {
      const app = buildApp();

      mockState.authUser = {
        userId: "u-delegated-roles",
        tenantId: TENANT_ID,
        roles: ["employee"],
        permissions: ["tenant.roles.manage"],
        deniedPermissions: [],
      };
      const okRoles = await request(app).get("/api/v1/supergroups");
      expect(okRoles.status).toBe(200);

      mockState.authUser = {
        userId: "u-delegated-settings",
        tenantId: TENANT_ID,
        roles: ["employee"],
        permissions: ["tenant.settings.manage"],
        deniedPermissions: [],
      };
      const okSettings = await request(app).get("/api/v1/supergroups/options");
      expect(okSettings.status).toBe(200);

      mockState.authUser = {
        userId: "u-plain-emp",
        tenantId: TENANT_ID,
        roles: ["employee"],
        permissions: [],
        deniedPermissions: [],
      };
      const blocked = await request(app).get("/api/v1/supergroups");
      expect(blocked.status).toBe(403);
    });
  });

  // =========================================================================
  // 7. P3-CA06-001 & P3-CA09-002: Encrypted Secrets, SMTP SSRF, Brand Upload, Data Export, Login History
  // =========================================================================
  describe("P3-CA06-001 & P3-CA09-002: settings secret encryption, SMTP SSRF guard, brand upload, data-export & login-history", () => {
    it("encrypts sensitive credentials in Setting.valueJson, preserves secret on masked sentinel, and masks GET /system-settings", async () => {
      const app = buildApp();
      mockState.authUser = { userId: ADMIN_ID, tenantId: TENANT_ID, roles: ["company_admin"] };

      // Save Slack secrets
      const saveSlack = await request(app).put("/api/workspace/system-settings/slack").send({
        enabled: true,
        botToken: "xoxb-super-secret-token-123",
        webhookUrl: "https://hooks.slack.com/services/T000/B000/SECRET",
        defaultChannel: "#alerts",
      });
      expect(saveSlack.status).toBe(200);
      expect(saveSlack.body.data.botToken).toBe("••••••••••••");
      expect(saveSlack.body.data.webhookUrl).toBe("••••••••••••");

      // Stored Setting.valueJson MUST be encrypted (never plaintext)
      const storedRow = Array.from(mockSettingsStore.values()).find(
        (s) => s.group === "tenant_system_settings" && s.key === "slack"
      );
      expect(storedRow).toBeDefined();
      expect(storedRow.isSecret).toBe(true);
      expect(storedRow.valueJson.botToken.__enc).toBe("aes-256-gcm");
      expect(storedRow.valueJson.webhookUrl.__enc).toBe("aes-256-gcm");
      expect(JSON.stringify(storedRow.valueJson)).not.toContain("xoxb-super-secret-token-123");
      expect(JSON.stringify(storedRow.valueJson)).not.toContain("hooks.slack.com");

      // Resubmitting masked sentinel preserves original encrypted ciphertext
      const prevCipher = storedRow.valueJson.botToken.ciphertext;
      const updateChannel = await request(app).put("/api/workspace/system-settings/slack").send({
        enabled: true,
        botToken: "••••••••••••",
        webhookUrl: "••••••••••••",
        defaultChannel: "#hr-ops",
      });
      expect(updateChannel.status).toBe(200);
      const afterRow = Array.from(mockSettingsStore.values()).find(
        (s) => s.group === "tenant_system_settings" && s.key === "slack"
      );
      expect(afterRow.valueJson.botToken.ciphertext).toBe(prevCipher);

      // GET /system-settings NEVER exposes plaintext or raw ciphertext
      const getSys = await request(app).get("/api/workspace/system-settings");
      expect(getSys.status).toBe(200);
      expect(getSys.body.data.settings.slack.botToken).toBe("••••••••••••");
      expect(getSys.body.data.settings.slack.webhookUrl).toBe("••••••••••••");
      expect(JSON.stringify(getSys.body)).not.toContain("xoxb-super-secret-token-123");

      // Verify remaining sensitive integration sections encrypt & redact secrets too
      const secretSections: Array<[string, string, string]> = [
        ["telegram", "botToken", "123456:ABC-telegram-secret"],
        ["twilio", "authToken", "twilio-auth-secret-999"],
        ["zoom", "clientSecret", "zoom-client-secret-888"],
        ["clickup", "clientSecret", "clickup-secret-777"],
        ["asana", "clientSecret", "asana-secret-666"],
        ["wrike", "clientSecret", "wrike-secret-555"],
      ];
      for (const [section, field, rawSecret] of secretSections) {
        const putSec = await request(app)
          .put(`/api/workspace/system-settings/${section}`)
          .send({ enabled: true, [field]: rawSecret });
        expect(putSec.status, `PUT ${section}`).toBe(200);
        expect(putSec.body.data[field]).toBe("••••••••••••");
        const row = Array.from(mockSettingsStore.values()).find(
          (s) => s.group === "tenant_system_settings" && s.key === section
        );
        expect(row.valueJson[field].__enc).toBe("aes-256-gcm");
        expect(JSON.stringify(row.valueJson)).not.toContain(rawSecret);
      }

      // Explicit DENY of tenant.settings.manage blocks PUT /system-settings/slack even for company_admin
      mockState.authUser = {
        userId: ADMIN_ID,
        tenantId: TENANT_ID,
        roles: ["company_admin"],
        deniedPermissions: ["tenant.settings.manage"],
      };
      const deniedPut = await request(app)
        .put("/api/workspace/system-settings/slack")
        .send({ defaultChannel: "#blocked" });
      expect(deniedPut.status).toBe(403);
      expect(deniedPut.body.code).toBe("PERMISSION_EXPLICITLY_DENIED");
    });

    it("blocks internal/private SSRF SMTP hosts on PUT /system-settings/email, test-email, and email-templates/test", async () => {
      const app = buildApp();
      mockState.authUser = { userId: ADMIN_ID, tenantId: TENANT_ID, roles: ["company_admin"] };

      for (const badHost of ["127.0.0.1", "169.254.169.254", "localhost", "metadata.google.internal", "10.0.0.5"]) {
        const putBad = await request(app)
          .put("/api/workspace/system-settings/email")
          .send({ host: badHost, port: 587 });
        expect(putBad.status, `Expected 400 for PUT email host=${badHost}`).toBe(400);
        expect(putBad.body.code).toBe("SSRF_HOST_BLOCKED");

        const testBad = await request(app)
          .post("/api/workspace/system-settings/test-email")
          .send({ toEmail: "verify@acme.test", smtp: { host: badHost, port: 587 } });
        expect(testBad.status, `Expected 400 for test-email host=${badHost}`).toBe(400);
        expect(testBad.body.code).toBe("SSRF_HOST_BLOCKED");
      }

      // Seed poisoned stored SMTP host and verify email-templates/test blocks it BEFORE createTransport
      mockSettingsStore.set("TENANT::tenant-ca-01::tenant_system_settings::email", {
        id: "set-poison-smtp",
        scope: "TENANT",
        scopeId: TENANT_ID,
        group: "tenant_system_settings",
        key: "email",
        valueJson: { host: "169.254.169.254", port: 25 },
      });
      const tplTestBad = await request(app)
        .post("/api/workspace/email-templates/test")
        .send({ toEmail: "verify@acme.test", subject: "Hello", htmlBody: "<p>Test</p>" });
      expect(tplTestBad.status).toBe(400);
      expect(tplTestBad.body.code).toBe("SSRF_HOST_BLOCKED");
      expect(mockCreateTransport).not.toHaveBeenCalled();
    });

    it("adds Cache-Control: no-store on GET /data-export and hardens POST /system-settings/brand/upload (.ico magic bytes, SVG <use>/xlink:href, audit)", async () => {
      const app = buildApp();
      mockState.authUser = { userId: ADMIN_ID, tenantId: TENANT_ID, roles: ["company_admin"] };

      const expRes = await request(app).get("/api/workspace/data-export");
      expect(expRes.status).toBe(200);
      expect(String(expRes.headers["cache-control"] || "")).toContain("no-store");

      // Invalid .ico magic bytes rejected
      const fakeIco = `data:image/x-icon;base64,${Buffer.from("NOT_AN_ICO_FILE").toString("base64")}`;
      const badIcoRes = await request(app)
        .post("/api/workspace/system-settings/brand/upload")
        .send({ assetType: "favicon", imageDataUrl: fakeIco });
      expect(badIcoRes.status).toBe(400);
      expect(badIcoRes.body.code).toBe("INVALID_ICO_UPLOAD");

      // Unsafe SVG with <use> / xlink:href rejected
      const evilSvg = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><use xlink:href="https://evil.test/x.svg#a"/></svg>').toString("base64")}`;
      const badSvgRes = await request(app)
        .post("/api/workspace/system-settings/brand/upload")
        .send({ assetType: "logoDark", imageDataUrl: evilSvg });
      expect(badSvgRes.status).toBe(400);
      expect(badSvgRes.body.code).toBe("UNSAFE_SVG_UPLOAD");

      // Valid .ico magic bytes succeeds and emits TENANT_BRAND_ASSET_UPLOADED audit
      const validIcoBytes = Buffer.from([0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x10, 0x10]);
      const validIco = `data:image/x-icon;base64,${validIcoBytes.toString("base64")}`;
      const okIcoRes = await request(app)
        .post("/api/workspace/system-settings/brand/upload")
        .send({ assetType: "favicon", imageDataUrl: validIco });
      expect(okIcoRes.status).toBe(200);
      expect(mockAuditLogs.some((a) => a.action === "TENANT_BRAND_ASSET_UPLOADED")).toBe(true);

      // Clean up temporary test upload folder
      try {
        fs.rmSync(path.join(process.cwd(), ".tmp-test-uploads-ca01"), { recursive: true, force: true });
      } catch { }
    });

    it("scopes GET /login-history strictly to tenantId without 200-profile silent truncation", async () => {
      const app = buildApp();
      mockState.authUser = { userId: ADMIN_ID, tenantId: TENANT_ID, roles: ["company_admin"] };

      // Simulate user #250 (would have been silently truncated by old 200-profile pre-fetch) + foreign-tenant entry
      const user250 = { id: "u-250", email: "user250@acme.test", roles: [{ role: "employee" }], workspaceRoleAssignments: [] };
      mockState.profiles.push({
        id: "p-250",
        userId: "u-250",
        tenantId: TENANT_ID,
        fullName: "User 250",
        email: "user250@acme.test",
        user: user250,
      });
      mockState.loginHistories = [
        {
          id: "lh-1",
          userId: "u-250",
          ip: "203.0.113.42",
          date: new Date("2026-06-15T10:00:00Z"),
          details: JSON.stringify({ browser_name: "Chrome", os_name: "Windows", device_type: "desktop", tenantId: TENANT_ID }),
        },
        {
          id: "lh-foreign",
          userId: "u-250",
          ip: "198.51.100.99",
          date: new Date("2026-06-15T09:00:00Z"),
          details: JSON.stringify({ browser_name: "Firefox", os_name: "Linux", device_type: "desktop", tenantId: "tenant-other" }),
        },
      ];

      const res = await request(app).get("/api/workspace/login-history");
      expect(res.status).toBe(200);
      expect(mockState.lastLoginHistoryFindManyArgs?.where?.user?.profile?.tenantId).toBe(TENANT_ID);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0].userId).toBe("u-250");
      expect(res.body.items[0].id).toBe("lh-1");
    });
  });
});
