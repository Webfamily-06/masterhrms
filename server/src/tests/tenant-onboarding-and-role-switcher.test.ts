import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import fs from "fs";
import path from "path";

const {
  mockPrisma,
  mockAuthState,
  mockInvalidateAuthCache,
  mockInvalidateTenantCaches,
  mockUpsertProfile,
} = vi.hoisted(() => {
  const authState = {
    userId: "user-tenant-admin",
    tenantId: "tenant-001",
    email: "owner@acme.test",
    roles: ["tenant_admin"] as string[],
    workspaceRoleName: "Tenant Admin" as string | null,
    isSystemRole: true,
  };

  const tenantState = {
    id: "tenant-001",
    name: "Acme Corp",
    slug: "acme",
    isOnboarded: false,
    phone: "+91 9876543210",
    address: "100 Main Road",
    currency: "INR",
    timezone: "Asia/Kolkata",
    industry: "information_technology_it",
    companySize: "10-50",
    logoUrl: "",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  };

  let completedMetaSetting: { valueJson: any; updatedAt: Date } | null = null;

  const invalidateAuth = vi.fn();
  const invalidateTenant = vi.fn();
  const upsertProfile = vi.fn(async () => ({}));

  const db: any = {
    __reset: () => {
      tenantState.isOnboarded = false;
      tenantState.name = "Acme Corp";
      completedMetaSetting = null;
    },
    __setOnboarded: (val: boolean) => {
      tenantState.isOnboarded = val;
    },
    profile: {
      findFirst: vi.fn(async () => ({
        workspaceRole: authState.workspaceRoleName
          ? { name: authState.workspaceRoleName, isSystem: authState.isSystemRole }
          : null,
      })),
    },
    tenant: {
      findUnique: vi.fn(async () => ({ ...tenantState })),
      update: vi.fn(async ({ data }: any) => {
        Object.assign(tenantState, data);
        return { ...tenantState };
      }),
    },
    companyProfile: {
      findUnique: vi.fn(async () => ({
        legalName: "Acme Legal Pvt Ltd",
        email: "owner@acme.test",
        phone: "+91 9876543210",
        registeredAddress: "100 Main Road",
        registeredState: "Tamil Nadu",
        registeredPostalCode: "600001",
        registeredCountry: "India",
      })),
    },
    cmsPage: {
      findUnique: vi.fn(async () => null),
      upsert: vi.fn(async () => ({})),
    },
    setting: {
      findFirst: vi.fn(async () => completedMetaSetting),
      upsert: vi.fn(async ({ create }: any) => {
        completedMetaSetting = {
          valueJson: create?.valueJson,
          updatedAt: new Date(),
        };
        return completedMetaSetting;
      }),
    },
    warehouse: {
      findFirst: vi.fn(async () => ({ id: "wh-1" })),
      update: vi.fn(async () => ({ id: "wh-1" })),
      create: vi.fn(async () => ({ id: "wh-1" })),
    },
  };

  return {
    mockPrisma: db,
    mockAuthState: authState,
    mockInvalidateAuthCache: invalidateAuth,
    mockInvalidateTenantCaches: invalidateTenant,
    mockUpsertProfile: upsertProfile,
  };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = {
      userId: mockAuthState.userId,
      tenantId: mockAuthState.tenantId,
      email: mockAuthState.email,
      roles: mockAuthState.roles,
    };
    next();
  },
  invalidateAuthCache: mockInvalidateAuthCache,
  WORKSPACE_USER_ACCESS_GROUP: "workspace_user_access",
  buildWorkspaceUserDisabledKey: (id: string) => `disabled_${id}`,
}));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../services/tenant-lifecycle-sync.service", () => ({
  invalidateTenantCaches: mockInvalidateTenantCaches,
}));
vi.mock("../services/company-profile/company-profile.service", () => ({
  CompanyProfileService: {
    upsertProfile: mockUpsertProfile,
  },
}));

import { workspaceRouter } from "../routes/workspace.routes";
import { resolveUserRoleDashboardContext } from "../services/workspace-role-modes.service";
import {
  resolveAvailableWorkspaceModes,
  inferModeFromPath,
  resolveEffectiveProfileMode,
} from "../../../CMS/src/lib/profile-mode";

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/workspace", workspaceRouter);
  return app;
}

