"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.emailRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const permission_matcher_1 = require("../lib/permission-matcher");
const mail_delivery_service_1 = require("../services/email/mail-delivery.service");
const mail_sender_routing_service_1 = require("../services/email/mail-sender-routing.service");
const mail_entitlement_service_1 = require("../services/email/mail-entitlement.service");
exports.emailRouter = (0, express_1.Router)();
exports.emailRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
const EMAIL_ELEVATED_ROLES = new Set([
    "super_admin",
    "tenant_admin",
    "workspace_admin",
    "admin",
    "owner",
    "hr_admin",
    "hr_manager",
    "workspace admin",
    "tenant admin",
    "hr admin",
    "hr manager",
    "administrator",
]);
function hasMailSendPermission(req) {
    const user = req.user;
    if (!user)
        return false;
    const granted = (user.permissions || []).map((p) => String(p).toLowerCase().trim());
    const denied = (user.deniedPermissions || []).map((p) => String(p).toLowerCase().trim());
    const required = ["email.send", "mail.send", "communication.email.send", "hrm.manage"];
    if (denied.length > 0 && required.some((c) => (0, permission_matcher_1.matchesPermissionCode)(c, denied))) {
        return false;
    }
    if (granted.length > 0 && required.some((c) => (0, permission_matcher_1.matchesPermissionCode)(c, granted))) {
        return true;
    }
    const roles = [...(user.roles || []), String(user.workspaceRole || "")]
        .map((r) => String(r).toLowerCase().trim())
        .filter(Boolean);
    return roles.some((r) => EMAIL_ELEVATED_ROLES.has(r));
}
const SIMPLE_EMAIL_REGEX = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
/**
 * GET /api/email/status
 * Check if outbound email gateway is configured for current tenant
 */
exports.emailRouter.get("/status", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId || "";
        const identity = await (0, mail_sender_routing_service_1.resolvePlatformMailIdentity)();
        const addonState = await (0, mail_entitlement_service_1.getTenantMailAddonState)(tenantId, Boolean(req.user?.roles?.includes("super_admin"))).catch(() => ({ entitled: false, activeAddons: [], unlockedBy: undefined }));
        return res.json({
            configured: identity.configured,
            host: identity.configured && identity.provider === "smtp" ? identity.smtpHost || null : null,
            fromEmail: identity.fromEmail,
            provider: identity.provider.toUpperCase(),
            defaultMail: identity.configured,
            externalMailAddons: {
                entitled: addonState.entitled,
                unlockedBy: addonState.unlockedBy || null,
                activeAddons: addonState.activeAddons,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to check email status" });
    }
});
/**
 * POST /api/email/send
 * Real outbound email delivery using tenant-aware SMTP gateway
 */
exports.emailRouter.post("/send", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId || null;
        if (!hasMailSendPermission(req)) {
            return res.status(403).json({
                success: false,
                error: "Forbidden: Outbound mail delivery requires explicit mail-send permission.",
                code: "MAIL_SEND_FORBIDDEN",
            });
        }
        const { to, recipients, subject, body, content } = req.body;
        const toList = (Array.isArray(recipients) && recipients.length > 0
            ? recipients
            : (Array.isArray(to) ? to : (to ? [to] : [])))
            .map((entry) => String(entry || "").trim())
            .filter(Boolean);
        if (toList.length === 0) {
            return res.status(400).json({ error: "At least one recipient email is required.", code: "RECIPIENT_REQUIRED" });
        }
        if (toList.length > 25) {
            return res.status(400).json({ error: "Recipient list exceeds the 25-recipient per-request limit.", code: "RECIPIENT_LIMIT_EXCEEDED" });
        }
        if (toList.some((addr) => !SIMPLE_EMAIL_REGEX.test(addr))) {
            return res.status(400).json({ error: "One or more recipient email addresses are invalid.", code: "INVALID_RECIPIENT" });
        }
        const emailSubject = String(subject || "").trim().slice(0, 200) || "No Subject";
        const emailBody = String(body || content || "");
        const { requestedSenderId, senderId, idempotencyKey, sourceModule, sourceResourceId, replyTo } = req.body || {};
        const headerIdempotency = req.headers["idempotency-key"];
        try {
            // Hybrid Mail: all outbound business mail flows through the single delivery engine.
            const result = await (0, mail_delivery_service_1.sendMail)({
                tenantId: tenantId || "",
                userId: req.user?.id || req.user?.userId || null,
                actorEmail: req.user?.email || null,
                isSuperAdmin: Boolean(req.user?.roles?.includes("super_admin")),
                roles: req.user?.roles || [],
                sourceModule: sourceModule || "general",
                sourceResourceId: sourceResourceId || null,
                to: toList,
                subject: emailSubject,
                text: emailBody,
                requestedSenderId: requestedSenderId || senderId || null,
                classification: "business",
                idempotencyKey: (typeof headerIdempotency === "string" && headerIdempotency.trim().slice(0, 120)) ||
                    (typeof idempotencyKey === "string" && idempotencyKey.trim().slice(0, 120)) ||
                    null,
                replyTo: replyTo || null,
            });
            return res.status(200).json({
                success: true,
                messageId: result.messageId,
                accepted: toList,
                to: toList,
                subject: result.subject,
                deliveryId: result.deliveryId,
                sender: result.sender,
                fallbackApplied: result.fallbackApplied,
                warning: result.warning || null,
            });
        }
        catch (engineErr) {
            if (engineErr instanceof mail_delivery_service_1.MailDeliveryError) {
                return res.status(engineErr.status || 400).json({
                    success: false,
                    error: engineErr.message,
                    code: engineErr.code,
                    ...(engineErr.details || {}),
                });
            }
            throw engineErr;
        }
    }
    catch (err) {
        const rawMsg = err?.message || "Outbound mail dispatch failed";
        const sanitizedError = rawMsg.replace(/(pass(word)?\s*[:=]\s*)[^\s&]+/gi, "$1***");
        console.error("[Email Send Error]:", sanitizedError);
        return res.status(500).json({
            success: false,
            error: `Failed to deliver outbound email: ${sanitizedError}`,
            code: "MAIL_DELIVERY_FAILED",
        });
    }
});
