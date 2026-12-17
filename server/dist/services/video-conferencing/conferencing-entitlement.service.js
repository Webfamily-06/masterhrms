"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConferencingEntitlementService = void 0;
const prisma_1 = require("../../prisma");
const provider_registry_1 = require("./provider-registry");
const types_1 = require("./types");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
class ConferencingEntitlementService {
    static async getProviderEntitlement(tenantId, rawProviderId) {
        const providerId = (0, types_1.normalizeVideoProviderId)(rawProviderId);
        if (!providerId) {
            throw new types_1.VideoConferenceError("UNSUPPORTED_PROVIDER", `Unsupported video conferencing provider: ${rawProviderId}`, 400, { providerId: rawProviderId });
        }
        const adapter = provider_registry_1.VideoConferenceProviderRegistry.get(providerId);
        const { addonSlug, addonSlugs, name } = adapter.descriptor;
        const [catalogRows, tenantAddonRows] = await Promise.all([
            prisma.addon.findMany({
                where: { slug: { in: addonSlugs } },
                select: { slug: true, name: true, status: true, priceMonthly: true },
            }),
            prisma.tenantAddon.findMany({
                where: { tenantId, addonSlug: { in: addonSlugs } },
                select: {
                    addonSlug: true,
                    status: true,
                    trialEndsAt: true,
                    renewsAt: true,
                    superAdminOverride: true,
                },
            }),
        ]);
        const catDisabled = catalogRows.length > 0 &&
            catalogRows.some((c) => ["disabled", "retired"].includes(String(c.status || "").toLowerCase()));
        const primaryCatalog = catalogRows.find((c) => c.slug === addonSlug) || catalogRows[0];
        const monthlyPrice = typeof primaryCatalog?.priceMonthly === "number" ? primaryCatalog.priceMonthly : 49;
        if (catDisabled) {
            return {
                providerId,
                addonSlug,
                addonName: primaryCatalog?.name || name,
                catalogStatus: String(primaryCatalog?.status || "disabled"),
                purchasedOrTrial: false,
                entitled: false,
                subscriptionStatus: "disabled",
                expiresAt: null,
                reason: `${name} has been disabled globally by the platform administrator.`,
                monthlyPrice,
                yearlyPrice: Math.round(monthlyPrice * 10),
                currency: "USD",
            };
        }
        if (tenantAddonRows.some((r) => r.superAdminOverride === "force_disabled")) {
            return {
                providerId,
                addonSlug,
                addonName: primaryCatalog?.name || name,
                catalogStatus: String(primaryCatalog?.status || "active"),
                purchasedOrTrial: false,
                entitled: false,
                subscriptionStatus: "suspended",
                expiresAt: null,
                reason: `${name} access is administratively suspended for this workspace.`,
                monthlyPrice,
                yearlyPrice: Math.round(monthlyPrice * 10),
                currency: "USD",
            };
        }
        if (tenantAddonRows.some((r) => r.superAdminOverride === "force_enabled")) {
            return {
                providerId,
                addonSlug,
                addonName: primaryCatalog?.name || name,
                catalogStatus: String(primaryCatalog?.status || "active"),
                purchasedOrTrial: true,
                entitled: true,
                subscriptionStatus: "active",
                expiresAt: null,
                reason: null,
                monthlyPrice,
                yearlyPrice: Math.round(monthlyPrice * 10),
                currency: "USD",
            };
        }
        const now = new Date();
        const activeRow = tenantAddonRows.find((row) => {
            const st = String(row.status || "").toLowerCase();
            if (st === "active") {
                return !(row.renewsAt && now > new Date(row.renewsAt));
            }
            if (st === "trial") {
                return !(row.trialEndsAt && now > new Date(row.trialEndsAt));
            }
            return false;
        });
        if (activeRow) {
            const isTrial = String(activeRow.status).toLowerCase() === "trial";
            const exp = isTrial ? activeRow.trialEndsAt : activeRow.renewsAt;
            return {
                providerId,
                addonSlug,
                addonName: primaryCatalog?.name || name,
                catalogStatus: String(primaryCatalog?.status || "active"),
                purchasedOrTrial: true,
                entitled: true,
                subscriptionStatus: isTrial ? "trial" : "active",
                expiresAt: exp ? new Date(exp).toISOString() : null,
                reason: null,
                monthlyPrice,
                yearlyPrice: Math.round(monthlyPrice * 10),
                currency: "USD",
            };
        }
        const hasExpiredRow = tenantAddonRows.some((row) => {
            const st = String(row.status || "").toLowerCase();
            return ((st === "trial" && row.trialEndsAt && now > new Date(row.trialEndsAt)) ||
                (st === "active" && row.renewsAt && now > new Date(row.renewsAt)) ||
                st === "expired");
        });
        return {
            providerId,
            addonSlug,
            addonName: primaryCatalog?.name || name,
            catalogStatus: String(primaryCatalog?.status || "active"),
            purchasedOrTrial: false,
            entitled: false,
            subscriptionStatus: hasExpiredRow ? "expired" : "not_purchased",
            expiresAt: null,
            reason: hasExpiredRow
                ? `${name} addon subscription or trial has expired. Renew in Addon Marketplace to continue scheduling.`
                : `${name} addon is not purchased for this workspace. Purchase or activate trial in Addon Marketplace.`,
            monthlyPrice,
            yearlyPrice: Math.round(monthlyPrice * 10),
            currency: "USD",
        };
    }
    static async assertEntitled(tenantId, providerId) {
        const state = await this.getProviderEntitlement(tenantId, providerId);
        if (!state.entitled) {
            throw new types_1.VideoConferenceError("ADDON_NOT_ENTITLED", state.reason || `${state.addonName} addon is required.`, 403, {
                providerId: state.providerId,
                details: { addonSlug: state.addonSlug, subscriptionStatus: state.subscriptionStatus },
            });
        }
        return state;
    }
    static async listAllEntitlements(tenantId) {
        const descriptors = provider_registry_1.VideoConferenceProviderRegistry.listDescriptors();
        return Promise.all(descriptors.map((d) => this.getProviderEntitlement(tenantId, d.id)));
    }
}
exports.ConferencingEntitlementService = ConferencingEntitlementService;
