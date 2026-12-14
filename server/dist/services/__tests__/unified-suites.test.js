"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const mockFindFirstSubscription = vitest_1.vi.fn();
const mockFindManyModules = vitest_1.vi.fn();
const mockFindManyAddons = vitest_1.vi.fn();
const mockFindManySettings = vitest_1.vi.fn();
vitest_1.vi.mock("../../prisma", () => ({
    rawPrisma: {
        tenantSubscription: {
            findFirst: (...args) => mockFindFirstSubscription(...args),
        },
        tenantModule: {
            findMany: (...args) => mockFindManyModules(...args),
        },
        tenantAddon: {
            findMany: (...args) => mockFindManyAddons(...args),
        },
        setting: {
            findMany: (...args) => mockFindManySettings(...args),
        },
    },
    prisma: {},
}));
const unified_catalog_service_1 = require("../unified-catalog.service");
const addons_routes_1 = require("../../routes/addons.routes");
(0, vitest_1.describe)("Unified Enterprise Suites Registry & Entitlement Parity (Plan 1.4)", () => {
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        mockFindFirstSubscription.mockResolvedValue(null);
        mockFindManyModules.mockResolvedValue([]);
        mockFindManyAddons.mockResolvedValue([]);
        mockFindManySettings.mockResolvedValue([]);
    });
    (0, vitest_1.it)("exposes all 18 grouped Unified Enterprise Suites with valid metadata and unique identifiers", () => {
        (0, vitest_1.expect)(unified_catalog_service_1.UNIFIED_ENTERPRISE_SUITES).toHaveLength(18);
        const seenIds = new Set();
        const seenSlugs = new Set();
        const validDomains = new Set(unified_catalog_service_1.UNIFIED_SUITE_DOMAINS);
        for (const suite of unified_catalog_service_1.UNIFIED_ENTERPRISE_SUITES) {
            (0, vitest_1.expect)(seenIds.has(suite.suiteId)).toBe(false);
            (0, vitest_1.expect)(seenSlugs.has(suite.slug)).toBe(false);
            seenIds.add(suite.suiteId);
            seenSlugs.add(suite.slug);
            (0, vitest_1.expect)(validDomains.has(suite.domain)).toBe(true);
            (0, vitest_1.expect)(suite.phase).toBeGreaterThanOrEqual(1);
            (0, vitest_1.expect)(suite.phase).toBeLessThanOrEqual(8);
            (0, vitest_1.expect)(suite.primaryRoute.startsWith("/")).toBe(true);
            (0, vitest_1.expect)(suite.icon.startsWith("ph-")).toBe(true);
            (0, vitest_1.expect)(suite.consolidatedSlugs.length).toBeGreaterThan(0);
            (0, vitest_1.expect)(suite.connectors.length).toBeGreaterThan(0);
            const seenConnectorKeys = new Set();
            for (const conn of suite.connectors) {
                (0, vitest_1.expect)(seenConnectorKeys.has(conn.key)).toBe(false);
                seenConnectorKeys.add(conn.key);
                (0, vitest_1.expect)(conn.icon.startsWith("ph-")).toBe(true);
            }
        }
        // All 6 marketplace domains must be populated
        for (const domain of unified_catalog_service_1.UNIFIED_SUITE_DOMAINS) {
            (0, vitest_1.expect)(unified_catalog_service_1.UNIFIED_ENTERPRISE_SUITES.some((s) => s.domain === domain)).toBe(true);
        }
    });
    (0, vitest_1.it)("resolves unified suites by exact slug, suiteId, and legacy consolidated aliases", () => {
        (0, vitest_1.expect)((0, unified_catalog_service_1.getUnifiedSuiteByExactSlug)("unified-ai-studio")?.suiteId).toBe("suite_02_ai_studio");
        (0, vitest_1.expect)((0, unified_catalog_service_1.getUnifiedSuiteByExactSlug)("suite_10_payment_orchestrator")?.slug).toBe("unified-payment-orchestrator");
        (0, vitest_1.expect)((0, unified_catalog_service_1.findUnifiedSuite)("swot")?.slug).toBe("executive-strategy-studio");
        (0, vitest_1.expect)((0, unified_catalog_service_1.findUnifiedSuite)("porters-five-forces")?.slug).toBe("executive-strategy-studio");
        (0, vitest_1.expect)((0, unified_catalog_service_1.findUnifiedSuite)("ai-document")?.slug).toBe("unified-ai-studio");
        (0, vitest_1.expect)((0, unified_catalog_service_1.findUnifiedSuite)("razorpay-gateway")?.slug).toBe("unified-payment-orchestrator");
        (0, vitest_1.expect)((0, unified_catalog_service_1.findUnifiedSuite)("twilio-sms")?.slug).toBe("omnichannel-messaging-helpdesk-suite");
        (0, vitest_1.expect)((0, unified_catalog_service_1.findUnifiedSuite)("backup-restore")?.slug).toBe("zero-trust-security-sso-suite");
        (0, vitest_1.expect)((0, unified_catalog_service_1.findUnifiedSuite)("biometric-sync")?.slug).toBe("workforce-time-biometric-suite");
        (0, vitest_1.expect)((0, unified_catalog_service_1.findUnifiedSuite)("non-existent-slug-xyz")).toBeUndefined();
    });
    (0, vitest_1.it)("grants backward-compatible suite entitlement when ANY legacy consolidated slug is active", async () => {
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
        const res = await unified_catalog_service_1.UnifiedCatalogService.getUnifiedSuitesForTenant("tenant-legacy-1");
        (0, vitest_1.expect)(res.suites).toHaveLength(18);
        // Core foundation suite is always active
        const foundation = res.suites.find((s) => s.slug === "platform-foundation-hub");
        (0, vitest_1.expect)(foundation.isCoreIncluded).toBe(true);
        (0, vitest_1.expect)(foundation.isEnabled).toBe(true);
        (0, vitest_1.expect)(foundation.canDisable).toBe(false);
        // Legacy "swot" activates Executive Strategy Studio without re-purchasing
        const strategy = res.suites.find((s) => s.slug === "executive-strategy-studio");
        (0, vitest_1.expect)(strategy.isInstalled).toBe(true);
        (0, vitest_1.expect)(strategy.isEnabled).toBe(true);
        (0, vitest_1.expect)(strategy.matchedActiveSlugs).toContain("swot");
        (0, vitest_1.expect)(strategy.allowedAction).toBe("open");
        // Legacy "ai-document" activates Unified Tenant AI Studio
        const aiStudio = res.suites.find((s) => s.slug === "unified-ai-studio");
        (0, vitest_1.expect)(aiStudio.isEnabled).toBe(true);
        (0, vitest_1.expect)(aiStudio.canConfigureConnectors).toBe(true);
        (0, vitest_1.expect)(aiStudio.matchedActiveSlugs).toContain("ai-document");
        // Disabled legacy "razorpay-gateway" puts Payment Orchestrator into disabled state
        const payments = res.suites.find((s) => s.slug === "unified-payment-orchestrator");
        (0, vitest_1.expect)(payments.isInstalled).toBe(true);
        (0, vitest_1.expect)(payments.isDisabled).toBe(true);
        (0, vitest_1.expect)(payments.isEnabled).toBe(false);
        (0, vitest_1.expect)(payments.allowedAction).toBe("enable");
        // Expired trial "learning-lms" does NOT activate Corporate Learning & LMS Suite
        const lms = res.suites.find((s) => s.slug === "corporate-learning-lms-suite");
        (0, vitest_1.expect)(lms.isEnabled).toBe(false);
        (0, vitest_1.expect)(lms.isInstalled).toBe(false);
    });
    (0, vitest_1.it)("applies persisted per-suite connector toggles from tenant settings and computes KPI summary", async () => {
        mockFindManyAddons.mockResolvedValue([
            { addonSlug: "ai-business-advisor", status: "active", trialEndsAt: null, renewsAt: null },
        ]);
        mockFindManySettings.mockResolvedValue([
            {
                key: (0, unified_catalog_service_1.getUnifiedSuiteConnectorSettingKey)("unified-ai-studio"),
                valueJson: {
                    "ai-business-advisor": true,
                    "ai-assistant": false,
                    "ai-image": true,
                },
            },
        ]);
        const aiSuite = await unified_catalog_service_1.UnifiedCatalogService.getUnifiedSuiteForTenant("tenant-conn-1", "unified-ai-studio");
        (0, vitest_1.expect)(aiSuite).not.toBeNull();
        (0, vitest_1.expect)(aiSuite.isEnabled).toBe(true);
        const byKey = new Map(aiSuite.connectors.map((c) => [c.key, c.enabled]));
        (0, vitest_1.expect)(byKey.get("ai-business-advisor")).toBe(true);
        (0, vitest_1.expect)(byKey.get("ai-assistant")).toBe(false);
        (0, vitest_1.expect)(byKey.get("ai-image")).toBe(true);
    });
    (0, vitest_1.it)("marks Sovereign/Growth plan suites as plan-included and ready to install", async () => {
        mockFindFirstSubscription.mockResolvedValue({
            status: "active",
            plan: {
                name: "Enterprise Sovereign",
                slug: "sovereign",
                features: ["All add-ons included"],
                includedAddonIds: ["biometric-sync"],
            },
        });
        const res = await unified_catalog_service_1.UnifiedCatalogService.getUnifiedSuitesForTenant("tenant-sovereign");
        const biometric = res.suites.find((s) => s.slug === "workforce-time-biometric-suite");
        (0, vitest_1.expect)(biometric.isPlanIncluded).toBe(true);
        (0, vitest_1.expect)(biometric.allowedAction).toBe("install");
        (0, vitest_1.expect)(res.summary.totalSuites).toBe(18);
        (0, vitest_1.expect)(res.summary.totalConsolidatedCapabilities).toBeGreaterThanOrEqual(300);
    });
    (0, vitest_1.it)("expands getRelatedSlugs() cleanly for all 18 unified suites while preserving legacy aliases", () => {
        // Legacy aliases preserved
        (0, vitest_1.expect)((0, addons_routes_1.getRelatedSlugs)("woocommerce-sync")).toEqual(vitest_1.expect.arrayContaining(["woocommerce", "woocommerce-sync", "woocommerce-hub"]));
        (0, vitest_1.expect)((0, addons_routes_1.getRelatedSlugs)("biometric-sync")).toEqual(vitest_1.expect.arrayContaining(["biometric", "biometric-sync"]));
        (0, vitest_1.expect)((0, addons_routes_1.getRelatedSlugs)("ai-business-advisor")).toEqual(vitest_1.expect.arrayContaining(["ai-business-advisor", "business-advisor"]));
        // Every single one of the 18 unified suite slugs expands all of its consolidated legacy aliases
        for (const suite of unified_catalog_service_1.UNIFIED_ENTERPRISE_SUITES) {
            const related = (0, addons_routes_1.getRelatedSlugs)(suite.slug);
            (0, vitest_1.expect)(related).toContain(suite.slug);
            for (const legacySlug of suite.consolidatedSlugs) {
                (0, vitest_1.expect)(related).toContain(legacySlug.toLowerCase());
            }
        }
        // Grouped studio aliases resolve cleanly
        (0, vitest_1.expect)((0, addons_routes_1.getRelatedSlugs)("strategy-studio")).toEqual(vitest_1.expect.arrayContaining(["planning", "swot", "pestel", "mckinsey-7s", "porters-five-forces"]));
        (0, vitest_1.expect)((0, addons_routes_1.getRelatedSlugs)("ai-studio")).toEqual(vitest_1.expect.arrayContaining(["ai-business-advisor", "ai-assistant", "ai-document", "ai-ocr"]));
    });
    (0, vitest_1.it)("preserves CANONICAL_CATALOG_REGISTRY backward compatibility", () => {
        (0, vitest_1.expect)(unified_catalog_service_1.CANONICAL_CATALOG_REGISTRY.length).toBeGreaterThanOrEqual(30);
        (0, vitest_1.expect)((0, unified_catalog_service_1.findCanonicalProduct)("starter")?.productType).toBe("BASE_PLAN");
        (0, vitest_1.expect)((0, unified_catalog_service_1.findCanonicalProduct)("pos")?.productType).toBe("STANDALONE_PRODUCT");
        (0, vitest_1.expect)((0, unified_catalog_service_1.findCanonicalProduct)("biometric-sync")?.targetEngine).toBe("addon");
        (0, vitest_1.expect)((0, unified_catalog_service_1.findCanonicalProduct)("ai-business-advisor")?.targetEngine).toBe("addon");
    });
});
