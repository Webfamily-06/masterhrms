"use strict";
/**
 * MASTERHRMS — Hybrid Mail Entitlement Service
 *
 * Business rules:
 *  - MasterHRMS Default Mail (platform sender) is ALWAYS available to every tenant,
 *    without buying any external Mail Addon.
 *  - External mailbox connections (Gmail, Outlook, Zoho, SMTP, IMAP, POP3, ...) are
 *    locked until the tenant holds an active mail addon:
 *      * "email-box" unlocks all supported external mailbox providers.
 *      * "outlook-mail" unlocks Microsoft 365 / Outlook mailboxes.
 *      * "zoho-mail" unlocks Zoho Mail mailboxes.
 *      * "icloud-mail" unlocks iCloud Mail mailboxes.
 *  - Addon purchase, provider connection and user authorization are three independent states.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAIL_PROVIDER_ADDONS = void 0;
exports.resolveAccountProvider = resolveAccountProvider;
exports.requiredAddonForProvider = requiredAddonForProvider;
exports.getTenantMailAddonState = getTenantMailAddonState;
exports.checkMailboxProviderEntitlement = checkMailboxProviderEntitlement;
exports.checkAccountMailboxEntitlement = checkAccountMailboxEntitlement;
exports.isDefaultMailAvailable = isDefaultMailAvailable;
const entitlements_1 = require("../../middleware/entitlements");
const mail_oauth_service_1 = require("./mail-oauth.service");
const user_email_crypto_service_1 = require("./user-email-crypto.service");
const mail_hybrid_types_1 = require("./mail-hybrid.types");
exports.MAIL_PROVIDER_ADDONS = {
    microsoft: "outlook-mail",
    outlook: "outlook-mail",
    zoho: "zoho-mail",
    icloud: "icloud-mail",
};
/**
 * Infer the external mailbox provider from a UserEmailAccount-like record.
 * Mirrors the detection logic used by the existing account routes.
 */
function resolveAccountProvider(acc) {
    if (!acc)
        return "unknown";
    const authMode = String(acc.authMode || "").toUpperCase();
    if (authMode === "MICROSOFT_GRAPH")
        return "microsoft";
    if (authMode === "ZOHO_OAUTH" || authMode === "ZOHO_API")
        return "zoho";
    if (authMode === "GOOGLE_XOAUTH2")
        return "google";
    if (authMode === "YAHOO_XOAUTH2")
        return "yahoo";
    if (acc.incomingPassCipher && acc.incomingPassIv && acc.incomingPassAuthTag) {
        try {
            const dec = (0, user_email_crypto_service_1.tryDecryptEmailSecret)({
                ciphertext: acc.incomingPassCipher,
                iv: acc.incomingPassIv,
                authTag: acc.incomingPassAuthTag,
            });
            if (dec?.ok) {
                const parsed = (0, mail_oauth_service_1.parseOAuthMailSecret)(dec.plaintext);
                if (parsed?.provider)
                    return String(parsed.provider).toLowerCase();
            }
        }
        catch {
            // Ignore decryption failures here — provider detection falls back to stored metadata.
        }
    }
    const declared = String(acc.provider || "").toLowerCase().trim();
    if (declared && declared !== "password")
        return declared;
    const email = (0, mail_hybrid_types_1.normalizeEmail)(acc.email);
    if (email.endsWith("@gmail.com") || email.endsWith("@googlemail.com"))
        return "google";
    if (email.endsWith("@outlook.com") || email.endsWith("@hotmail.com") || email.endsWith("@live.com"))
        return "microsoft";
    if (email.endsWith("@zoho.com") || email.endsWith("@zoho.in"))
        return "zoho";
    if (email.endsWith("@icloud.com") || email.endsWith("@me.com"))
        return "icloud";
    if (email.endsWith("@yahoo.com"))
        return "yahoo";
    const protocol = String(acc.incomingProtocol || "").toLowerCase();
    if (protocol === "pop3")
        return "pop3";
    if (protocol === "imap")
        return "imap";
    if (String(acc.smtpHost || "").toLowerCase().includes("gmail"))
        return "google";
    if (String(acc.smtpHost || "").toLowerCase().includes("office365") || String(acc.smtpHost || "").toLowerCase().includes("outlook")) {
        return "microsoft";
    }
    if (String(acc.smtpHost || "").toLowerCase().includes("zoho"))
        return "zoho";
    return "smtp";
}
/** Addon slug that unlocks a given provider, when the universal addon is not active. */
function requiredAddonForProvider(provider) {
    const key = String(provider || "").toLowerCase().trim();
    return exports.MAIL_PROVIDER_ADDONS[key] || mail_hybrid_types_1.MAIL_UNIVERSAL_ADDON_SLUG;
}
/**
 * Inspect tenant mail addon entitlements (single source of truth for both API and UI).
 */
