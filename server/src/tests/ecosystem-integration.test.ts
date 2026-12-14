import { describe, it, expect, vi, beforeEach } from "vitest";

const mockSettingFindFirst = vi.fn();
const mockSubscriptionPlanFindUnique = vi.fn();
const mockSubscriptionPlanFindFirst = vi.fn();
const mockTenantSubscriptionFindUnique = vi.fn();
const mockTenantModuleFindMany = vi.fn();
const mockTenantModuleCreate = vi.fn();
const mockTenantModuleUpdate = vi.fn();
const mockTenantAddonUpsert = vi.fn();
const mockTenantAddonFindMany = vi.fn();
const mockTenantAddonUpdate = vi.fn();
const mockPermissionFindMany = vi.fn();
const mockWorkspaceRoleFindFirst = vi.fn();
const mockWorkspaceRoleFindMany = vi.fn();
const mockRolePermissionCreateMany = vi.fn();
const mockNotificationDeleteMany = vi.fn();

vi.mock("../prisma", () => {
  const mockDb = {
    setting: {
      findFirst: (...args: any[]) => mockSettingFindFirst(...args),
    },
    subscriptionPlan: {
      findUnique: (...args: any[]) => mockSubscriptionPlanFindUnique(...args),
      findFirst: (...args: any[]) => mockSubscriptionPlanFindFirst(...args),
    },
    tenantSubscription: {
      findUnique: (...args: any[]) => mockTenantSubscriptionFindUnique(...args),
    },
    tenantModule: {
      findMany: (...args: any[]) => mockTenantModuleFindMany(...args),
      create: (...args: any[]) => mockTenantModuleCreate(...args),
      update: (...args: any[]) => mockTenantModuleUpdate(...args),
    },
    tenantAddon: {
      upsert: (...args: any[]) => mockTenantAddonUpsert(...args),
      findMany: (...args: any[]) => mockTenantAddonFindMany(...args),
      update: (...args: any[]) => mockTenantAddonUpdate(...args),
    },
    permission: {
      findMany: (...args: any[]) => mockPermissionFindMany(...args),
    },
    workspaceRole: {
      findFirst: (...args: any[]) => mockWorkspaceRoleFindFirst(...args),
      findMany: (...args: any[]) => mockWorkspaceRoleFindMany(...args),
    },
    rolePermission: {
      createMany: (...args: any[]) => mockRolePermissionCreateMany(...args),
    },
    notification: {
      deleteMany: (...args: any[]) => mockNotificationDeleteMany(...args),
    },
  };
  return {
    prisma: mockDb,
    rawPrisma: mockDb,
  };
});

vi.mock("../lib/hrm-permissions-catalog", () => ({
  ensureHrmPermissionsSeeded: vi.fn().mockResolvedValue(undefined),
  HR_DEFAULT_PERMISSION_CODES: ["hrm.dashboard.view", "hrm.employees.view"],
}));

vi.mock("../middleware/auth", () => ({
  invalidateAuthCache: vi.fn(),
}));

vi.mock("../services/workspace-policy.service", () => ({
  invalidateWorkspacePolicyCache: vi.fn(),
}));

import {
  resolveDefaultSignupPlan,
  syncTenantEntitlementsAndRoles,
} from "../services/tenant-lifecycle-sync.service.js";
import { SUPPORTED_CONNECTORS } from "../services/integration-hub.service.js";
import { resolveTenantId } from "../lib/tenant.js";
import { NotificationService } from "../services/notification.service.js";

