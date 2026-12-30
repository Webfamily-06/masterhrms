"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.whatsappEmbeddedSignupRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const tenant_1 = require("../lib/tenant");
const prisma_1 = require("../prisma");
const whatsapp_embedded_signup_service_1 = require("../services/whatsapp-embedded-signup.service");
const WHATSAPP_ADDON_SLUGS = ["whatsapp-alerts", "whatsapp-ess-bot", "whatsapp"];
async function ensureTenantWhatsAppAddonEntitled(target, res) {
    if (target.scope !== "TENANT")
        return true;
    if (!target.tenantId) {
        res.status(400).json({ error: "Tenant context required." });
        return false;
    }
    const db = prisma_1.prisma;
    // @bounded-exception: internal-service-helper — Internal FN ensureTenantWhatsAppAddonEntitled (tenantAddon) requires complete scoped set for transactional/business integrity
    const rows = await db.tenantAddon.findMany({
        where: {
            tenantId: target.tenantId,
            addonSlug: { in: WHATSAPP_ADDON_SLUGS },
            status: { in: ["active", "trial"] },
        },
        select: { status: true, trialEndsAt: true },
    });
    const now = new Date();
    const active = rows.some((r) => !(r.status === "trial" && r.trialEndsAt && now > new Date(r.trialEndsAt)));
    if (!active) {
        res.status(403).json({
            error: "WhatsApp Business add-on is locked for this organization. Please purchase and activate it from Add-ons Marketplace first.",
            code: "ADDON_REQUIRED",
        });
        return false;
    }
    return true;
}
const ADMIN_ROLES = [
    "super_admin",
    "tenant_admin",
    "workspace_admin",
    "admin",
    "company_admin",
    "hr_admin",
    "hr_manager",
    "hr",
];
function requireWhatsAppAdmin(req, res, next) {
    const roles = req.user?.roles || [];
    if (roles.some((r) => ADMIN_ROLES.includes(r)))
        return next();
    return res.status(403).json({ error: "Forbidden: Super Admin, Tenant Admin, or HR Admin access required." });
}
function resolveTargetScope(req, res) {
    const roles = req.user?.roles || [];
    const isSuper = roles.includes("super_admin");
    const requested = String(req.query.scope || req.body?.scope || "").toUpperCase();
    if (requested === "PLATFORM") {
        if (!isSuper) {
            res.status(403).json({ error: "Forbidden: Platform scope requires Super Admin privileges." });
            return null;
        }
        return { scope: "PLATFORM", tenantId: null };
    }
    // If Super Admin calls without impersonating a tenant, default cleanly to PLATFORM scope
    if (isSuper && !req.user?.tenantId && requested !== "TENANT") {
        return { scope: "PLATFORM", tenantId: null };
    }
    const tenantId = (0, tenant_1.resolveTenantId)(req, res);
    if (!tenantId)
        return null;
    return { scope: "TENANT", tenantId };
}
exports.whatsappEmbeddedSignupRouter = (0, express_1.Router)();
exports.whatsappEmbeddedSignupRouter.use(auth_1.requireAuth, requireWhatsAppAdmin);
/**
 * GET /api/whatsapp/embedded-signup/config?scope=PLATFORM|TENANT
 * Returns public Meta Embedded Signup config (App ID, Config ID, OAuth Callback, Webhook URL) + active connection state.
 */
