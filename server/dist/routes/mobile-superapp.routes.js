"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mobileSuperappRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const branding_resolver_service_1 = require("../services/branding/branding-resolver.service");
const prisma_1 = require("../prisma");
const mobile_superapp_service_1 = require("../services/mobile-superapp.service");
const credential_vault_service_1 = require("../services/security/credential-vault.service");
exports.mobileSuperappRouter = (0, express_1.Router)();
// Guard every Mobile Super-App endpoint with JWT auth and strict tenant context isolation
exports.mobileSuperappRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
function extractCallerContext(req) {
    const tenantId = req.user?.tenantId || req.tenantId || null;
    const userId = req.user?.userId || req.user?.id || null;
    const rawRoles = Array.isArray(req.user?.roles) ? [...req.user.roles] : [];
    if (req.user?.workspaceRole && !rawRoles.includes(req.user.workspaceRole)) {
        rawRoles.push(req.user.workspaceRole);
    }
    const permissions = Array.isArray(req.user?.permissions)
        ? [...req.user.permissions]
        : [];
    return { tenantId, userId, roles: rawRoles, permissions };
}
function handleRouteError(res, err, fallbackMessage) {
    if (err instanceof mobile_superapp_service_1.MobileSuperappError) {
        return res.status(err.statusCode).json({
            error: err.message,
            code: err.code,
        });
    }
    if (err instanceof credential_vault_service_1.CredentialVaultError) {
        return res.status(400).json({
            error: err.message,
            code: err.code,
        });
    }
    console.error("[MobileSuperappRoutes Error]:", err);
    return res.status(500).json({
        error: fallbackMessage,
        code: "INTERNAL_ERROR",
    });
}
async function resolveSafeTenantBranding(tenantId) {
    const db = prisma_1.rawPrisma || prisma_1.prisma;
    if (typeof db?.tenant?.findUnique !== "function") {
        return {};
    }
    try {
        const resolved = await (0, branding_resolver_service_1.resolveBranding)({ scope: "TENANT", tenantId });
        return {
            tenantName: resolved?.appName || undefined,
            primaryColor: resolved?.primaryColor || undefined,
            timezone: resolved?.locale?.timezone || undefined,
        };
    }
    catch {
        return {};
    }
}
/**
 * GET /api/v1/mobile/bootstrap (and /api/mobile/bootstrap)
 * Computes the user's dynamic RBAC + tenant-entitled Super-App module manifest.
 */
exports.mobileSuperappRouter.get("/bootstrap", async (req, res) => {
    try {
        const { tenantId, userId, roles, permissions } = extractCallerContext(req);
        if (!tenantId || !userId) {
            return res.status(403).json({
                error: "Forbidden: Valid authenticated tenant and user context required.",
                code: "MISSING_CONTEXT",
            });
        }
        const [entitledSlugs, branding] = await Promise.all([
            mobile_superapp_service_1.MobileSuperappService.resolveTenantEntitlements(tenantId),
            resolveSafeTenantBranding(tenantId),
        ]);
        const manifest = await mobile_superapp_service_1.MobileSuperappService.buildBootstrapManifest({
            tenantId,
            userId,
            roles,
            permissions,
            entitledSlugs,
            tenantName: branding.tenantName,
            primaryColor: branding.primaryColor,
            timezone: branding.timezone,
        });
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        return res.status(200).json(manifest);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to compute mobile Super-App bootstrap manifest.");
    }
});
/**
 * POST /api/v1/mobile/sync-offline-punches
 * GPS-validated, idempotently deduplicated offline attendance punch synchronization.
 */
exports.mobileSuperappRouter.post("/sync-offline-punches", async (req, res) => {
    try {
        const { tenantId, userId } = extractCallerContext(req);
        if (!tenantId || !userId) {
            return res.status(403).json({
                error: "Forbidden: Valid authenticated tenant and user context required.",
                code: "MISSING_CONTEXT",
            });
        }
        const punches = Array.isArray(req.body) ? req.body : req.body?.punches;
        if (!Array.isArray(punches)) {
            return res.status(400).json({
                error: "Request body must provide a 'punches' array.",
                code: "INVALID_INPUT",
            });
        }
        const summary = await mobile_superapp_service_1.MobileSuperappService.syncOfflinePunches(tenantId, userId, punches);
        return res.status(200).json(summary);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to synchronize offline attendance punches.");
    }
});
/**
 * GET /api/v1/mobile/push/devices
 * Lists the authenticated user's registered push devices with strictly masked tokens.
 */
