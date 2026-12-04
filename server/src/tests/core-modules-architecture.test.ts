import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  CORE_MODULES,
  resolveCoreModuleKey,
  getAddonParentCoreModule,
} from "../lib/core-modules.js";

const mockFindUniqueCms = vi.fn();
const mockFindManyTenantModules = vi.fn();
const mockFindFirstSubscription = vi.fn();
const mockFindManyTenantAddons = vi.fn();

vi.mock("../prisma", () => ({
  rawPrisma: {
    cmsPage: {
      findUnique: (...args: any[]) => mockFindUniqueCms(...args),
    },
    tenantModule: {
      findMany: (...args: any[]) => mockFindManyTenantModules(...args),
    },
    tenantSubscription: {
      findFirst: (...args: any[]) => mockFindFirstSubscription(...args),
    },
    tenantAddon: {
      findMany: (...args: any[]) => mockFindManyTenantAddons(...args),
    },
  },
  prisma: {},
}));

import {
  resolveTenantCoreModules,
  isAddonParentCoreModuleActive,
  expandEnabledModuleKeys,
  invalidateGlobalCoreModuleCache,
} from "../services/core-modules.service.js";

describe("Core Application Modules & Add-on Layering Architecture", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invalidateGlobalCoreModuleCache();
    mockFindUniqueCms.mockResolvedValue(null);
    mockFindManyTenantModules.mockResolvedValue([]);
    mockFindFirstSubscription.mockResolvedValue(null);
    mockFindManyTenantAddons.mockResolvedValue([]);
  });

  it("defines all 6 canonical Core Modules and normalizes legacy aliases", () => {
    expect(CORE_MODULES.map((m) => m.key)).toEqual([
      "hrms",
      "crm",
      "projects",
      "commerce",
      "finance",
      "support",
    ]);

    expect(resolveCoreModuleKey("hrm")).toBe("hrms");
    expect(resolveCoreModuleKey("product_crm")).toBe("crm");
    expect(resolveCoreModuleKey("project")).toBe("projects");
    expect(resolveCoreModuleKey("pos")).toBe("commerce");
    expect(resolveCoreModuleKey("inventory")).toBe("commerce");
    expect(resolveCoreModuleKey("procurement")).toBe("commerce");
    expect(resolveCoreModuleKey("ecommerce")).toBe("commerce");
    expect(resolveCoreModuleKey("accounting")).toBe("finance");
    expect(resolveCoreModuleKey("helpdesk")).toBe("support");
  });

  it("maps Layer-2 Add-ons to their parent Core Module and keeps platform utilities independent", () => {
    expect(getAddonParentCoreModule("biometric-sync")).toBe("hrms");
    expect(getAddonParentCoreModule("google-leads")).toBe("crm");
    expect(getAddonParentCoreModule("team-workload")).toBe("projects");
    expect(getAddonParentCoreModule("woocommerce-sync")).toBe("commerce");
    expect(getAddonParentCoreModule("shopify-sync")).toBe("commerce");
    expect(getAddonParentCoreModule("tally-importer")).toBe("finance");
    expect(getAddonParentCoreModule("ai-assistant")).toBe("support");
    expect(getAddonParentCoreModule("two-factor-auth")).toBeNull();
  });

  it("enables all 6 Core Modules by default when no global/tenant restriction exists", async () => {
    const resolved = await resolveTenantCoreModules("tenant-1");
    expect(resolved).toHaveLength(6);
    expect(resolved.every((m) => m.effectiveEnabled && m.entitled && m.source === "default")).toBe(true);

    const expanded = expandEnabledModuleKeys(resolved);
    expect(expanded).toContain("hrms");
    expect(expanded).toContain("crm");
    expect(expanded).toContain("projects");
    expect(expanded).toContain("commerce");
    expect(expanded).toContain("pos");
    expect(expanded).toContain("finance");
    expect(expanded).toContain("support");
  });

  it("enforces Super Admin force_disabled override even when Tenant purchased or enabled the module", async () => {
    mockFindManyTenantModules.mockResolvedValue([
      {
        tenantId: "tenant-1",
        moduleKey: "finance",
        isEnabled: true,
        superAdminOverride: "force_disabled",
        source: "purchased",
      },
    ]);

    const resolved = await resolveTenantCoreModules("tenant-1");
    const finance = resolved.find((m) => m.key === "finance")!;
    expect(finance.effectiveEnabled).toBe(false);
    expect(finance.entitled).toBe(false);
    expect(finance.canToggle).toBe(false);
    expect(finance.canPurchase).toBe(false);
    expect(finance.source).toBe("disabled_by_superadmin");

    // Child add-on tally-importer must suspend cleanly when Finance is disabled
    const addonCheck = await isAddonParentCoreModuleActive("tenant-1", "tally-importer");
    expect(addonCheck.active).toBe(false);
    expect(addonCheck.parentCoreModule).toBe("finance");

    // Cross-cutting platform add-on remains active
    const twoFaCheck = await isAddonParentCoreModuleActive("tenant-1", "two-factor-auth");
    expect(twoFaCheck.active).toBe(true);
  });

  it("gates plan_or_purchase Core Modules until purchased or force-enabled by Super Admin", async () => {
    mockFindUniqueCms.mockResolvedValue({
      content: {
        modules: {
          crm: { globallyAvailable: true, defaultMode: "plan_or_purchase", monthlyPrice: 1499, annualPrice: 14990, currency: "INR" },
          commerce: { globallyAvailable: true, defaultMode: "plan_or_purchase", monthlyPrice: 1999, annualPrice: 19990, currency: "INR" },
          projects: { globallyAvailable: true, defaultMode: "plan_or_purchase", monthlyPrice: 1299, annualPrice: 12990, currency: "INR" },
        },
      },
    });
    mockFindManyTenantModules.mockResolvedValue([
      {
        tenantId: "tenant-1",
        moduleKey: "crm",
        isEnabled: true,
        superAdminOverride: "inherit",
        source: "purchased",
      },
      {
        tenantId: "tenant-1",
        moduleKey: "projects",
        isEnabled: true,
        superAdminOverride: "force_enabled",
        source: "super_admin",
      },
    ]);

    const resolved = await resolveTenantCoreModules("tenant-1");
    const crm = resolved.find((m) => m.key === "crm")!;
    const commerce = resolved.find((m) => m.key === "commerce")!;
    const projects = resolved.find((m) => m.key === "projects")!;

    expect(crm.effectiveEnabled).toBe(true);
    expect(crm.source).toBe("purchased");

    expect(commerce.effectiveEnabled).toBe(false);
    expect(commerce.entitled).toBe(false);
    expect(commerce.canPurchase).toBe(true);
    expect(commerce.source).toBe("locked_unpurchased");

    expect(projects.effectiveEnabled).toBe(true);
    expect(projects.source).toBe("super_admin");
  });
});