exports.whatsappEmbeddedSignupRouter.get("/config", async (req, res) => {
    try {
        const target = resolveTargetScope(req, res);
        if (!target)
            return;
        const [platform, connection] = await Promise.all([
            whatsapp_embedded_signup_service_1.WhatsAppEmbeddedSignupService.getPlatformConfig(),
            whatsapp_embedded_signup_service_1.WhatsAppEmbeddedSignupService.getConnection(target.scope, target.tenantId),
        ]);
        return res.json({
            success: true,
            scope: target.scope,
            platform,
            connection,
            tenant: connection,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load Embedded Signup configuration." });
    }
});
/**
 * POST /api/whatsapp/embedded-signup/complete
 * Works for BOTH Super Admin (scope: "PLATFORM") and Tenant Admin (scope: "TENANT") on localhost & production.
 */
exports.whatsappEmbeddedSignupRouter.post("/complete", async (req, res) => {
    try {
        const target = resolveTargetScope(req, res);
        if (!target)
            return;
        if (!(await ensureTenantWhatsAppAddonEntitled(target, res)))
            return;
        const actorId = req.user?.userId || req.user?.id || "system";
        const { code, wabaId, phoneNumberId, pin, redirectUri, flowMode } = req.body || {};
        const result = await whatsapp_embedded_signup_service_1.WhatsAppEmbeddedSignupService.completeEmbeddedSignup({
            scope: target.scope,
            tenantId: target.tenantId,
            actorId,
            code,
            wabaId,
            phoneNumberId,
            pin,
            redirectUri,
            flowMode,
        });
        return res.json(result);
    }
    catch (err) {
        return res.status(400).json({
            success: false,
            error: err?.message || "Failed to complete Meta WhatsApp Embedded Signup.",
        });
    }
});
/**
 * POST /api/whatsapp/embedded-signup/manual-connect
 * Verifies & connects an existing Meta Phone Number ID + System Token under PLATFORM or TENANT scope.
 */
exports.whatsappEmbeddedSignupRouter.post("/manual-connect", async (req, res) => {
    try {
        const target = resolveTargetScope(req, res);
        if (!target)
            return;
        if (!(await ensureTenantWhatsAppAddonEntitled(target, res)))
            return;
        const actorId = req.user?.userId || req.user?.id || "system";
        const { phoneNumberId, wabaId, accessToken } = req.body || {};
        const result = await whatsapp_embedded_signup_service_1.WhatsAppEmbeddedSignupService.connectWithManualCredentials({
            scope: target.scope,
            tenantId: target.tenantId,
            actorId,
            phoneNumberId,
            wabaId,
            accessToken,
        });
        return res.json(result);
    }
    catch (err) {
        return res.status(400).json({
            success: false,
            error: err?.message || "Failed to connect manual WhatsApp credentials.",
        });
    }
});
/**
 * POST /api/whatsapp/embedded-signup/sync
 * Refreshes WABA phone metadata, verifies/re-subscribes webhook, and syncs Meta-approved templates.
 */
exports.whatsappEmbeddedSignupRouter.post("/sync", async (req, res) => {
    try {
        const target = resolveTargetScope(req, res);
        if (!target)
            return;
        if (!(await ensureTenantWhatsAppAddonEntitled(target, res)))
            return;
        const actorId = req.user?.userId || req.user?.id || "system";
        const resubscribe = req.body?.resubscribe !== false;
        const result = await whatsapp_embedded_signup_service_1.WhatsAppEmbeddedSignupService.syncConnection(target.scope, target.tenantId, actorId, resubscribe);
        return res.json(result);
    }
    catch (err) {
        return res.status(400).json({
            success: false,
            error: err?.message || "Failed to sync WhatsApp Business Account.",
        });
    }
});
/**
 * POST /api/whatsapp/embedded-signup/test
 * Dispatches a live Meta template message from the connected Platform or Tenant WABA number.
 */
exports.whatsappEmbeddedSignupRouter.post("/test", async (req, res) => {
    try {
        const target = resolveTargetScope(req, res);
        if (!target)
            return;
        if (!(await ensureTenantWhatsAppAddonEntitled(target, res)))
            return;
        const { testPhone, templateName, languageCode } = req.body || {};
        if (!testPhone) {
            return res.status(400).json({ success: false, error: "Recipient phone number (E.164 digits) is required." });
        }
        const result = await whatsapp_embedded_signup_service_1.WhatsAppEmbeddedSignupService.sendTestMessage({
            scope: target.scope,
            tenantId: target.tenantId,
            testPhone,
            templateName,
            languageCode,
        });
        return res.json(result);
    }
    catch (err) {
        return res.status(400).json({
            success: false,
            error: err?.message || "Failed to dispatch WhatsApp test message.",
        });
    }
});
/**
 * POST /api/whatsapp/embedded-signup/disconnect
 * Unsubscribes webhook and disconnects the Platform or Tenant WABA.
 */
exports.whatsappEmbeddedSignupRouter.post("/disconnect", async (req, res) => {
    try {
        const target = resolveTargetScope(req, res);
        if (!target)
            return;
        if (!(await ensureTenantWhatsAppAddonEntitled(target, res)))
            return;
        const actorId = req.user?.userId || req.user?.id || "system";
        const result = await whatsapp_embedded_signup_service_1.WhatsAppEmbeddedSignupService.disconnectConnection(target.scope, target.tenantId, actorId);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({
            success: false,
            error: err?.message || "Failed to disconnect WhatsApp Business Account.",
        });
    }
});