async function getTenantMailAddonState(tenantId, isSuperAdmin = false) {
    const state = {
        entitled: false,
        activeAddons: [],
        requiredAddonFor: requiredAddonForProvider,
    };
    if (!tenantId)
        return state;
    if (isSuperAdmin) {
        return { ...state, entitled: true, unlockedBy: "super_admin_bypass" };
    }
    const candidates = [mail_hybrid_types_1.MAIL_UNIVERSAL_ADDON_SLUG, "outlook-mail", "zoho-mail", "icloud-mail"];
    const results = await Promise.all(candidates.map(async (slug) => {
        try {
            const res = await (0, entitlements_1.checkTenantEntitlement)(tenantId, slug, false);
            return { slug, entitled: Boolean(res?.entitled), status: res?.status };
        }
        catch {
            return { slug, entitled: false, status: "error" };
        }
    }));
    state.activeAddons = results.filter((r) => r.entitled).map((r) => r.slug);
    const universal = results.find((r) => r.slug === mail_hybrid_types_1.MAIL_UNIVERSAL_ADDON_SLUG && r.entitled);
    if (universal) {
        state.entitled = true;
        state.unlockedBy = mail_hybrid_types_1.MAIL_UNIVERSAL_ADDON_SLUG;
    }
    else if (state.activeAddons.length > 0) {
        state.entitled = true;
        state.unlockedBy = state.activeAddons[0];
    }
    return state;
}
/**
 * Check whether a specific external mailbox provider is entitled for a tenant.
 * The platform default mail service is always entitled and never calls this.
 */
async function checkMailboxProviderEntitlement(tenantId, provider, isSuperAdmin = false) {
    const requiredAddon = requiredAddonForProvider(provider);
    if (!tenantId) {
        return { entitled: false, requiredAddon, reason: "Missing workspace tenant context" };
    }
    if (isSuperAdmin) {
        return { entitled: true, requiredAddon, unlockedBy: "super_admin_bypass" };
    }
    // 1) Universal addon unlocks every supported external provider.
    try {
        const universal = await (0, entitlements_1.checkTenantEntitlement)(tenantId, mail_hybrid_types_1.MAIL_UNIVERSAL_ADDON_SLUG, false);
        if (universal?.entitled) {
            return { entitled: true, requiredAddon, unlockedBy: mail_hybrid_types_1.MAIL_UNIVERSAL_ADDON_SLUG };
        }
    }
    catch {
        // fall through to provider-specific check
    }
    // 2) Provider-specific addon (universal addon already checked above).
    if (requiredAddon !== mail_hybrid_types_1.MAIL_UNIVERSAL_ADDON_SLUG) {
        try {
            const specific = await (0, entitlements_1.checkTenantEntitlement)(tenantId, requiredAddon, false);
            if (specific?.entitled) {
                return { entitled: true, requiredAddon, unlockedBy: requiredAddon };
            }
            return {
                entitled: false,
                requiredAddon,
                reason: specific?.reason ||
                    `An active '${requiredAddon}' or '${mail_hybrid_types_1.MAIL_UNIVERSAL_ADDON_SLUG}' add-on is required to connect this mailbox.`,
            };
        }
        catch {
            // fall through to generic reason
        }
    }
    return {
        entitled: false,
        requiredAddon,
        reason: `External mailbox connections require an active '${mail_hybrid_types_1.MAIL_UNIVERSAL_ADDON_SLUG}' add-on${requiredAddon !== mail_hybrid_types_1.MAIL_UNIVERSAL_ADDON_SLUG ? ` (or '${requiredAddon}')` : ""}. MasterHRMS Default Mail remains available without an add-on.`,
    };
}
/**
 * Check whether an existing UserEmailAccount record is entitled to be used.
 */
async function checkAccountMailboxEntitlement(tenantId, acc, isSuperAdmin = false) {
    const provider = resolveAccountProvider(acc);
    return checkMailboxProviderEntitlement(tenantId, provider, isSuperAdmin);
}
/** Default mail is always available regardless of addon purchase. */
function isDefaultMailAvailable() {
    return true;
}
