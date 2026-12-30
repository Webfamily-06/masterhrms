"use strict";
/**
 * MASTERHRMS — Hybrid Mail API (/api/mail)
 *
 * Endpoints:
 *   GET    /api/mail/senders                     — available senders for caller (platform default + own accounts + authorized shared)
 *   POST   /api/mail/send                        — centralized business mail send (JSON or multipart)
 *   GET    /api/mail/tenant-settings             — tenant mail administration (admin)
 *   PUT    /api/mail/tenant-settings             — update default sender / display name / reply-to / signature / quota (admin)
 *   PUT    /api/mail/module-routing              — module-specific tenant default sender mapping (admin)
 *   PUT    /api/mail/shared-mailboxes            — shared mailbox definitions + explicit authorization (admin)
 *   GET    /api/mail/preferences                 — caller's preferred sender settings
 *   PUT    /api/mail/preferences                 — save caller's preferred sender settings
 *   GET    /api/mail/deliveries                  — delivery logs (admin: tenant-wide; others: own)
 *   GET    /api/mail/deliveries/:id              — delivery detail
 *   POST   /api/mail/deliveries/:id/retry        — retry a failed delivery
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.mailRouter = void 0;
exports.invalidateMailTenantSettingsCache = invalidateMailTenantSettingsCache;
exports.getMailTenantSettingsCacheStats = getMailTenantSettingsCacheStats;
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const prisma_1 = require("../prisma");
const audit_service_1 = require("../services/audit.service");
const permission_matcher_1 = require("../lib/permission-matcher");
const user_email_crypto_service_1 = require("../services/email/user-email-crypto.service");
const mail_hybrid_types_1 = require("../services/email/mail-hybrid.types");
const mail_sender_routing_service_1 = require("../services/email/mail-sender-routing.service");
const mail_entitlement_service_1 = require("../services/email/mail-entitlement.service");
const mail_settings_store_1 = require("../services/email/mail-settings.store");
const mail_delivery_service_1 = require("../services/email/mail-delivery.service");
const file_validator_1 = require("../services/storage/file-validator");
exports.mailRouter = (0, express_1.Router)();
exports.mailRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
const mailAttachmentUpload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: mail_delivery_service_1.MAX_ATTACHMENT_BYTES, files: mail_delivery_service_1.MAX_ATTACHMENTS },
});
function maybeParseMailMultipart(req, res, next) {
    if (req.is("multipart/form-data")) {
        return mailAttachmentUpload.array("attachments", mail_delivery_service_1.MAX_ATTACHMENTS)(req, res, (err) => {
            if (err) {
                return res.status(400).json({
                    success: false,
                    error: err?.message || "Invalid attachment upload (max 5 files, 15 MB each).",
                    code: "INVALID_ATTACHMENT",
                });
            }
            const uploadedFiles = (req.files || []);
            for (const file of uploadedFiles) {
                const validation = (0, file_validator_1.validateWorkspaceUploadBuffer)(file.buffer, file.originalname, file.mimetype, mail_delivery_service_1.MAX_ATTACHMENT_BYTES);
                if (!validation.isValid) {
                    return res.status(400).json({
                        success: false,
                        error: validation.error || "Attachment failed security validation.",
                        code: "INVALID_ATTACHMENT",
                    });
                }
            }
            return next();
        });
    }
    return next();
}
const MAIL_SEND_PERMISSIONS = [
    "email.send",
    "mail.send",
    "communication.email.send",
    "hrm.manage",
];
const MAIL_ADMIN_PERMISSIONS = [
    "email.manage",
    "mail.manage",
    "communication.email.manage",
    "tenant.settings.manage",
    "tenant.integrations.manage",
    "hrm.manage",
];
const MAIL_DELIVERY_LOG_PERMISSIONS = [
    "email.manage",
    "mail.manage",
    "email.logs.view",
    "mail.logs.view",
    "tenant.audit-logs.view",
    "tenant.settings.manage",
    "tenant.integrations.manage",
    "hrm.manage",
];
const ELEVATED_ROLES = new Set([
    "super_admin",
    "tenant_admin",
    "workspace_admin",
    "tenant admin",
    "workspace admin",
    "admin",
    "administrator",
    "owner",
    "hr_admin",
    "hr_manager",
    "hr admin",
    "hr manager",
]);
const ADMIN_ROLES = new Set([
    "super_admin",
    "tenant_admin",
    "workspace_admin",
    "tenant admin",
    "workspace admin",
    "admin",
    "administrator",
    "owner",
]);
function getUserRoles(req) {
    return [...(req.user?.roles || []), String(req.user?.workspaceRole || "")]
        .map((r) => String(r || "").toLowerCase().trim())
        .filter(Boolean);
}
function permissionGate(req, codes, roles) {
    const granted = (req.user?.permissions || []).map((p) => String(p).toLowerCase().trim());
    const denied = (req.user?.deniedPermissions || []).map((p) => String(p).toLowerCase().trim());
    // Explicit DENY always wins.
    if (denied.length > 0 && codes.some((c) => (0, permission_matcher_1.matchesPermissionCode)(c, denied))) {
        return false;
    }
    if (granted.length > 0 && codes.some((c) => (0, permission_matcher_1.matchesPermissionCode)(c, granted))) {
        return true;
    }
    return getUserRoles(req).some((r) => roles.has(r));
}
function hasMailSendPermission(req) {
    return permissionGate(req, MAIL_SEND_PERMISSIONS, ELEVATED_ROLES);
}
function hasMailAdminPermission(req) {
    return permissionGate(req, MAIL_ADMIN_PERMISSIONS, ADMIN_ROLES);
}
function hasDeliveryLogPermission(req) {
    return permissionGate(req, MAIL_DELIVERY_LOG_PERMISSIONS, ADMIN_ROLES);
}
function isSuperAdmin(req) {
    return getUserRoles(req).includes("super_admin");
}
function getActor(req) {
    return {
        tenantId: req.user?.tenantId || req.tenantId || "",
        userId: req.user?.id || req.user?.userId || "",
        email: req.user?.email || null,
        roles: req.user?.roles || [],
    };
}
function writeCtx(req) {
    return {
        userId: getActor(req).userId || null,
        ipAddress: req.ip || req.headers["x-forwarded-for"] || null,
        userAgent: req.headers["user-agent"] || null,
    };
}
function errorResponse(res, err, fallbackMessage) {
    if (err instanceof mail_hybrid_types_1.MailDeliveryError) {
        return res.status(err.status || 400).json({
            success: false,
            error: err.message,
            code: err.code,
            ...(err.details || {}),
        });
    }
    const safe = String(err?.message || fallbackMessage)
        .replace(/(pass(word)?\s*[:=]\s*)[^\s&]+/gi, "$1***")
        .slice(0, 400);
    return res.status(500).json({ success: false, error: safe, code: "MAIL_INTERNAL_ERROR" });
}
/* ─────────────── In-memory send rate limiter (per user + per tenant) ─────────────── */
const sendRateBuckets = new Map();
const SEND_RATE_WINDOW_MS = 60_000;
const SEND_RATE_PER_USER = 60;
const SEND_RATE_PER_TENANT = 300;
function checkSendRateLimit(tenantId, userId) {
    const now = Date.now();
    const keys = [
        [`u:${tenantId}:${userId}`, SEND_RATE_PER_USER],
        [`t:${tenantId}`, SEND_RATE_PER_TENANT],
    ];
    for (const [key, max] of keys) {
        let bucket = sendRateBuckets.get(key);
        if (!bucket || bucket.resetAt <= now) {
            bucket = { count: 0, resetAt: now + SEND_RATE_WINDOW_MS };
            sendRateBuckets.set(key, bucket);
        }
        if (bucket.count >= max) {
            throw new mail_hybrid_types_1.MailDeliveryError("Too many mail requests. Please wait a moment and try again.", "MAIL_RATE_LIMITED", 429);
        }
    }
    for (const [key] of keys) {
        const bucket = sendRateBuckets.get(key);
        bucket.count += 1;
    }
    if (sendRateBuckets.size > 5000) {
        for (const [key, bucket] of sendRateBuckets.entries()) {
            if (bucket.resetAt <= now)
                sendRateBuckets.delete(key);
        }
    }
}
/* ─────────────────────────────── GET /senders ─────────────────────────────── */
exports.mailRouter.get("/senders", async (req, res) => {
    try {
        const actor = getActor(req);
        if (!actor.tenantId) {
            return res.status(403).json({ success: false, error: "Tenant context required.", code: "TENANT_REQUIRED" });
        }
        const moduleKey = String(req.query.module || "general").toLowerCase();
        const listing = await (0, mail_sender_routing_service_1.listAvailableSenders)({
            tenantId: actor.tenantId,
            userId: actor.userId,
            roles: actor.roles,
            isSuperAdmin: isSuperAdmin(req),
            module: moduleKey,
        });
        const tenantSettings = listing.tenantSettings;
        return res.json({
            success: true,
            module: moduleKey,
            senders: listing.senders,
            defaultSenderId: listing.defaultSenderId,
            preferences: listing.preferences,
            mailAddon: {
                entitled: listing.mailAddon.entitled,
                unlockedBy: listing.mailAddon.unlockedBy || null,
                activeAddons: listing.mailAddon.activeAddons,
                universalAddonSlug: mail_hybrid_types_1.MAIL_UNIVERSAL_ADDON_SLUG,
            },
            platformDefault: {
                available: true,
                configured: listing.platformIdentity.configured,
                provider: listing.platformIdentity.provider,
                fromEmail: listing.platformIdentity.fromEmail,
                fromName: tenantSettings.fromDisplayName || listing.platformIdentity.fromName,
            },
            quota: {
                dailyQuota: Number(tenantSettings.dailyQuota) > 0 ? Number(tenantSettings.dailyQuota) : mail_delivery_service_1.DEFAULT_DAILY_QUOTA,
            },
            modules: mail_hybrid_types_1.MAIL_MODULES,
        });
    }
    catch (err) {
        return errorResponse(res, err, "Failed to list available mail senders.");
    }
});
/* ─────────────────────────────── POST /send ─────────────────────────────── */
function parseBase64Attachments(raw) {
    if (!Array.isArray(raw))
        return [];
    return raw
        .slice(0, mail_delivery_service_1.MAX_ATTACHMENTS)
        .map((item) => {
        if (!item || typeof item !== "object")
            return null;
        const contentBase64 = String(item.contentBase64 || item.content || "").trim();
        if (!contentBase64)
            return null;
        let buffer;
        try {
            buffer = Buffer.from(contentBase64, "base64");
        }
        catch {
            return null;
        }
        return {
            filename: String(item.filename || "attachment").slice(0, 200),
            content: buffer,
            contentType: String(item.contentType || "application/octet-stream").slice(0, 120),
        };
    })
        .filter(Boolean);
}
exports.mailRouter.post("/send", maybeParseMailMultipart, async (req, res) => {
    try {
        const actor = getActor(req);
        if (!actor.tenantId) {
            return res.status(403).json({ success: false, error: "Tenant context required.", code: "TENANT_REQUIRED" });
        }
        if (!hasMailSendPermission(req)) {
            return res.status(403).json({
                success: false,
                error: "Forbidden: Mail sending requires explicit mail-send permission.",
                code: "MAIL_SEND_FORBIDDEN",
            });
        }
        const body = req.body || {};
        checkSendRateLimit(actor.tenantId, actor.userId || "anonymous");
        const uploadedFiles = Array.isArray(req.files) ? req.files : [];
        const uploadAttachments = uploadedFiles.map((f) => ({
            filename: f.originalname || "attachment",
            content: f.buffer,
            contentType: f.mimetype || "application/octet-stream",
        }));
        const jsonAttachments = parseBase64Attachments(body.attachments);
        const attachments = [...uploadAttachments, ...jsonAttachments];
        if (attachments.length > mail_delivery_service_1.MAX_ATTACHMENTS) {
            return res.status(400).json({
                success: false,
                error: `A maximum of ${mail_delivery_service_1.MAX_ATTACHMENTS} attachments is allowed per message.`,
                code: "ATTACHMENT_LIMIT_EXCEEDED",
            });
        }
        const totalBytes = attachments.reduce((sum, a) => sum + (a.content?.length || 0), 0);
        if (totalBytes > mail_delivery_service_1.MAX_TOTAL_ATTACHMENT_BYTES) {
            return res.status(400).json({
                success: false,
                error: "Combined email attachments must be 20 MB or smaller.",
                code: "ATTACHMENT_TOTAL_TOO_LARGE",
            });
        }
        const idempotencyHeader = req.headers["idempotency-key"];
        const idempotencyKey = (typeof idempotencyHeader === "string" && idempotencyHeader.trim().slice(0, 120)) ||
            (typeof body.idempotencyKey === "string" && body.idempotencyKey.trim().slice(0, 120)) ||
            null;
        const requestedSenderId = (typeof body.requestedSenderId === "string" && body.requestedSenderId.trim()) ||
            (typeof body.senderId === "string" && body.senderId.trim()) ||
            (typeof body.fromSenderId === "string" && body.fromSenderId.trim()) ||
            null;
        const result = await (0, mail_delivery_service_1.sendMail)({
            tenantId: actor.tenantId,
            userId: actor.userId || null,
            actorEmail: actor.email,
            isSuperAdmin: isSuperAdmin(req),
            roles: actor.roles,
            sourceModule: body.sourceModule || body.module || "general",
            sourceResourceId: body.sourceResourceId || body.resourceId || null,
            to: body.to ?? body.recipients,
            cc: body.cc,
            bcc: body.bcc,
            subject: body.subject,
            text: body.text || body.body || body.content,
            html: body.html,
            templateId: body.templateId || body.template || null,
            templateVariables: body.templateVariables || body.variables || undefined,
            attachments: attachments.length > 0 ? attachments : undefined,
            requestedSenderId,
            classification: "business",
            idempotencyKey,
            replyTo: body.replyTo || null,
        });
        return res.status(200).json(result);
    }
    catch (err) {
        return errorResponse(res, err, "Failed to dispatch email.");
    }
});
/* ─────────────────────────────── Tenant admin settings ─────────────────────────────── */
async function validateSenderRefForTenant(tenantId, ref, isSuper) {
    if (!ref || ref.kind === "platform")
        return;
    if (ref.kind === "account") {
        const accountId = ref.accountId;
        if (!accountId) {
            throw new mail_hybrid_types_1.MailDeliveryError("Account sender reference requires accountId.", "INVALID_SENDER_REF", 400);
        }
        const acc = await prisma_1.prisma.userEmailAccount.findFirst({ where: { id: accountId, tenantId } });
        if (!acc) {
            throw new mail_hybrid_types_1.MailDeliveryError("The referenced mailbox account was not found in this workspace.", "MAIL_SENDER_NOT_FOUND", 400);
        }
        const ent = await (0, mail_entitlement_service_1.checkMailboxProviderEntitlement)(tenantId, (0, mail_entitlement_service_1.resolveAccountProvider)(acc), isSuper);
        if (!ent.entitled) {
            throw new mail_hybrid_types_1.MailDeliveryError(ent.reason || "The referenced mailbox provider requires a mail add-on.", "MAIL_ADDON_REQUIRED", 403, { requiredAddon: ent.requiredAddon });
        }
        return;
    }
    if (ref.kind === "shared") {
        if (!ref.mailboxId) {
            throw new mail_hybrid_types_1.MailDeliveryError("Shared sender reference requires mailboxId.", "INVALID_SENDER_REF", 400);
        }
        const mailboxes = await (0, mail_settings_store_1.getSharedMailboxes)(tenantId);
        if (!mailboxes.some((mb) => mb.id === ref.mailboxId)) {
            throw new mail_hybrid_types_1.MailDeliveryError("The referenced shared mailbox was not found.", "MAIL_SENDER_NOT_FOUND", 400);
        }
        return;
    }
    throw new mail_hybrid_types_1.MailDeliveryError("Unsupported sender reference.", "INVALID_SENDER_REF", 400);
}
/* ─────────────── Per-tenant 30s cache for GET /api/mail/tenant-settings (M-P1-25) ─────────────── */
const MAIL_TENANT_SETTINGS_CACHE_TTL_MS = 30_000;
const MAIL_TENANT_SETTINGS_CACHE_MAX = 500;
const mailTenantSettingsCache = new Map();
function invalidateMailTenantSettingsCache(tenantId) {
    if (!tenantId) {
        const count = mailTenantSettingsCache.size;
        mailTenantSettingsCache.clear();
        return count;
    }
    let removed = 0;
    for (const [key, entry] of mailTenantSettingsCache.entries()) {
        if (entry.tenantId === tenantId) {
            mailTenantSettingsCache.delete(key);
            removed++;
        }
    }
    return removed;
}
function getMailTenantSettingsCacheStats() {
    return {
        size: mailTenantSettingsCache.size,
        ttlMs: MAIL_TENANT_SETTINGS_CACHE_TTL_MS,
    };
}
const USER_EMAIL_ACCOUNT_SETTINGS_SELECT = {
    id: true,
    userId: true,
    email: true,
    displayName: true,
    fromName: true,
    provider: true,
    authMode: true,
    incomingProtocol: true,
    smtpHost: true,
    incomingPassCipher: true,
    incomingPassIv: true,
    incomingPassAuthTag: true,
    smtpPassCipher: true,
    smtpPassIv: true,
    smtpPassAuthTag: true,
    status: true,
    statusMessage: true,
    tokenExpiresAt: true,
    lastTestedAt: true,
    lastSyncedAt: true,
    isDefault: true,
};
exports.mailRouter.get("/tenant-settings", async (req, res) => {
    try {
        if (!hasMailAdminPermission(req)) {
            return res.status(403).json({
                success: false,
                error: "Forbidden: Tenant mail administration requires admin permission.",
                code: "MAIL_ADMIN_FORBIDDEN",
            });
        }
        const actor = getActor(req);
        const superFlag = isSuperAdmin(req);
        const cacheKey = `${actor.tenantId}::${superFlag ? "super" : "tenant"}`;
        const now = Date.now();
        const bypassCache = req.query.refresh === "true" || req.query.nocache === "1";
        if (!bypassCache) {
            const cached = mailTenantSettingsCache.get(cacheKey);
            if (cached && cached.expiresAt > now) {
                return res.json(cached.payload);
            }
        }
        // Single parallel DB wave: 1 settings group read (was 3), direct resolvePlatformMailIdentity (eliminates listAvailableSenders ~20 queries), lean account select
        const [configBundle, addonState, platform, accounts, tenantProfiles] = await Promise.all([
            (0, mail_settings_store_1.getTenantMailConfigBundle)(actor.tenantId),
            (0, mail_entitlement_service_1.getTenantMailAddonState)(actor.tenantId, superFlag),
            (0, mail_sender_routing_service_1.resolvePlatformMailIdentity)(),
            prisma_1.prisma.userEmailAccount
                .findMany({
                where: { tenantId: actor.tenantId },
                select: USER_EMAIL_ACCOUNT_SETTINGS_SELECT,
                take: 200,
            })
                .catch(() => []),
            prisma_1.prisma.profile
                ?.findMany?.({
                where: { tenantId: actor.tenantId },
                select: { userId: true, fullName: true, email: true },
                take: 200,
            })
                .catch(() => []) ?? Promise.resolve([]),
        ]);
        const { settings, moduleRouting, sharedMailboxes } = configBundle;
        const payload = {
            success: true,
            settings,
            moduleRouting,
            sharedMailboxes,
            modules: mail_hybrid_types_1.MAIL_MODULES,
            tenantUsers: tenantProfiles.map((p) => ({
                userId: p.userId,
                fullName: p.fullName || p.email || p.userId,
                email: p.email || null,
            })),
            defaultMail: {
                available: true,
                configured: platform.configured,
                provider: platform.provider,
                fromEmail: platform.fromEmail,
                fromName: settings.fromDisplayName || platform.fromName,
            },
            mailAddon: {
                entitled: addonState.entitled,
                unlockedBy: addonState.unlockedBy || null,
                activeAddons: addonState.activeAddons,
                universalAddonSlug: mail_hybrid_types_1.MAIL_UNIVERSAL_ADDON_SLUG,
            },
            connectedAccounts: accounts.map((acc) => {
                const credHealth = (0, user_email_crypto_service_1.inspectAccountCredentialHealth)(acc);
                const effectiveStatus = credHealth.decryptError ? "REAUTH_REQUIRED" : acc.status;
                return {
                    id: acc.id,
                    userId: acc.userId,
                    email: acc.email,
                    displayName: acc.displayName || acc.fromName || acc.email,
                    provider: (0, mail_entitlement_service_1.resolveAccountProvider)(acc),
                    status: effectiveStatus,
                    statusMessage: credHealth.decryptError ? credHealth.message : acc.statusMessage || null,
                    tokenExpiresAt: acc.tokenExpiresAt || null,
                    lastTestedAt: acc.lastTestedAt || null,
                    lastSyncedAt: acc.lastSyncedAt || null,
                    isDefault: Boolean(acc.isDefault),
                };
            }),
        };
        if (mailTenantSettingsCache.size >= MAIL_TENANT_SETTINGS_CACHE_MAX) {
            const oldestKey = mailTenantSettingsCache.keys().next().value;
            if (oldestKey !== undefined)
                mailTenantSettingsCache.delete(oldestKey);
        }
        mailTenantSettingsCache.set(cacheKey, {
            tenantId: actor.tenantId,
            payload,
            expiresAt: now + MAIL_TENANT_SETTINGS_CACHE_TTL_MS,
        });
        return res.json(payload);
    }
    catch (err) {
        return errorResponse(res, err, "Failed to load tenant mail settings.");
    }
});
const handleUpdateTenantMailSettings = async (req, res) => {
    try {
        if (!hasMailAdminPermission(req)) {
            return res.status(403).json({
                success: false,
                error: "Forbidden: Tenant mail administration requires admin permission.",
                code: "MAIL_ADMIN_FORBIDDEN",
            });
        }
        const actor = getActor(req);
        const body = req.body || {};
        const clean = (0, mail_settings_store_1.sanitizeTenantMailSettings)(body.settings ?? body);
        if (clean.defaultSender) {
            await validateSenderRefForTenant(actor.tenantId, clean.defaultSender, isSuperAdmin(req));
        }
        const saved = await (0, mail_settings_store_1.setTenantMailSettings)(actor.tenantId, clean, writeCtx(req));
        invalidateMailTenantSettingsCache(actor.tenantId);
        await audit_service_1.AuditService.logMutation({
            tenantId: actor.tenantId,
            actorId: actor.userId || "SYSTEM",
            actorEmail: actor.email,
            action: "mail.tenant_settings_updated",
            entityType: "MailSettings",
            entityId: actor.tenantId,
            metadata: {
                defaultSender: saved.defaultSender || null,
                hasReplyTo: Boolean(saved.replyTo),
                hasSignature: Boolean(saved.signatureHtml),
                dailyQuota: saved.dailyQuota || null,
            },
        }).catch(() => { });
        return res.json({ success: true, settings: saved });
    }
    catch (err) {
        return errorResponse(res, err, "Failed to update tenant mail settings.");
    }
};
exports.mailRouter.put("/tenant-settings", handleUpdateTenantMailSettings);
exports.mailRouter.post("/tenant-settings", handleUpdateTenantMailSettings);
exports.mailRouter.put("/module-routing", async (req, res) => {
    try {
        if (!hasMailAdminPermission(req)) {
            return res.status(403).json({
                success: false,
                error: "Forbidden: Tenant mail administration requires admin permission.",
                code: "MAIL_ADMIN_FORBIDDEN",
            });
        }
        const actor = getActor(req);
        const routing = (0, mail_settings_store_1.sanitizeModuleRouting)(req.body?.moduleRouting ?? req.body?.routing ?? req.body ?? {});
        for (const ref of Object.values(routing)) {
            await validateSenderRefForTenant(actor.tenantId, ref, isSuperAdmin(req));
        }
        const saved = await (0, mail_settings_store_1.setTenantModuleRouting)(actor.tenantId, routing, writeCtx(req));
        invalidateMailTenantSettingsCache(actor.tenantId);
        await audit_service_1.AuditService.logMutation({
            tenantId: actor.tenantId,
            actorId: actor.userId || "SYSTEM",
            actorEmail: actor.email,
            action: "mail.module_routing_updated",
            entityType: "MailSettings",
            entityId: actor.tenantId,
            metadata: { modules: Object.keys(saved) },
        }).catch(() => { });
        return res.json({ success: true, moduleRouting: saved });
    }
    catch (err) {
        return errorResponse(res, err, "Failed to update module mail routing.");
    }
});
exports.mailRouter.put("/shared-mailboxes", async (req, res) => {
    try {
        if (!hasMailAdminPermission(req)) {
            return res.status(403).json({
                success: false,
                error: "Forbidden: Tenant mail administration requires admin permission.",
                code: "MAIL_ADMIN_FORBIDDEN",
            });
        }
        const actor = getActor(req);
        const raw = Array.isArray(req.body?.sharedMailboxes)
            ? req.body.sharedMailboxes
            : Array.isArray(req.body)
                ? req.body
                : [];
        const clean = (0, mail_settings_store_1.sanitizeSharedMailboxes)(raw);
        if (clean.length === 0 && raw.length > 0) {
            throw new mail_hybrid_types_1.MailDeliveryError("No valid shared mailbox definitions were provided.", "INVALID_SHARED_MAILBOX", 400);
        }
        // Every shared mailbox must reference a real connected account and valid tenant members in this tenant.
        for (const mb of clean) {
            const acc = await prisma_1.prisma.userEmailAccount.findFirst({ where: { id: mb.accountId, tenantId: actor.tenantId } });
            if (!acc) {
                throw new mail_hybrid_types_1.MailDeliveryError(`Shared mailbox "${mb.email}" references an account that does not exist in this workspace.`, "MAIL_ACCOUNT_NOT_FOUND", 400);
            }
            const ent = await (0, mail_entitlement_service_1.checkMailboxProviderEntitlement)(actor.tenantId, (0, mail_entitlement_service_1.resolveAccountProvider)(acc), isSuperAdmin(req));
            if (!ent.entitled) {
                throw new mail_hybrid_types_1.MailDeliveryError(ent.reason || "Shared mailbox provider requires a mail add-on.", "MAIL_ADDON_REQUIRED", 403, { requiredAddon: ent.requiredAddon });
            }
        }
        const candidateAuthUserIds = Array.from(new Set(clean.flatMap((mb) => (Array.isArray(mb.authorizedUserIds) ? mb.authorizedUserIds : []))));
        if (candidateAuthUserIds.length > 0) {
            const [profiles, roleAssignments, employees] = await Promise.all([
                // @bounded-exception: mutation-batch-or-cascade — Internal PUT /shared-mailboxes (profile) requires complete scoped set for transactional/business integrity
                prisma_1.prisma.profile?.findMany?.({
                    where: { tenantId: actor.tenantId, userId: { in: candidateAuthUserIds } },
                    select: { userId: true },
                }) ?? Promise.resolve([]),
                // @bounded-exception: mutation-batch-or-cascade — Internal PUT /shared-mailboxes (userRoleAssignment) requires complete scoped set for transactional/business integrity
                prisma_1.prisma.userRoleAssignment?.findMany?.({
                    where: { tenantId: actor.tenantId, userId: { in: candidateAuthUserIds } },
                    select: { userId: true },
                }) ?? Promise.resolve([]),
                // @bounded-exception: mutation-batch-or-cascade — Internal PUT /shared-mailboxes (employee) requires complete scoped set for transactional/business integrity
                prisma_1.prisma.employee?.findMany?.({
                    where: { tenantId: actor.tenantId, userId: { in: candidateAuthUserIds } },
                    select: { userId: true },
                }) ?? Promise.resolve([]),
            ]);
            const validTenantUserIds = new Set();
            for (const row of [...profiles, ...roleAssignments, ...employees]) {
                if (row?.userId)
                    validTenantUserIds.add(String(row.userId));
            }
            const invalidUsers = candidateAuthUserIds.filter((uid) => !validTenantUserIds.has(uid));
            if (invalidUsers.length > 0) {
                throw new mail_hybrid_types_1.MailDeliveryError(`Shared mailbox references user(s) not belonging to this tenant: ${invalidUsers.join(", ")}`, "INVALID_SHARED_MAILBOX_USER", 400);
            }
        }
        const saved = await (0, mail_settings_store_1.setSharedMailboxes)(actor.tenantId, clean, writeCtx(req));
        invalidateMailTenantSettingsCache(actor.tenantId);
        await audit_service_1.AuditService.logMutation({
            tenantId: actor.tenantId,
            actorId: actor.userId || "SYSTEM",
            actorEmail: actor.email,
            action: "mail.shared_mailboxes_updated",
            entityType: "MailSettings",
            entityId: actor.tenantId,
            metadata: { count: saved.length },
        }).catch(() => { });
        return res.json({ success: true, sharedMailboxes: saved });
    }
    catch (err) {
        return errorResponse(res, err, "Failed to update shared mailboxes.");
    }
});
/* ─────────────────────────────── User preferences ─────────────────────────────── */
exports.mailRouter.get("/preferences", async (req, res) => {
    try {
        const actor = getActor(req);
        if (!actor.userId) {
            return res.status(401).json({ success: false, error: "Authentication required." });
        }
        const preferences = await (0, mail_settings_store_1.getUserMailPreferences)(actor.userId);
        return res.json({ success: true, preferences });
    }
    catch (err) {
        return errorResponse(res, err, "Failed to load mail preferences.");
    }
});
exports.mailRouter.put("/preferences", async (req, res) => {
    try {
        const actor = getActor(req);
        if (!actor.userId) {
            return res.status(401).json({ success: false, error: "Authentication required." });
        }
        const body = req.body || {};
        const candidate = (0, mail_settings_store_1.sanitizeUserMailPreferences)({
            defaultSenderId: body.defaultSenderId ?? body.preferences?.defaultSenderId,
            moduleSenders: body.moduleSenders ?? body.preferences?.moduleSenders,
        });
        // Validate every stored sender id is currently selectable for this caller.
        const listing = await (0, mail_sender_routing_service_1.listAvailableSenders)({
            tenantId: actor.tenantId,
            userId: actor.userId,
            roles: actor.roles,
            isSuperAdmin: isSuperAdmin(req),
            module: "general",
        });
        const selectableIds = new Set(listing.senders.filter((s) => s.selectable).map((s) => s.id));
        if (candidate.defaultSenderId && !selectableIds.has(candidate.defaultSenderId)) {
            throw new mail_hybrid_types_1.MailDeliveryError("The selected default sender is not available to your account right now.", "MAIL_SENDER_NOT_AVAILABLE", 400);
        }
        if (candidate.moduleSenders) {
            for (const [mod, id] of Object.entries(candidate.moduleSenders)) {
                if (!selectableIds.has(id)) {
                    throw new mail_hybrid_types_1.MailDeliveryError(`Sender "${id}" for module "${mod}" is not available to your account right now.`, "MAIL_SENDER_NOT_AVAILABLE", 400);
                }
            }
        }
        const saved = await (0, mail_settings_store_1.setUserMailPreferences)(actor.userId, candidate, writeCtx(req));
        await audit_service_1.AuditService.logMutation({
            tenantId: actor.tenantId,
            actorId: actor.userId,
            actorEmail: actor.email,
            action: "mail.user_preferences_updated",
            entityType: "MailPreferences",
            entityId: actor.userId,
            metadata: { defaultSenderId: saved.defaultSenderId || null, modules: Object.keys(saved.moduleSenders || {}) },
        }).catch(() => { });
        return res.json({ success: true, preferences: saved });
    }
    catch (err) {
        return errorResponse(res, err, "Failed to save mail preferences.");
    }
});
/* ─────────────────────────────── Delivery logs & retry ─────────────────────────────── */
exports.mailRouter.get("/deliveries", async (req, res) => {
    try {
        const actor = getActor(req);
        const isAdmin = hasDeliveryLogPermission(req);
        const result = await (0, mail_delivery_service_1.listMailDeliveries)({
            tenantId: actor.tenantId,
            limit: Number(req.query.limit) || 25,
            status: typeof req.query.status === "string" ? req.query.status : undefined,
            module: typeof req.query.module === "string" ? req.query.module : undefined,
        });
        let deliveries = result.deliveries;
        if (!isAdmin) {
            deliveries = deliveries.filter((d) => d.actorId === actor.userId);
        }
        return res.json({
            success: true,
            deliveries,
            total: isAdmin ? result.total : deliveries.length,
            limit: result.limit,
            scope: isAdmin ? "tenant" : "own",
        });
    }
    catch (err) {
        return errorResponse(res, err, "Failed to load delivery logs.");
    }
});
exports.mailRouter.get("/deliveries/:id", async (req, res) => {
    try {
        const actor = getActor(req);
        const record = await (0, mail_delivery_service_1.getMailDeliveryById)(actor.tenantId, req.params.id);
        if (!record) {
            return res.status(404).json({ success: false, error: "Delivery record not found.", code: "MAIL_DELIVERY_NOT_FOUND" });
        }
        const isAdmin = hasDeliveryLogPermission(req);
        if (!isAdmin && record.actorId !== actor.userId) {
            return res.status(403).json({ success: false, error: "Forbidden", code: "MAIL_DELIVERY_FORBIDDEN" });
        }
        return res.json({ success: true, delivery: record });
    }
    catch (err) {
        return errorResponse(res, err, "Failed to load delivery record.");
    }
});
exports.mailRouter.post("/deliveries/:id/retry", async (req, res) => {
    try {
        const actor = getActor(req);
        const record = await (0, mail_delivery_service_1.getMailDeliveryById)(actor.tenantId, req.params.id);
        if (!record) {
            return res.status(404).json({ success: false, error: "Delivery record not found.", code: "MAIL_DELIVERY_NOT_FOUND" });
        }
        const isAdmin = hasDeliveryLogPermission(req);
        if (!isAdmin && record.actorId !== actor.userId) {
            return res.status(403).json({ success: false, error: "Forbidden", code: "MAIL_DELIVERY_FORBIDDEN" });
        }
        if (!hasMailSendPermission(req)) {
            return res.status(403).json({ success: false, error: "Forbidden: mail send permission required.", code: "MAIL_SEND_FORBIDDEN" });
        }
        checkSendRateLimit(actor.tenantId, actor.userId || "anonymous");
        const result = await (0, mail_delivery_service_1.retryMailDelivery)({
            tenantId: actor.tenantId,
            deliveryId: req.params.id,
            userId: actor.userId || null,
            actorEmail: actor.email || null,
            roles: actor.roles,
            isSuperAdmin: isSuperAdmin(req),
        });
        return res.json(result);
    }
    catch (err) {
        return errorResponse(res, err, "Failed to retry delivery.");
    }
});
/* ─────────────────────────────── Resolve preview (debug/helpful for clients) ─────────────────────────────── */
exports.mailRouter.get("/resolve-sender", async (req, res) => {
    try {
        const actor = getActor(req);
        const resolved = await (0, mail_sender_routing_service_1.resolveSenderForSend)({
            tenantId: actor.tenantId,
            userId: actor.userId,
            roles: actor.roles,
            isSuperAdmin: isSuperAdmin(req),
            module: typeof req.query.module === "string" ? req.query.module : "general",
            requestedSenderId: typeof req.query.senderId === "string" ? req.query.senderId : null,
            classification: "business",
        });
        return res.json({
            success: true,
            sender: resolved.sender,
            source: resolved.source,
            fallbackApplied: Boolean(resolved.fallbackApplied),
            warning: resolved.warning || null,
        });
    }
    catch (err) {
        return errorResponse(res, err, "Failed to resolve sender.");
    }
});
