import { describe, it, expect, vi, beforeEach } from "vitest";

const mockAddonFindMany = vi.fn();
const mockTenantAddonFindFirst = vi.fn();
const mockTenantSubscriptionFindFirst = vi.fn();
const mockTenantModuleFindMany = vi.fn();

vi.mock("../prisma", () => {
  const mockDb = {
    addon: {
      findMany: (...args: any[]) => mockAddonFindMany(...args),
    },
    tenantAddon: {
      findFirst: (...args: any[]) => mockTenantAddonFindFirst(...args),
    },
    tenantSubscription: {
      findFirst: (...args: any[]) => mockTenantSubscriptionFindFirst(...args),
    },
    tenantModule: {
      findMany: (...args: any[]) => mockTenantModuleFindMany(...args),
    },
  };
  return {
    prisma: mockDb,
    rawPrisma: mockDb,
  };
});

vi.mock("../services/core-modules.service", () => ({
  resolveTenantCoreModules: vi.fn().mockResolvedValue([
    {
      key: "hrms",
      name: "HR & People",
      globallyAvailable: true,
      superAdminOverride: "inherit",
      entitled: true,
      isEnabled: true,
      effectiveEnabled: true,
      source: "default",
    },
    {
      key: "projects",
      name: "Projects & Delivery",
      globallyAvailable: true,
      superAdminOverride: "inherit",
      entitled: true,
      isEnabled: true,
      effectiveEnabled: true,
      source: "plan",
    },
  ]),
}));

import { checkTenantEntitlement } from "../middleware/entitlements.js";
import {
  resolveEffectivePermissions,
  isEffectivePermissionGranted,
  ROLE_PERMISSION_TEMPLATES,
} from "../lib/permission-matcher.js";
import { invalidateAuthCache, authAccountCache } from "../middleware/auth.js";

describe("Enterprise Add-on Master Control & Entitlement Resolution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTenantModuleFindMany.mockResolvedValue([]);
    mockTenantSubscriptionFindFirst.mockResolvedValue(null);
  });

  it("Test A: Org-level force_disabled blocks Organization A without affecting Organization B", async () => {
    mockAddonFindMany.mockResolvedValue([{ slug: "ai-document", status: "active", name: "AI Document" }]);
    mockTenantAddonFindFirst.mockImplementation(async ({ where }: any) => {
      if (where.tenantId === "org-a") {
        return {
          id: "ta-a",
          tenantId: "org-a",
          addonSlug: "ai-document",
          status: "active",
          plan: "standard",
          superAdminOverride: "force_disabled",
          superAdminOverrideReason: "Compliance hold for Org A",
          features: { source: "PURCHASED" },
        };
      }
      if (where.tenantId === "org-b") {
        return {
          id: "ta-b",
          tenantId: "org-b",
          addonSlug: "ai-document",
          status: "active",
          plan: "standard",
          superAdminOverride: "inherit",
          features: { source: "PURCHASED" },
        };
      }
      return null;
    });

    const orgARes = await checkTenantEntitlement("org-a", "ai-document");
    const orgBRes = await checkTenantEntitlement("org-b", "ai-document");

    expect(orgARes.entitled).toBe(false);
    expect(orgARes.status).toBe("super_admin_disabled");
    expect(orgARes.reason).toContain("Compliance hold");

    expect(orgBRes.entitled).toBe(true);
    expect(orgBRes.status).toBe("active");
  });

  it("Test B: Disabling Planning Studio blocks only Planning Studio; unrelated add-ons stay active", async () => {
    mockAddonFindMany.mockResolvedValue([{ slug: "planning", status: "active" }]);
    mockTenantAddonFindFirst.mockImplementation(async ({ where }: any) => {
      const slugs: string[] = where.addonSlug?.in || [];
      if (slugs.includes("planning")) {
        return {
          tenantId: "org-a",
          addonSlug: "planning",
          status: "active",
          superAdminOverride: "force_disabled",
        };
      }
      if (slugs.includes("smart-attendance") || slugs.includes("webhook")) {
        return {
          tenantId: "org-a",
          addonSlug: slugs[0],
          status: "active",
          superAdminOverride: "inherit",
        };
      }
      return null;
    });

    const planningRes = await checkTenantEntitlement("org-a", "planning");
    const smartRes = await checkTenantEntitlement("org-a", "smart-attendance");
    const webhookRes = await checkTenantEntitlement("org-a", "webhook");

    expect(planningRes.entitled).toBe(false);
    expect(planningRes.status).toBe("super_admin_disabled");
    expect(smartRes.entitled).toBe(true);
    expect(webhookRes.entitled).toBe(true);
  });

  it("Test C: Platform-wide Addon disable blocks all tenant organizations even with active subscriptions", async () => {
    mockAddonFindMany.mockResolvedValue([{ slug: "ai-document", status: "disabled", name: "AI Document" }]);
    mockTenantAddonFindFirst.mockResolvedValue({
      tenantId: "org-b",
      addonSlug: "ai-document",
      status: "active",
      superAdminOverride: "inherit",
      features: { source: "PURCHASED" },
    });

    const res = await checkTenantEntitlement("org-b", "ai-document");
    expect(res.entitled).toBe(false);
    expect(res.status).toBe("platform_disabled");
  });

  it("Test D: Re-enabling / restoring override to inherit immediately restores prior purchased entitlement", async () => {
    mockAddonFindMany.mockResolvedValue([{ slug: "ai-document", status: "active", name: "AI Document" }]);
    mockTenantAddonFindFirst.mockResolvedValue({
      tenantId: "org-a",
      addonSlug: "ai-document",
      status: "active",
      plan: "standard",
      superAdminOverride: "inherit",
      features: { source: "PURCHASED" },
    });

    const restored = await checkTenantEntitlement("org-a", "ai-document");
    expect(restored.entitled).toBe(true);
    expect(restored.status).toBe("active");
  });
});