describe("SaaS Ecosystem Lifecycle & Integration Bridges", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTenantModuleFindMany.mockResolvedValue([]);
    mockTenantModuleCreate.mockResolvedValue({});
    mockTenantModuleUpdate.mockResolvedValue({});
    mockTenantAddonUpsert.mockResolvedValue({});
    mockTenantAddonFindMany.mockResolvedValue([]);
    mockTenantAddonUpdate.mockResolvedValue({});
    mockPermissionFindMany.mockResolvedValue([]);
    mockWorkspaceRoleFindFirst.mockResolvedValue(null);
    mockWorkspaceRoleFindMany.mockResolvedValue([]);
    mockRolePermissionCreateMany.mockResolvedValue({ count: 0 });
  });

  it("resolves the configured default signup plan from PLATFORM billing settings", async () => {
    mockSettingFindFirst.mockResolvedValue({ valueJson: { planId: "plan-custom-pro" } });
    mockSubscriptionPlanFindUnique.mockResolvedValue({
      id: "plan-custom-pro",
      name: "Custom Pro",
      status: "active",
      trialDays: 21,
    });

    const res = await resolveDefaultSignupPlan();
    expect(res.configuredDefaultPlanId).toBe("plan-custom-pro");
    expect(res.plan?.id).toBe("plan-custom-pro");
    expect(res.plan?.trialDays).toBe(21);
  });

  it("syncs plan core modules, included add-ons, downgrades old plan add-ons, and populates default role permissions", async () => {
    mockSubscriptionPlanFindUnique.mockResolvedValue({
      id: "plan-growth",
      includedCoreModules: ["crm", "projects"],
      includedAddonIds: ["whatsapp-alerts", "slack"],
    });

    mockTenantAddonFindMany.mockResolvedValue([
      { id: "old-1", addonSlug: "whatsapp-alerts", plan: "plan_included" },
      { id: "old-2", addonSlug: "biometric-sync", plan: "plan_included" },
    ]);

    mockPermissionFindMany.mockResolvedValue([
      { id: "p-hrm", code: "hrm.dashboard.view", module: "hrm" },
      { id: "p-proj", code: "project.tasks.view", module: "project" },
      { id: "p-fin", code: "finance.invoices.view", module: "finance" },
    ]);

    mockWorkspaceRoleFindFirst.mockImplementation(async ({ where }: any) => {
      if (where.name === "Employee" || where.name?.equals === "Employee") return { id: "role-emp", name: "Employee" };
      if (where.name === "Workspace Admin") return { id: "role-admin", name: "Workspace Admin" };
      return null;
    });
    mockWorkspaceRoleFindMany.mockResolvedValue([{ id: "role-hr", name: "HR Manager" }]);

    const res = await syncTenantEntitlementsAndRoles("tenant-abc", {
      planId: "plan-growth",
      syncRoles: true,
    });

    expect(res.enabledCoreModules).toEqual(expect.arrayContaining(["hrms", "crm", "projects"]));
    expect(res.enabledCoreModules).not.toContain("finance");
    expect(res.syncedAddonSlugs).toEqual(["whatsapp-alerts", "slack"]);

    // Old addon biometric-sync removed from plan_included must be disabled
    expect(mockTenantAddonUpdate).toHaveBeenCalledWith({
      where: { id: "old-2" },
      data: { status: "disabled" },
    });

    // Employee role receives default perms filtered strictly to enabled core modules
    const empCall = mockRolePermissionCreateMany.mock.calls.find(
      ([arg]: any) => arg.data?.[0]?.roleId === "role-emp"
    );
    expect(empCall).toBeTruthy();
    const empPermIds = empCall![0].data.map((d: any) => d.permissionId);
    expect(empPermIds).toContain("p-hrm");
    expect(empPermIds).toContain("p-proj");
    expect(empPermIds).not.toContain("p-fin");

    // HR role receives HRM + enabled-module project permissions (excluding unenabled finance)
    const hrCall = mockRolePermissionCreateMany.mock.calls.find(
      ([arg]: any) => arg.data?.[0]?.roleId === "role-hr"
    );
    expect(hrCall).toBeTruthy();
    const hrPermIds = hrCall![0].data.map((d: any) => d.permissionId);
    expect(hrPermIds).toContain("p-hrm");
    expect(hrPermIds).toContain("p-proj");
    expect(hrPermIds).not.toContain("p-fin");
  });

  it("registers all TenantIntegrationsStudio workspace connectors in SUPPORTED_CONNECTORS", () => {
    for (const id of [
      "slack",
      "telegram",
      "twilio",
      "google-workspace",
      "tally",
      "razorpay",
      "stripe",
      "github",
      "zkteco",
      "webhook-gateway",
      "clickup",
      "asana",
      "wrike",
    ] as const) {
      expect(SUPPORTED_CONNECTORS[id]).toBeDefined();
      expect(SUPPORTED_CONNECTORS[id].id).toBe(id);
    }
  });

  it("enforces strict tenant isolation in resolveTenantId by rejecting default or empty tenantId", () => {
    const status = vi.fn().mockReturnThis();
    const json = vi.fn().mockReturnThis();
    const res: any = { status, json };

    expect(resolveTenantId({ user: { tenantId: "default" } } as any, res)).toBeNull();
    expect(status).toHaveBeenCalledWith(403);

    status.mockClear();
    expect(resolveTenantId({ user: {} } as any, res)).toBeNull();
    expect(status).toHaveBeenCalledWith(403);

    expect(resolveTenantId({ user: { tenantId: "org-123" } } as any, res)).toBe("org-123");
  });

  it("deletes notifications strictly scoped to (tenantId, userId) in NotificationService.clearAll", async () => {
    mockNotificationDeleteMany.mockResolvedValue({ count: 4 });
    const out = await NotificationService.clearAll("tenant-x", "user-y");
    expect(mockNotificationDeleteMany).toHaveBeenCalledWith({
      where: { tenantId: "tenant-x", userId: "user-y" },
    });
    expect(out).toEqual({ count: 4 });
  });
});
