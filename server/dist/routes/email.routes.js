"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.emailRouter = void 0;
const express_1 = require("express");
const nodemailer_1 = __importDefault(require("nodemailer"));
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const email_1 = require("../lib/email");
const email_deliverability_1 = require("../lib/email-deliverability");
const permission_matcher_1 = require("../lib/permission-matcher");
const audit_service_1 = require("../services/audit.service");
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
        const tenantId = req.user?.tenantId || null;
        const config = await (0, email_1.getDynamicEmailConfig)({ tenantId, scope: tenantId ? "TENANT" : "PLATFORM" });
        const isConfigured = Boolean(config.smtpHost && config.smtpUser && config.smtpPass);
        return res.json({
            configured: isConfigured,
            host: isConfigured ? config.smtpHost : null,
            fromEmail: isConfigured ? config.smtpFromEmail : null,
            provider: isConfigured ? "SMTP" : "UNCONFIGURED",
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
        const config = await (0, email_1.getDynamicEmailConfig)({ tenantId, scope: tenantId ? "TENANT" : "PLATFORM" });
        if (!config.smtpHost || !config.smtpUser || !config.smtpPass) {
            return res.status(503).json({
                success: false,
                error: "Outbound mail gateway is unconfigured for this workspace. Please configure SMTP in Settings to enable live email delivery.",
                code: "MAIL_GATEWAY_NOT_CONFIGURED",
            });
        }
        const aligned = (0, email_deliverability_1.resolveAlignedSender)({
            requestedFromEmail: config.smtpFromEmail,
            smtpUser: config.smtpUser,
        });
        const heloName = (0, email_deliverability_1.resolveHeloDomain)(aligned.fromEmail);
        const isSecure = config.smtpPort === 465 || config.smtpEncryption === "ssl";
        const transporter = nodemailer_1.default.createTransport({
            host: config.smtpHost,
            port: config.smtpPort,
            secure: isSecure,
            ...(heloName ? { name: heloName } : {}),
            auth: {
                user: config.smtpUser,
                pass: config.smtpPass,
            },
            tls: {
                rejectUnauthorized: !config.ignoreTls,
            },
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 15000,
        });
        const info = await transporter.sendMail({
            from: `"${config.smtpFromName}" <${aligned.fromEmail}>`,
            replyTo: aligned.replyTo,
            to: toList.join(", "),
            subject: emailSubject,
            text: emailBody,
            html: (0, email_deliverability_1.buildCleanEmailHtml)(emailBody),
        });
        if (tenantId) {
            await audit_service_1.AuditService.logMutation({
                tenantId,
                actorId: req.user?.userId || "SYSTEM",
                actorEmail: req.user?.email || null,
                action: "email.outbound_sent",
                entityType: "Email",
                entityId: String(info.messageId || "smtp"),
                metadata: { recipientCount: toList.length, subject: emailSubject },
            }).catch(() => { });
        }
        return res.status(200).json({
            success: true,
            messageId: info.messageId,
            accepted: info.accepted,
            to: toList,
            subject: emailSubject,
        });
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
