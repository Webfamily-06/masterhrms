"use strict";
/**
 * MASTERHRMS — Hybrid Mail settings store.
 *
 * Reuses the existing SettingsService registry (no schema change / no migration):
 *   - TENANT scope group "mail":  mail.tenant_settings | mail.module_routing | mail.shared_mailboxes
 *   - USER   scope group "mail":  mail.user_preferences
 *
 * Must be called inside an active tenant request context (requireAuth -> resolveTenantContext)
 * or inside tenantStorage.run(...) for background work.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAIL_SETTINGS_KEYS = void 0;
exports.sanitizeSenderRef = sanitizeSenderRef;
exports.sanitizeTenantMailSettings = sanitizeTenantMailSettings;
exports.sanitizeModuleRouting = sanitizeModuleRouting;
exports.sanitizeSharedMailboxes = sanitizeSharedMailboxes;
exports.sanitizeUserMailPreferences = sanitizeUserMailPreferences;
exports.getTenantMailConfigBundle = getTenantMailConfigBundle;
exports.getTenantMailSettings = getTenantMailSettings;
exports.setTenantMailSettings = setTenantMailSettings;
exports.getTenantModuleRouting = getTenantModuleRouting;
exports.setTenantModuleRouting = setTenantModuleRouting;
exports.getSharedMailboxes = getSharedMailboxes;
exports.setSharedMailboxes = setSharedMailboxes;
exports.getUserMailPreferences = getUserMailPreferences;
exports.setUserMailPreferences = setUserMailPreferences;
exports.isSharedMailboxAuthorizedForUser = isSharedMailboxAuthorizedForUser;
const settings_service_1 = require("../settings/settings.service");
const mail_hybrid_types_1 = require("./mail-hybrid.types");
const GROUP = "mail";
const KEY_TENANT_SETTINGS = "mail.tenant_settings";
const KEY_MODULE_ROUTING = "mail.module_routing";
const KEY_SHARED_MAILBOXES = "mail.shared_mailboxes";
const KEY_USER_PREFERENCES = "mail.user_preferences";
function toWriteContext(ctx) {
    return {
        userId: ctx?.userId || undefined,
        ipAddress: ctx?.ipAddress || undefined,
        userAgent: ctx?.userAgent || undefined,
    };
}
function sanitizeSenderRef(raw) {
    if (!raw || typeof raw !== "object")
        return undefined;
    const kind = String(raw.kind || "").trim().toLowerCase();
    if (kind === "platform")
        return { kind: "platform" };
    if (kind === "account") {
        const accountId = String(raw.accountId || "").trim();
        if (!accountId)
            return undefined;
        return { kind: "account", accountId };
    }
    if (kind === "shared") {
        const mailboxId = String(raw.mailboxId || "").trim();
        if (!mailboxId)
            return undefined;
        return { kind: "shared", mailboxId };
    }
    // Backwards-friendly: accept a sender id string
    return (0, mail_hybrid_types_1.parseSenderId)(String(raw.id || raw.senderId || "")) || undefined;
}
function sanitizeTenantMailSettings(raw) {
    const out = {};
    if (!raw || typeof raw !== "object")
        return out;
    const defaultSender = sanitizeSenderRef(raw.defaultSender);
    if (defaultSender)
        out.defaultSender = defaultSender;
    if (typeof raw.fromDisplayName === "string" && raw.fromDisplayName.trim()) {
        out.fromDisplayName = (0, mail_hybrid_types_1.sanitizeHeaderValue)(raw.fromDisplayName, 120);
    }
    if (typeof raw.replyTo === "string" && raw.replyTo.trim()) {
        const email = raw.replyTo.trim();
        if ((0, mail_hybrid_types_1.isValidEmail)(email))
            out.replyTo = email;
    }
    if (typeof raw.signatureHtml === "string" && raw.signatureHtml.trim()) {
        out.signatureHtml = raw.signatureHtml.slice(0, 20000);
    }
    if (raw.dailyQuota !== undefined && raw.dailyQuota !== null) {
        const n = Number(raw.dailyQuota);
        if (Number.isFinite(n) && n >= 1 && n <= 100000)
            out.dailyQuota = Math.floor(n);
    }
    return out;
}
function sanitizeModuleRouting(raw) {
    const out = {};
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
        return out;
    for (const [key, val] of Object.entries(raw)) {
        const moduleKey = String(key || "")
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, "");
        if (!moduleKey)
            continue;
        const ref = sanitizeSenderRef(val);
        if (ref)
            out[moduleKey] = ref;
    }
    return out;
}
function sanitizeSharedMailboxes(raw) {
    if (!Array.isArray(raw))
        return [];
    const out = [];
    const seenIds = new Set();
    for (const item of raw) {
        if (!item || typeof item !== "object")
            continue;
        const id = String(item.id || "").trim().slice(0, 80);
        const accountId = String(item.accountId || "").trim().slice(0, 64);
        const email = String(item.email || "").trim().toLowerCase();
        if (!id || !accountId || !(0, mail_hybrid_types_1.isValidEmail)(email) || seenIds.has(id))
            continue;
        seenIds.add(id);
        const authorizedUserIds = Array.isArray(item.authorizedUserIds)
            ? item.authorizedUserIds.map((v) => String(v || "").trim()).filter(Boolean).slice(0, 500)
            : [];
        const authorizedRoles = Array.isArray(item.authorizedRoles)
            ? item.authorizedRoles.map((v) => String(v || "").trim().toLowerCase()).filter(Boolean).slice(0, 100)
            : [];
        out.push({
            id,
            accountId,
            email,
            displayName: item.displayName ? (0, mail_hybrid_types_1.sanitizeHeaderValue)(item.displayName, 120) : undefined,
            provider: item.provider ? String(item.provider).trim().toLowerCase().slice(0, 40) : undefined,
            authorizedUserIds,
            authorizedRoles,
            enabled: item.enabled !== false,
        });
    }
    return out;
}
function sanitizeUserMailPreferences(raw) {
    const out = {};
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
        return out;
    if (typeof raw.defaultSenderId === "string") {
        const parsed = (0, mail_hybrid_types_1.parseSenderId)(raw.defaultSenderId);
        if (parsed)
            out.defaultSenderId = (0, mail_hybrid_types_1.senderRefToId)(parsed);
    }
    if (raw.moduleSenders && typeof raw.moduleSenders === "object" && !Array.isArray(raw.moduleSenders)) {
        const mapping = {};
        for (const [key, val] of Object.entries(raw.moduleSenders)) {
            const moduleKey = String(key || "")
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9_-]/g, "");
            if (!moduleKey)
                continue;
            const parsed = (0, mail_hybrid_types_1.parseSenderId)(typeof val === "string" ? val : val?.id);
            if (parsed)
                mapping[moduleKey] = (0, mail_hybrid_types_1.senderRefToId)(parsed);
        }
        if (Object.keys(mapping).length > 0)
            out.moduleSenders = mapping;
    }
    return out;
}
async function readMailGroup(scope, scopeId) {
    try {
        const group = await settings_service_1.SettingsService.getGroup(scope, scopeId, GROUP, { noFallback: true });
        return group?.values || {};
    }
    catch {
        return {};
    }
}
async function getTenantMailConfigBundle(tenantId) {
    const values = await readMailGroup("TENANT", tenantId);
    return {
        settings: sanitizeTenantMailSettings(values[KEY_TENANT_SETTINGS]),
        moduleRouting: sanitizeModuleRouting(values[KEY_MODULE_ROUTING]),
        sharedMailboxes: sanitizeSharedMailboxes(values[KEY_SHARED_MAILBOXES]),
    };
}
async function getTenantMailSettings(tenantId) {
    const values = await readMailGroup("TENANT", tenantId);
    return sanitizeTenantMailSettings(values[KEY_TENANT_SETTINGS]);
}
async function setTenantMailSettings(tenantId, settings, ctx) {
    const clean = sanitizeTenantMailSettings(settings);
    await settings_service_1.SettingsService.setGroup("TENANT", tenantId, GROUP, { [KEY_TENANT_SETTINGS]: clean }, toWriteContext(ctx));
    return clean;
}
async function getTenantModuleRouting(tenantId) {
    const values = await readMailGroup("TENANT", tenantId);
    return sanitizeModuleRouting(values[KEY_MODULE_ROUTING]);
}
async function setTenantModuleRouting(tenantId, routing, ctx) {
    const clean = sanitizeModuleRouting(routing);
    await settings_service_1.SettingsService.setGroup("TENANT", tenantId, GROUP, { [KEY_MODULE_ROUTING]: clean }, toWriteContext(ctx));
    return clean;
}
async function getSharedMailboxes(tenantId) {
    const values = await readMailGroup("TENANT", tenantId);
    return sanitizeSharedMailboxes(values[KEY_SHARED_MAILBOXES]);
}
async function setSharedMailboxes(tenantId, mailboxes, ctx) {
    const clean = sanitizeSharedMailboxes(mailboxes);
    await settings_service_1.SettingsService.setGroup("TENANT", tenantId, GROUP, { [KEY_SHARED_MAILBOXES]: clean }, toWriteContext(ctx));
    return clean;
}
async function getUserMailPreferences(userId) {
    const values = await readMailGroup("USER", userId);
    return sanitizeUserMailPreferences(values[KEY_USER_PREFERENCES]);
}
async function setUserMailPreferences(userId, prefs, ctx) {
    const clean = sanitizeUserMailPreferences(prefs);
    await settings_service_1.SettingsService.setGroup("USER", userId, GROUP, { [KEY_USER_PREFERENCES]: clean }, toWriteContext(ctx));
    return clean;
}
/**
 * Shared mailbox access check: explicit user id OR explicit role match.
 * Tenant admins are NOT implicitly authorized unless listed — access is always explicit.
 */
function isSharedMailboxAuthorizedForUser(mailbox, userId, roles, isSuperAdmin) {
    if (!mailbox || mailbox.enabled === false)
        return false;
    if (isSuperAdmin)
        return true;
    if (userId && Array.isArray(mailbox.authorizedUserIds) && mailbox.authorizedUserIds.includes(userId)) {
        return true;
    }
    const userRoles = new Set((roles || []).map((r) => String(r || "").toLowerCase().trim()).filter(Boolean));
    if (Array.isArray(mailbox.authorizedRoles)) {
        for (const role of mailbox.authorizedRoles) {
            if (userRoles.has(String(role || "").toLowerCase().trim()))
                return true;
        }
    }
    return false;
}
exports.MAIL_SETTINGS_KEYS = {
    GROUP,
    KEY_TENANT_SETTINGS,
    KEY_MODULE_ROUTING,
    KEY_SHARED_MAILBOXES,
    KEY_USER_PREFERENCES,
};