describe("Advanced RBAC, Record Scopes & Individual User Overrides (Deny Precedence)", () => {
  it("Test E & F: Explicit DENY overrides both Role grant and Explicit ALLOW", () => {
    const res = resolveEffectivePermissions({
      rolePermissions: ["project.tasks.view", "project.tasks.create", "project.tasks.delete"],
      roleScopes: { "project.tasks.view": "department" },
      overrides: [
        { code: "project.tasks.delete", effect: "ALLOW", scope: "tenant" },
        { code: "project.tasks.delete", effect: "DENY", scope: "tenant" },
      ],
    });

    expect(res.deniedPermissions).toContain("project.tasks.delete");
    expect(res.grantedPermissions).not.toContain("project.tasks.delete");
    expect(
      isEffectivePermissionGranted("project.tasks.delete", res.grantedPermissions, res.deniedPermissions),
    ).toBe(false);
    expect(
      isEffectivePermissionGranted("project.tasks.create", res.grantedPermissions, res.deniedPermissions),
    ).toBe(true);
    expect(res.permissionScopes["project.tasks.view"]).toBe("department");
  });

  it("Test G & H: Explicit ALLOW grants permission with custom scope, and ignores expired overrides", () => {
    const pastDate = new Date(Date.now() - 86_400_000);
    const res = resolveEffectivePermissions({
      rolePermissions: ["me.dashboard.view"],
      overrides: [
        { code: "crm.leads.export", effect: "ALLOW", scope: "team" },
        { code: "finance.invoices.delete", effect: "ALLOW", scope: "tenant", expiresAt: pastDate },
      ],
    });

    expect(
      isEffectivePermissionGranted("crm.leads.export", res.grantedPermissions, res.deniedPermissions),
    ).toBe(true);
    expect(res.permissionScopes["crm.leads.export"]).toBe("team");
    expect(
      isEffectivePermissionGranted("finance.invoices.delete", res.grantedPermissions, res.deniedPermissions),
    ).toBe(false);
  });

  it("Test I: Auth cache invalidation clears user/tenant sessions cleanly without leaking other tenants", () => {
    authAccountCache.set("user-1:tenant-a", {
      account: { id: "user-1" },
      userPermissions: ["project.tasks.create"],
      expiresAt: Date.now() + 60_000,
    });
    authAccountCache.set("user-2:tenant-b", {
      account: { id: "user-2" },
      userPermissions: ["project.tasks.create"],
      expiresAt: Date.now() + 60_000,
    });

    invalidateAuthCache("user-1", "tenant-a");

    expect(authAccountCache.has("user-1:tenant-a")).toBe(false);
    expect(authAccountCache.has("user-2:tenant-b")).toBe(true);
  });

  it("Exposes canonical enterprise role permission templates", () => {
    const keys = ROLE_PERMISSION_TEMPLATES.map((t) => t.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "project_manager",
        "sales_manager",
        "hr_admin",
        "finance_manager",
        "support_manager",
        "employee_standard",
      ]),
    );
  });
});