exports.mobileSuperappRouter.get("/push/devices", async (req, res) => {
    try {
        const { tenantId, userId } = extractCallerContext(req);
        if (!tenantId || !userId) {
            return res.status(403).json({
                error: "Forbidden: Valid authenticated tenant and user context required.",
                code: "MISSING_CONTEXT",
            });
        }
        const devices = await mobile_superapp_service_1.MobileSuperappService.listPushDevices(tenantId, userId);
        return res.status(200).json({ devices, total: devices.length });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to list registered push devices.");
    }
});
/**
 * POST /api/v1/mobile/push/register
 * Validates Expo/FCM/APNs push token, encrypts via CredentialVaultService (tenant AAD),
 * and returns a strictly masked device registration.
 */
exports.mobileSuperappRouter.post("/push/register", async (req, res) => {
    try {
        const { tenantId, userId } = extractCallerContext(req);
        if (!tenantId || !userId) {
            return res.status(403).json({
                error: "Forbidden: Valid authenticated tenant and user context required.",
                code: "MISSING_CONTEXT",
            });
        }
        const { deviceId, platform, pushToken, appVersion, deviceName } = req.body || {};
        const registration = await mobile_superapp_service_1.MobileSuperappService.registerPushDevice(tenantId, userId, {
            deviceId,
            platform,
            pushToken,
            appVersion,
            deviceName,
        });
        return res.status(201).json(registration);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to register mobile push device.");
    }
});
/**
 * DELETE /api/v1/mobile/push/:deviceId
 * Unregisters a push device belonging strictly to the authenticated tenant & user.
 */
exports.mobileSuperappRouter.delete("/push/:deviceId", async (req, res) => {
    try {
        const { tenantId, userId } = extractCallerContext(req);
        if (!tenantId || !userId) {
            return res.status(403).json({
                error: "Forbidden: Valid authenticated tenant and user context required.",
                code: "MISSING_CONTEXT",
            });
        }
        const result = await mobile_superapp_service_1.MobileSuperappService.unregisterPushDevice(tenantId, userId, req.params.deviceId);
        return res.status(200).json(result);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to unregister mobile push device.");
    }
});
/**
 * GET /api/v1/mobile/approvals/unified
 * Returns cross-module pending (or status-filtered) approvals scoped to tenant & approver RBAC.
 */
exports.mobileSuperappRouter.get("/approvals/unified", async (req, res) => {
    try {
        const { tenantId, userId, roles, permissions } = extractCallerContext(req);
        if (!tenantId || !userId) {
            return res.status(403).json({
                error: "Forbidden: Valid authenticated tenant and user context required.",
                code: "MISSING_CONTEXT",
            });
        }
        const rawStatus = typeof req.query.status === "string" ? req.query.status.trim().toLowerCase() : undefined;
        let status;
        if (rawStatus !== undefined && rawStatus !== "") {
            if (rawStatus !== "pending" &&
                rawStatus !== "approved" &&
                rawStatus !== "rejected" &&
                rawStatus !== "all") {
                return res.status(400).json({
                    error: "Invalid status filter. Expected 'pending', 'approved', 'rejected', or 'all'.",
                    code: "INVALID_INPUT",
                });
            }
            status = rawStatus;
        }
        const result = await mobile_superapp_service_1.MobileSuperappService.listUnifiedApprovals(tenantId, userId, {
            roles,
            permissions,
            status,
        });
        return res.status(200).json({
            items: result.items,
            approvals: result.items,
            summary: result.summary,
            canApprove: result.canApprove,
        });
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to load unified mobile approvals.");
    }
});
/**
 * POST /api/v1/mobile/approvals/:id/decision
 * Processes an idempotent approve/reject decision (HTTP 409 ALREADY_DECIDED on double decision)
 * with strict cross-tenant isolation.
 */
exports.mobileSuperappRouter.post("/approvals/:id/decision", async (req, res) => {
    try {
        const { tenantId, userId, roles, permissions } = extractCallerContext(req);
        if (!tenantId || !userId) {
            return res.status(403).json({
                error: "Forbidden: Valid authenticated tenant and user context required.",
                code: "MISSING_CONTEXT",
            });
        }
        const { decision, comment } = req.body || {};
        const updated = await mobile_superapp_service_1.MobileSuperappService.decideApproval(tenantId, req.params.id, {
            actorId: userId,
            decision,
            comment,
            roles,
            permissions,
        });
        return res.status(200).json(updated);
    }
    catch (err) {
        return handleRouteError(res, err, "Failed to process mobile approval decision.");
    }
});
