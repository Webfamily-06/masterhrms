import { describe, it, expect, vi, beforeEach } from "vitest";

const mockFindFirstSubscription = vi.fn();
const mockFindManyModules = vi.fn();
const mockFindManyAddons = vi.fn();
const mockFindManySettings = vi.fn();

vi.mock("../../prisma", () => ({
  rawPrisma: {
    tenantSubscription: {
      findFirst: (...args: any[]) => mockFindFirstSubscription(...args),
    },
    tenantModule: {
      findMany: (...args: any[]) => mockFindManyModules(...args),
    },
    tenantAddon: {
      findMany: (...args: any[]) => mockFindManyAddons(...args),
    },
    setting: {
      findMany: (...args: any[]) => mockFindManySettings(...args),
    },
  },
  prisma: {},
}));

import {
  CANONICAL_CATALOG_REGISTRY,
  UNIFIED_ENTERPRISE_SUITES,
  UNIFIED_SUITE_DOMAINS,
  UnifiedCatalogService,
  findCanonicalProduct,
  findUnifiedSuite,
  getUnifiedSuiteByExactSlug,
  getUnifiedSuiteConnectorSettingKey,
} from "../unified-catalog.service";
import { getRelatedSlugs } from "../../routes/addons.routes";

describe("Unified Enterprise Suites Registry & Entitlement Parity (Plan 1.4)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFindFirstSubscription.mockResolvedValue(null);
    mockFindManyModules.mockResolvedValue([]);
    mockFindManyAddons.mockResolvedValue([]);
    mockFindManySettings.mockResolvedValue([]);
  });

  it("exposes all 18 grouped Unified Enterprise Suites with valid metadata and unique identifiers", () => {
    expect(UNIFIED_ENTERPRISE_SUITES).toHaveLength(18);

    const seenIds = new Set<string>();
    const seenSlugs = new Set<string>();
    const validDomains = new Set<string>(UNIFIED_SUITE_DOMAINS);

    for (const suite of UNIFIED_ENTERPRISE_SUITES) {
      expect(seenIds.has(suite.suiteId)).toBe(false);
      expect(seenSlugs.has(suite.slug)).toBe(false);
      seenIds.add(suite.suiteId);
      seenSlugs.add(suite.slug);

      expect(validDomains.has(suite.domain)).toBe(true);
      expect(suite.phase).toBeGreaterThanOrEqual(1);
      expect(suite.phase).toBeLessThanOrEqual(8);
      expect(suite.primaryRoute.startsWith("/")).toBe(true);
      expect(suite.icon.startsWith("ph-")).toBe(true);
      expect(suite.consolidatedSlugs.length).toBeGreaterThan(0);
      expect(suite.connectors.length).toBeGreaterThan(0);

      const seenConnectorKeys = new Set<string>();
      for (const conn of suite.connectors) {
        expect(seenConnectorKeys.has(conn.key)).toBe(false);
        seenConnectorKeys.add(conn.key);
        expect(conn.icon.startsWith("ph-")).toBe(true);
      }
    }

    // All 6 marketplace domains must be populated
    for (const domain of UNIFIED_SUITE_DOMAINS) {
      expect(UNIFIED_ENTERPRISE_SUITES.some((s) => s.domain === domain)).toBe(true);
    }
  });

  it("resolves unified suites by exact slug, suiteId, and legacy consolidated aliases", () => {
    expect(getUnifiedSuiteByExactSlug("unified-ai-studio")?.suiteId).toBe("suite_02_ai_studio");
    expect(getUnifiedSuiteByExactSlug("suite_10_payment_orchestrator")?.slug).toBe(
      "unified-payment-orchestrator"
    );

    expect(findUnifiedSuite("swot")?.slug).toBe("executive-strategy-studio");
    expect(findUnifiedSuite("porters-five-forces")?.slug).toBe("executive-strategy-studio");
    expect(findUnifiedSuite("ai-document")?.slug).toBe("unified-ai-studio");
    expect(findUnifiedSuite("razorpay-gateway")?.slug).toBe("unified-payment-orchestrator");
    expect(findUnifiedSuite("twilio-sms")?.slug).toBe("omnichannel-messaging-helpdesk-suite");
    expect(findUnifiedSuite("backup-restore")?.slug).toBe("zero-trust-security-sso-suite");
    expect(findUnifiedSuite("biometric-sync")?.slug).toBe("workforce-time-biometric-suite");
    expect(findUnifiedSuite("non-existent-slug-xyz")).toBeUndefined();
  });

  it("grants backward-compatible suite entitlement when ANY legacy consolidated slug is active", async () => {
    mockFindManyAddons.mockResolvedValue([
      { addonSlug: "swot", status: "active", trialEndsAt: null, renewsAt: null },
      { addonSlug: "ai-document", status: "active", trialEndsAt: null, renewsAt: null },
      { addonSlug: "razorpay-gateway", status: "disabled", trialEndsAt: null, renewsAt: null },
      {
        addonSlug: "learning-lms",
        status: "trial",
        trialEndsAt: new Date(Date.now() - 86_400_000), // expired yesterday
        renewsAt: null,
      },
    ]);

    const res = await UnifiedCatalogService.getUnifiedSuitesForTenant("tenant-legacy-1");
    expect(res.suites).toHaveLength(18);

    // Core foundation suite is always active
    const foundation = res.suites.find((s) => s.slug === "platform-foundation-hub")!;
    expect(foundation.isCoreIncluded).toBe(true);
    expect(foundation.isEnabled).toBe(true);
    expect(foundation.canDisable).toBe(false);

    // Legacy "swot" activates Executive Strategy Studio without re-purchasing
    const strategy = res.suites.find((s) => s.slug === "executive-strategy-studio")!;
    expect(strategy.isInstalled).toBe(true);
    expect(strategy.isEnabled).toBe(true);
    expect(strategy.matchedActiveSlugs).toContain("swot");
    expect(strategy.allowedAction).toBe("open");

    // Legacy "ai-document" activates Unified Tenant AI Studio
    const aiStudio = res.suites.find((s) => s.slug === "unified-ai-studio")!;
    expect(aiStudio.isEnabled).toBe(true);
    expect(aiStudio.canConfigureConnectors).toBe(true);
    expect(aiStudio.matchedActiveSlugs).toContain("ai-document");

    // Disabled legacy "razorpay-gateway" puts Payment Orchestrator into disabled state
    const payments = res.suites.find((s) => s.slug === "unified-payment-orchestrator")!;
    expect(payments.isInstalled).toBe(true);
    expect(payments.isDisabled).toBe(true);
    expect(payments.isEnabled).toBe(false);
    expect(payments.allowedAction).toBe("enable");

    // Expired trial "learning-lms" does NOT activate Corporate Learning & LMS Suite
    const lms = res.suites.find((s) => s.slug === "corporate-learning-lms-suite")!;
    expect(lms.isEnabled).toBe(false);
    expect(lms.isInstalled).toBe(false);
  });

  it("applies persisted per-suite connector toggles from tenant settings and computes KPI summary", async () => {
    mockFindManyAddons.mockResolvedValue([
      { addonSlug: "ai-business-advisor", status: "active", trialEndsAt: null, renewsAt: null },
    ]);
    mockFindManySettings.mockResolvedValue([
      {
        key: getUnifiedSuiteConnectorSettingKey("unified-ai-studio"),
        valueJson: {
          "ai-business-advisor": true,
          "ai-assistant": false,
          "ai-image": true,
        },
      },
    ]);

    const aiSuite = await UnifiedCatalogService.getUnifiedSuiteForTenant(
      "tenant-conn-1",
      "unified-ai-studio"
    );
    expect(aiSuite).not.toBeNull();
    expect(aiSuite!.isEnabled).toBe(true);

    const byKey = new Map(aiSuite!.connectors.map((c) => [c.key, c.enabled]));
    expect(byKey.get("ai-business-advisor")).toBe(true);
    expect(byKey.get("ai-assistant")).toBe(false);
    expect(byKey.get("ai-image")).toBe(true);
  });

  it("marks Sovereign/Growth plan suites as plan-included and ready to install", async () => {
    mockFindFirstSubscription.mockResolvedValue({
      status: "active",
      plan: {
        name: "Enterprise Sovereign",
        slug: "sovereign",
        features: ["All add-ons included"],
        includedAddonIds: ["biometric-sync"],
      },
    });

    const res = await UnifiedCatalogService.getUnifiedSuitesForTenant("tenant-sovereign");
    const biometric = res.suites.find((s) => s.slug === "workforce-time-biometric-suite")!;
    expect(biometric.isPlanIncluded).toBe(true);
    expect(biometric.allowedAction).toBe("install");
    expect(res.summary.totalSuites).toBe(18);
    expect(res.summary.totalConsolidatedCapabilities).toBeGreaterThanOrEqual(300);
  });

  it("expands getRelatedSlugs() cleanly for all 18 unified suites while preserving legacy aliases", () => {
    // Legacy aliases preserved
    expect(getRelatedSlugs("woocommerce-sync")).toEqual(
      expect.arrayContaining(["woocommerce", "woocommerce-sync", "woocommerce-hub"])
    );
    expect(getRelatedSlugs("biometric-sync")).toEqual(
      expect.arrayContaining(["biometric", "biometric-sync"])
    );
    expect(getRelatedSlugs("ai-business-advisor")).toEqual(
      expect.arrayContaining(["ai-business-advisor", "business-advisor"])
    );

    // Every single one of the 18 unified suite slugs expands all of its consolidated legacy aliases
    for (const suite of UNIFIED_ENTERPRISE_SUITES) {
      const related = getRelatedSlugs(suite.slug);
      expect(related).toContain(suite.slug);
      for (const legacySlug of suite.consolidatedSlugs) {
        expect(related).toContain(legacySlug.toLowerCase());
      }
    }

    // Grouped studio aliases resolve cleanly
    expect(getRelatedSlugs("strategy-studio")).toEqual(
      expect.arrayContaining(["planning", "swot", "pestel", "mckinsey-7s", "porters-five-forces"])
    );
    expect(getRelatedSlugs("ai-studio")).toEqual(
      expect.arrayContaining(["ai-business-advisor", "ai-assistant", "ai-document", "ai-ocr"])
    );
  });

  it("preserves CANONICAL_CATALOG_REGISTRY backward compatibility", () => {
    expect(CANONICAL_CATALOG_REGISTRY.length).toBeGreaterThanOrEqual(30);
    expect(findCanonicalProduct("starter")?.productType).toBe("BASE_PLAN");
    expect(findCanonicalProduct("pos")?.productType).toBe("STANDALONE_PRODUCT");
    expect(findCanonicalProduct("biometric-sync")?.targetEngine).toBe("addon");
    expect(findCanonicalProduct("ai-business-advisor")?.targetEngine).toBe("addon");
  });
});