describe("Tenant-Only Onboarding & Dynamic Role Switcher Regression Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.__reset();
    mockAuthState.userId = "user-tenant-admin";
    mockAuthState.tenantId = "tenant-001";
    mockAuthState.email = "owner@acme.test";
    mockAuthState.roles = ["tenant_admin"];
    mockAuthState.workspaceRoleName = "Tenant Admin";
    mockAuthState.isSystemRole = true;
  });

  describe("1. Backend Tenant-Admin-Only Onboarding Enforcement", () => {
    it("allows Tenant Admin to read onboarding-status with canOnboard=true and complete onboarding once", async () => {
      const app = createTestApp();

      const before = await request(app).get("/api/workspace/onboarding-status");
      expect(before.status).toBe(200);
      expect(before.body.isOnboarded).toBe(false);
      expect(before.body.canOnboard).toBe(true);
      expect(before.body.completedAt).toBeNull();
      expect(before.body.slug).toBe("acme");

      const submit = await request(app)
        .post("/api/workspace/onboarding")
        .send({
          orgName: "Acme Enterprise Pvt Ltd",
          currency: "INR",
          timezone: "Asia/Kolkata",
          country: "India",
        });

      expect(submit.status).toBe(200);
      expect(submit.body.success).toBe(true);
      expect(submit.body.isOnboarded).toBe(true);
      expect(submit.body.completedAt).toBeTruthy();
      expect(mockInvalidateAuthCache).toHaveBeenCalledWith("user-tenant-admin", "tenant-001");
      expect(mockInvalidateTenantCaches).toHaveBeenCalledWith("tenant-001");

      // Revisiting onboarding-status now reports isOnboarded=true + completedAt
      const after = await request(app).get("/api/workspace/onboarding-status");
      expect(after.status).toBe(200);
      expect(after.body.isOnboarded).toBe(true);
      expect(after.body.canOnboard).toBe(true);
      expect(after.body.completedAt).toBeTruthy();
    });

    it("blocks HR Admin from onboarding (canOnboard=false on GET, 403 on POST)", async () => {
      mockAuthState.userId = "user-hr-1";
      mockAuthState.roles = ["hr_admin"];
      mockAuthState.workspaceRoleName = "HR Admin";
      const app = createTestApp();

      const statusRes = await request(app).get("/api/workspace/onboarding-status");
      expect(statusRes.status).toBe(200);
      expect(statusRes.body.canOnboard).toBe(false);

      const postRes = await request(app)
        .post("/api/workspace/onboarding")
        .send({ orgName: "Unauthorized HR Override" });
      expect(postRes.status).toBe(403);
    });

    it("blocks plain Employee from onboarding (canOnboard=false on GET, 403 on POST)", async () => {
      mockAuthState.userId = "user-emp-1";
      mockAuthState.roles = ["employee"];
      mockAuthState.workspaceRoleName = "Employee";
      const app = createTestApp();

      const statusRes = await request(app).get("/api/workspace/onboarding-status");
      expect(statusRes.status).toBe(200);
      expect(statusRes.body.canOnboard).toBe(false);

      const postRes = await request(app)
        .post("/api/workspace/onboarding")
        .send({ orgName: "Unauthorized Employee Override" });
      expect(postRes.status).toBe(403);
    });

    it("ensures auth.routes.ts never grants canCompleteOnboarding to hr_admin and routes OAuth onboarding to standalone /onboarding flow", () => {
      const authRoutesSrc = fs.readFileSync(
        path.resolve(__dirname, "../routes/auth.routes.ts"),
        "utf-8"
      );
      const blocks = authRoutesSrc.match(/canComplete\w*Onboarding\w*\s*=\s*[\s\S]{0,260}?;/g) || [];
      expect(blocks.length).toBeGreaterThanOrEqual(2);
      for (const block of blocks) {
        expect(block).not.toContain('"hr_admin"');
        expect(block).not.toContain("'hr_admin'");
      }
      expect(authRoutesSrc).toContain('resolveOnboardingGateForUser');
      expect(authRoutesSrc).toContain('oauthOnboardingGate.onboardingRoute || "/onboarding/personal-profile"');
    });
  });

  describe("2. Dynamic Workspace Role Switcher Resolution (CMS/src/lib/profile-mode.ts)", () => {
    const baseTenant = {
      tenant_id: "tenant-001",
      enabledModules: ["hrms", "commerce", "crm", "finance", "projects", "support"],
    };

    it("Tenant Admin gets dynamic [Tenant Mode, Employee Mode] (NOT static HR Mode)", () => {
      const modes = resolveAvailableWorkspaceModes({
        ...baseTenant,
        roles: ["tenant_admin"],
        workspaceRole: { id: "r1", name: "Tenant Admin" },
        permissions: ["*"],
      } as any);

      expect(modes.map((m) => m.id)).toEqual(["tenant", "employee"]);
      expect(modes[0].route).toBe("/tenant/dashboard");
      expect(modes[1].route).toBe("/me/dashboard");

      // Staying on /hr/dashboard or /pos-dashboard keeps Tenant Admin in "tenant" mode
      expect(inferModeFromPath("/hr/dashboard", modes)).toBe("tenant");
      expect(inferModeFromPath("/pos-dashboard", modes)).toBeNull();
      expect(resolveEffectiveProfileMode("/pos-dashboard", "tenant", modes)).toBe("tenant");
      // Visiting /me/dashboard activates "employee" mode
      expect(inferModeFromPath("/me/dashboard", modes)).toBe("employee");
    });

    it("HR Admin gets dynamic [HR Mode, Employee Mode]", () => {
      const modes = resolveAvailableWorkspaceModes({
        ...baseTenant,
        roles: ["hr_admin"],
        workspaceRole: { id: "r2", name: "HR Manager" },
        permissions: ["hrm.dashboard.view", "hrm.employees.manage"],
      } as any);

      expect(modes.map((m) => m.id)).toEqual(["hr", "employee"]);
      expect(modes[0].route).toBe("/hr/dashboard");
      expect(modes[1].route).toBe("/me/dashboard");
    });

    it("Plain Employee gets ONLY [Employee Mode] so the switcher is hidden", () => {
      const modes = resolveAvailableWorkspaceModes({
        ...baseTenant,
        roles: ["employee"],
        workspaceRole: { id: "r3", name: "Employee" },
        permissions: ["me.dashboard.view"],
      } as any);

      expect(modes.map((m) => m.id)).toEqual(["employee"]);
      expect(modes.length).toBe(1);
    });

    it("Employee promoted to People Manager gets [Manager Mode, Employee Mode]", () => {
      const modes = resolveAvailableWorkspaceModes({
        ...baseTenant,
        roles: ["employee", "manager"],
        workspaceRole: { id: "r4", name: "Team Lead" },
        hasDirectReports: true,
        directReportsCount: 4,
        permissions: ["me.dashboard.view", "manager.approvals.view"],
      } as any);

      expect(modes.map((m) => m.id)).toEqual(["manager", "employee"]);
      expect(modes[0].route).toBe("/me/team");
      expect(inferModeFromPath("/me/team", modes)).toBe("manager");
      expect(inferModeFromPath("/me/dashboard", modes)).toBe("employee");
    });

    it("Employee assigned POS Cashier role gets [POS Cashier, Employee Mode]", () => {
      const modes = resolveAvailableWorkspaceModes({
        ...baseTenant,
        roles: ["employee", "cashier"],
        workspaceRole: { id: "r5", name: "Cashier" },
        permissions: ["pos.terminal.view", "pos.sales.view"],
      } as any);

      expect(modes.map((m) => m.id)).toEqual(["pos", "employee"]);
      expect(modes[0].label).toBe("POS Cashier");
      expect(modes[0].route).toBe("/sales-dashboard");
    });

    it("Multi-role Employee (POS + CRM + Finance + Manager) dynamically receives all assigned roles + Employee", () => {
      const modes = resolveAvailableWorkspaceModes({
        ...baseTenant,
        roles: ["employee", "manager", "store_manager", "crm_manager", "finance_manager"],
        workspaceRole: { id: "r6", name: "Regional Operations" },
        hasDirectReports: true,
        permissions: [
          "pos.dashboard.view",
          "crm.dashboard.view",
          "finance.dashboard.view",
          "manager.team.view",
        ],
      } as any);

      expect(modes.map((m) => m.id)).toEqual(["pos", "crm", "finance", "manager", "employee"]);
      expect(modes.length).toBe(5);
      expect(inferModeFromPath("/crm-dashboard", modes)).toBe("crm");
      expect(inferModeFromPath("/pos-dashboard", modes)).toBe("pos");
      expect(inferModeFromPath("/finance-dashboard", modes)).toBe("finance");
      expect(inferModeFromPath("/me/team", modes)).toBe("manager");
      expect(inferModeFromPath("/me/dashboard", modes)).toBe("employee");
    });

    it("External Customer, Vendor, and non-impersonating Super Admin get [] (no switcher)", () => {
      expect(
        resolveAvailableWorkspaceModes({
          ...baseTenant,
          roles: ["customer"],
          permissions: [],
        } as any)
      ).toEqual([]);

      expect(
        resolveAvailableWorkspaceModes({
          ...baseTenant,
          roles: ["vendor"],
          permissions: [],
        } as any)
      ).toEqual([]);

      expect(
        resolveAvailableWorkspaceModes({
          tenant_id: "tenant-001",
          roles: ["super_admin"],
          permissions: ["*"],
        } as any)
      ).toEqual([]);
    });
  });

  describe("3. Authoritative Backend Role-API Dashboard & Mode Engine (Zero Static Frontend Guessing)", () => {
    const allModules = ["hrms", "hrm", "commerce", "pos", "inventory", "promotions", "procurement", "crm", "finance", "projects", "project", "support", "analytics"];

    it("resolves Tenant Admin to /tenant/dashboard with [Tenant, Employee]", () => {
      const ctx = resolveUserRoleDashboardContext({
        tenantId: "tenant-001",
        roles: ["tenant_admin"],
        workspaceRole: { id: "r-admin", name: "Workspace Admin", isSystem: true },
        permissions: ["*"],
        allowedDashboards: ["hrm", "pos", "crm", "finance", "project", "support"],
        enabledModules: allModules,
      });

      expect(ctx.resolvedBy).toBe("role_api");
      expect(ctx.defaultDashboardRoute).toBe("/tenant/dashboard");
      expect(ctx.canSwitchModes).toBe(true);
      expect(ctx.workspaceModes.map((m) => [m.id, m.route])).toEqual([
        ["tenant", "/tenant/dashboard"],
        ["employee", "/me/dashboard"],
      ]);
    });

    it("resolves a brand-new Tenant-created custom role ('North Sales Executive') purely from its CRM permissions", () => {
      const ctx = resolveUserRoleDashboardContext({
        tenantId: "tenant-001",
        roles: ["employee"],
        workspaceRole: { id: "r-custom-crm", name: "North Sales Executive", isSystem: false },
        permissions: ["crm.dashboard.view", "crm.leads.view", "crm.deals.create"],
        allowedDashboards: ["crm"],
        enabledModules: allModules,
      });

      expect(ctx.defaultDashboardRoute).toBe("/crm-dashboard");
      expect(ctx.canSwitchModes).toBe(true);
      expect(ctx.workspaceModes[0].id).toBe("crm");
      expect(ctx.workspaceModes[0].label).toBe("North Sales Executive");
      expect(ctx.workspaceModes[0].route).toBe("/crm-dashboard");
      expect(ctx.workspaceModes[1].id).toBe("employee");

      // Frontend switcher consumes the Backend Role-API array verbatim (zero static guessing!)
      const frontendModes = resolveAvailableWorkspaceModes({
        tenant_id: "tenant-001",
        roles: ["employee"],
        workspaceModes: ctx.workspaceModes,
      } as any);
      expect(frontendModes.map((m) => [m.id, m.label, m.route])).toEqual([
        ["crm", "North Sales Executive", "/crm-dashboard"],
        ["employee", "Employee Mode", "/me/dashboard"],
      ]);
    });

    it("respects explicit DENY permission overrides when resolving Role-API dashboards", () => {
      const ctx = resolveUserRoleDashboardContext({
        tenantId: "tenant-001",
        roles: ["employee"],
        workspaceRole: { id: "r-fin", name: "Finance Controller", isSystem: false },
        permissions: ["finance.dashboard.view", "finance.accounts.view", "crm.dashboard.view"],
        deniedPermissions: ["crm.dashboard.view"],
        allowedDashboards: ["finance"],
        enabledModules: allModules,
      });

      expect(ctx.defaultDashboardRoute).toBe("/finance-dashboard");
      expect(ctx.workspaceModes.map((m) => m.id)).toEqual(["finance", "employee"]);
      expect(ctx.workspaceModes[0].label).toBe("Finance Controller");
    });

    it("resolves Store Manager to /pos-dashboard and NEVER grants HR Mode for read-only HRM visibility", () => {
      const ctx = resolveUserRoleDashboardContext({
        tenantId: "tenant-001",
        roles: ["manager"],
        workspaceRole: { id: "r-sm", name: "Store Manager", isSystem: true },
        permissions: [
          "pos.dashboard.view",
          "pos.approvals.manage",
          "inventory.dashboard.view",
          "inventory.products.create",
          "crm.dashboard.view",
          "finance.dashboard.view",
          "hrm.employees.view",
          "hrm.attendance.view",
        ],
        allowedDashboards: ["pos", "inventory", "crm", "finance"],
        enabledModules: allModules,
      });

      expect(ctx.defaultDashboardRoute).toBe("/pos-dashboard");
      expect(ctx.workspaceModes.map((m) => m.id)).toEqual(["pos", "crm", "finance", "manager", "employee"]);
      expect(ctx.workspaceModes.some((m) => m.id === "hr")).toBe(false);
    });

    it("resolves Cashier strictly to /sales-dashboard with [Cashier, Employee] (no Finance or HR Mode)", () => {
      const ctx = resolveUserRoleDashboardContext({
        tenantId: "tenant-001",
        roles: ["employee"],
        workspaceRole: { id: "r-cashier", name: "Cashier", isSystem: true },
        permissions: [
          "pos.dashboard.view",
          "pos.terminal.view",
          "pos.sales.create",
          "inventory.products.view",
          "finance.invoices.view",
        ],
        allowedDashboards: ["pos"],
        enabledModules: allModules,
      });

      expect(ctx.defaultDashboardRoute).toBe("/sales-dashboard");
      expect(ctx.workspaceModes.map((m) => [m.id, m.label, m.route])).toEqual([
        ["pos", "Cashier", "/sales-dashboard"],
        ["employee", "Employee Mode", "/me/dashboard"],
      ]);
    });

    it("dynamically promotes a plain Employee to [Manager, Employee] when DB reports directReportsCount > 0", () => {
      const ctx = resolveUserRoleDashboardContext({
        tenantId: "tenant-001",
        roles: ["employee"],
        workspaceRole: { id: "r-emp", name: "Employee", isSystem: true },
        permissions: ["me.dashboard.view"],
        allowedDashboards: [],
        enabledModules: allModules,
        hasDirectReports: true,
        directReportsCount: 3,
      });

      expect(ctx.defaultDashboardRoute).toBe("/me/team");
      expect(ctx.canSwitchModes).toBe(true);
      expect(ctx.workspaceModes.map((m) => m.id)).toEqual(["manager", "employee"]);
    });

    it("keeps plain Employee (even with real DB self-service hrm/project/support permissions) strictly on /me/dashboard with canSwitchModes=false", () => {
      const ctx = resolveUserRoleDashboardContext({
        tenantId: "tenant-001",
        roles: ["employee"],
        workspaceRole: { id: "r-emp", name: "Employee", isSystem: false },
        permissions: [
          "project.dashboard.view",
          "project.projects.view",
          "project.tasks.view",
          "project.tasks.create",
          "project.tasks.edit",
          "hrm.dashboard.view",
          "hrm.attendance.view",
          "hrm.attendance.create",
          "hrm.leave.view",
          "hrm.leave.create",
          "support.tickets.view",
          "support.tickets.create",
        ],
        allowedDashboards: ["hrm", "project"],
        enabledModules: allModules,
        hasDirectReports: false,
        directReportsCount: 0,
      });

      expect(ctx.defaultDashboardRoute).toBe("/me/dashboard");
      expect(ctx.canSwitchModes).toBe(false);
      expect(ctx.workspaceModes.map((m) => m.id)).toEqual(["employee"]);
    });

    it("resolves Store Manager with read-only hrm.dashboard.view strictly to /pos-dashboard (NEVER HR Mode)", () => {
      const ctx = resolveUserRoleDashboardContext({
        tenantId: "tenant-001",
        roles: ["manager"],
        workspaceRole: { id: "r-sm-real", name: "Store Manager", isSystem: true },
        permissions: [
          "pos.dashboard.view",
          "pos.approvals.manage",
          "inventory.dashboard.view",
          "inventory.products.create",
          "crm.dashboard.view",
          "finance.dashboard.view",
          "hrm.dashboard.view",
          "hrm.employees.view",
          "hrm.sensitive.view",
          "hrm.attendance.view",
          "hrm.leave.view",
          "hrm.payroll.view",
        ],
        allowedDashboards: ["hrm", "pos", "inventory", "crm", "finance"],
        enabledModules: allModules,
      });

      expect(ctx.defaultDashboardRoute).toBe("/pos-dashboard");
      expect(ctx.workspaceModes.map((m) => m.id)).toEqual(["pos", "crm", "finance", "manager", "employee"]);
      expect(ctx.workspaceModes.some((m) => m.id === "hr")).toBe(false);
    });
  });
});
