"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.tenantProductivityOAuthRouter = exports.PRODUCTIVITY_PROVIDER_ORDER = exports.PRODUCTIVITY_OAUTH_PROVIDERS = void 0;
exports.handleProductivityOAuthCallback = handleProductivityOAuthCallback;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_1 = require("../lib/tenant");
const crypto_config_1 = require("../lib/crypto-config");
const settings_service_1 = require("../services/settings/settings.service");
const oauth_factory_1 = require("../services/factories/oauth.factory");
const workspace_host_1 = require("../lib/workspace-host");
const super_audit_1 = require("../lib/super-audit");
const digital_id_wallet_config_service_1 = require("../services/digital-id-wallet-config.service");
const booking_conferencing_service_1 = require("../services/booking-conferencing.service");
const meeting_oauth_bridge_service_1 = require("../services/meeting-oauth-bridge.service");
const ssrf_guard_service_1 = require("../services/security/ssrf-guard.service");
const prisma = prisma_1.prisma;
const ZOHO_REGIONS = {
    com: { accountsBase: "https://accounts.zoho.com", apiBase: "https://meeting.zoho.com", label: "United States (.com)" },
    in: { accountsBase: "https://accounts.zoho.in", apiBase: "https://meeting.zoho.in", label: "India (.in)" },
    eu: { accountsBase: "https://accounts.zoho.eu", apiBase: "https://meeting.zoho.eu", label: "Europe (.eu)" },
    "com.au": { accountsBase: "https://accounts.zoho.com.au", apiBase: "https://meeting.zoho.com.au", label: "Australia (.com.au)" },
    jp: { accountsBase: "https://accounts.zoho.jp", apiBase: "https://meeting.zoho.jp", label: "Japan (.jp)" },
};
exports.PRODUCTIVITY_OAUTH_PROVIDERS = {
    // ─── 1. CLOUD PRODUCTIVITY (5) ─────────────────────────────────────────────
    "google-slides": {
        id: "google-slides",
        name: "Google Slides",
        group: "productivity",
        vendor: "google",
        authMechanism: "oauth",
        platformVendorKey: "google",
        callbackPath: "/google-slides/oauth/callback",
        authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
        tokenUrl: "https://oauth2.googleapis.com/token",
        userInfoUrl: "https://www.googleapis.com/oauth2/v2/userinfo",
        scopes: [
            "https://www.googleapis.com/auth/presentations",
            "https://www.googleapis.com/auth/drive.file",
            "openid",
            "email",
            "profile",
        ].join(" "),
    },
    "google-sheets": {
        id: "google-sheets",
        name: "Google Sheets",
        group: "productivity",
        vendor: "google",
        authMechanism: "oauth",
        platformVendorKey: "google",
        callbackPath: "/google-sheets/oauth/callback",
        authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
        tokenUrl: "https://oauth2.googleapis.com/token",
        userInfoUrl: "https://www.googleapis.com/oauth2/v2/userinfo",
        scopes: [
            "https://www.googleapis.com/auth/spreadsheets",
            "https://www.googleapis.com/auth/drive.file",
            "openid",
            "email",
            "profile",
        ].join(" "),
    },
    onenote: {
        id: "onenote",
        name: "OneNote",
        group: "productivity",
        vendor: "microsoft",
        authMechanism: "oauth",
        platformVendorKey: "onenote",
        callbackPath: "/auth/onenote/callback",
        authorizeUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
        tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
        userInfoUrl: "https://graph.microsoft.com/v1.0/me",
        scopes: ["Notes.ReadWrite", "offline_access", "User.Read"].join(" "),
        hasEmailField: true,
    },
    "google-form": {
        id: "google-form",
        name: "Google Form",
        group: "productivity",
        vendor: "google",
        authMechanism: "oauth",
        platformVendorKey: "google",
        callbackPath: "/google-form/oauth/callback",
        authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
        tokenUrl: "https://oauth2.googleapis.com/token",
        userInfoUrl: "https://www.googleapis.com/oauth2/v2/userinfo",
        scopes: [
            "https://www.googleapis.com/auth/forms.body",
            "https://www.googleapis.com/auth/forms.responses.readonly",
            "https://www.googleapis.com/auth/drive.file",
            "openid",
            "email",
            "profile",
        ].join(" "),
    },
    "google-docs": {
        id: "google-docs",
        name: "Google Docs",
        group: "productivity",
        vendor: "google",
        authMechanism: "oauth",
        platformVendorKey: "google",
        callbackPath: "/google-docs/oauth/callback",
        authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
        tokenUrl: "https://oauth2.googleapis.com/token",
        userInfoUrl: "https://www.googleapis.com/oauth2/v2/userinfo",
        scopes: [
            "https://www.googleapis.com/auth/documents",
            "https://www.googleapis.com/auth/drive.file",
            "openid",
            "email",
            "profile",
        ].join(" "),
    },
    // ─── 2. MEETINGS & CALENDARS (5) ───────────────────────────────────────────
    "google-meet": {
        id: "google-meet",
        name: "Google Meet",
        group: "meetings",
        vendor: "google",
        authMechanism: "oauth",
        platformVendorKey: "google",
        callbackPath: "/google-meet/oauth/callback",
        authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
        tokenUrl: "https://oauth2.googleapis.com/token",
        userInfoUrl: "https://www.googleapis.com/oauth2/v2/userinfo",
        scopes: [
            "https://www.googleapis.com/auth/calendar.events",
            "https://www.googleapis.com/auth/calendar.readonly",
            "openid",
            "email",
            "profile",
        ].join(" "),
    },
    "google-calendar": {
        id: "google-calendar",
        name: "Google Calendar",
        group: "meetings",
        vendor: "google",
        authMechanism: "service_account_or_oauth",
        platformVendorKey: "google",
        callbackPath: "/google-calendar/oauth/callback",
        authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
        tokenUrl: "https://oauth2.googleapis.com/token",
        userInfoUrl: "https://www.googleapis.com/oauth2/v2/userinfo",
        scopes: [
            "https://www.googleapis.com/auth/calendar",
            "https://www.googleapis.com/auth/calendar.events",
            "openid",
            "email",
            "profile",
        ].join(" "),
    },
    "outlook-calendar": {
        id: "outlook-calendar",
        name: "Outlook Calendar",
        group: "meetings",
        vendor: "microsoft",
        authMechanism: "oauth",
        platformVendorKey: "onenote",
        callbackPath: "/outlook-calendar/callback",
        authorizeUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
        tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
        userInfoUrl: "https://graph.microsoft.com/v1.0/me",
        scopes: ["Calendars.ReadWrite", "User.Read", "offline_access"].join(" "),
    },
    "microsoft-teams": {
        id: "microsoft-teams",
        name: "Microsoft Teams",
        group: "meetings",
        vendor: "microsoft",
        authMechanism: "oauth",
        platformVendorKey: "onenote",
        callbackPath: "/api/integrations/productivity/microsoft-teams/oauth/callback",
        authorizeUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
        tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
        userInfoUrl: "https://graph.microsoft.com/v1.0/me",
        scopes: ["OnlineMeetings.ReadWrite", "Calendars.ReadWrite", "User.Read", "offline_access"].join(" "),
    },
    "zoho-meeting": {
        id: "zoho-meeting",
        name: "Zoho Meeting",
        group: "meetings",
        vendor: "zoho",
        authMechanism: "oauth",
        platformVendorKey: "zoho",
        callbackPath: "/api/integrations/productivity/zoho-meeting/oauth/callback",
        authorizeUrl: "https://accounts.zoho.com/oauth/v2/auth",
        tokenUrl: "https://accounts.zoho.com/oauth/v2/token",
        scopes: "ZohoMeeting.meeting.ALL,ZohoMeeting.manageOrg.READ",
    },
    "zoom-meeting": {
        id: "zoom-meeting",
        name: "Zoom Meeting",
        group: "meetings",
        vendor: "zoom",
        authMechanism: "oauth",
        platformVendorKey: "zoom",
        callbackPath: "/api/integrations/productivity/zoom-meeting/oauth/callback",
        authorizeUrl: "https://zoom.us/oauth/authorize",
        tokenUrl: "https://zoom.us/oauth/token",
        userInfoUrl: "https://api.zoom.us/v2/users/me",
        tokenAuthMethod: "basic",
        scopes: "",
    },
    // ─── 3. ACCOUNTING & FINANCE (3) ───────────────────────────────────────────
    sage: {
        id: "sage",
        name: "Sage",
        group: "accounting",
        vendor: "sage",
        authMechanism: "oauth",
        callbackPath: "/sage/auth/callback",
        authorizeUrl: "https://www.sageone.com/oauth2/auth/central",
        tokenUrl: "https://oauth.accounting.sage.com/token",
        userInfoUrl: "https://api.accounting.sage.com/v3.1/user",
        scopes: "full_access",
    },
    xero: {
        id: "xero",
        name: "Xero",
        group: "accounting",
        vendor: "xero",
        authMechanism: "oauth",
        callbackPath: "/xero/auth/callback",
        authorizeUrl: "https://login.xero.com/identity/connect/authorize",
        tokenUrl: "https://identity.xero.com/connect/token",
        tokenAuthMethod: "basic",
        scopes: "openid profile email accounting.transactions accounting.contacts accounting.settings offline_access",
    },
    quickbooks: {
        id: "quickbooks",
        name: "QuickBooks",
        group: "accounting",
        vendor: "quickbooks",
        authMechanism: "oauth",
        callbackPath: "/quickbooks/auth/callback",
        authorizeUrl: "https://appcenter.intuit.com/connect/oauth2",
        tokenUrl: "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer",
        tokenAuthMethod: "basic",
        scopes: "com.intuit.quickbooks.accounting openid email profile",
    },
    // ─── 4. COMMERCE, CRM & PROJECT MANAGEMENT (4) ─────────────────────────────
    woocommerce: {
        id: "woocommerce",
        name: "WooCommerce",
        group: "commerce_crm",
        vendor: "woocommerce",
        authMechanism: "api_key",
    },
    shopify: {
        id: "shopify",
        name: "Shopify",
        group: "commerce_crm",
        vendor: "shopify",
        authMechanism: "shopify_dual",
    },
    jira: {
        id: "jira",
        name: "Jira",
        group: "commerce_crm",
        vendor: "jira",
        authMechanism: "api_token",
    },
    salesforce: {
        id: "salesforce",
        name: "Salesforce",
        group: "commerce_crm",
        vendor: "salesforce",
        authMechanism: "oauth_pkce",
        callbackPath: "/salesforce/auth/callback",
        authorizeUrl: "https://login.salesforce.com/services/oauth2/authorize",
        tokenUrl: "https://login.salesforce.com/services/oauth2/token",
        scopes: "api refresh_token openid email profile",
    },
};
exports.PRODUCTIVITY_PROVIDER_ORDER = [
    // Productivity
    "google-slides",
    "google-sheets",
    "onenote",
    "google-form",
    "google-docs",
    // Meetings & Calendars
    "google-meet",
    "google-calendar",
    "outlook-calendar",
    "microsoft-teams",
    "zoho-meeting",
    "zoom-meeting",
    // Accounting
    "sage",
    "xero",
    "quickbooks",
    // Commerce, CRM & PM
    "woocommerce",
    "shopify",
    "jira",
    "salesforce",
];
const TENANT_SETTING_GROUP = "tenant_productivity_oauth";
const PLATFORM_SETTING_GROUP = "platform_productivity_oauth";
const MASKED_PLACEHOLDER = "••••••••••••••••";
function isValidProvider(raw) {
    return Object.prototype.hasOwnProperty.call(exports.PRODUCTIVITY_OAUTH_PROVIDERS, raw);
}
function isValidPlatformVendor(raw) {
    return raw === "google" || raw === "onenote" || raw === "zoom" || raw === "zoho";
}
function isMaskedSecretInput(val) {
    const trimmed = val.trim();
    return !trimmed || /^[•*]+$/.test(trimmed);
}
function safeDecrypt(blob) {
    if (!blob?.ciphertext || !blob?.iv || !blob?.authTag)
        return null;
    try {
        return (0, settings_service_1.decryptSecret)(blob.ciphertext, blob.iv, blob.authTag);
    }
    catch {
        return null;
    }
}
function sanitizeBaseUrl(raw) {
    if (!raw || typeof raw !== "string")
        return "";
    const trimmed = raw.trim().replace(/\/+$/, "");
    if (!trimmed)
        return "";
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
            return "";
        return parsed.origin;
    }
    catch {
        return "";
    }
}
function normalizeHttpUrl(raw) {
    if (!raw || typeof raw !== "string")
        return "";
    let trimmed = raw.trim().replace(/\/+$/, "");
    if (!trimmed)
        return "";
    if (!/^https?:\/\//i.test(trimmed)) {
        trimmed = `https://${trimmed}`;
    }
    try {
        const u = new URL(trimmed);
        if (u.protocol !== "http:" && u.protocol !== "https:")
            return "";
        return u.toString().replace(/\/+$/, "");
    }
    catch {
        return "";
    }
}
function normalizeShopifyDomain(raw) {
    if (!raw || typeof raw !== "string")
        return "";
    let cleaned = raw.trim().toLowerCase();
    cleaned = cleaned.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!cleaned)
        return "";
    if (!cleaned.includes(".")) {
        cleaned = `${cleaned}.myshopify.com`;
    }
    if (!/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/.test(cleaned))
        return "";
    return cleaned;
}
const DEFAULT_PRODUCTION_CALLBACK_ORIGIN = "https://masterhrms.com";
function resolveCanonicalPlatformOrigin(req) {
    const configured = sanitizeBaseUrl(process.env.FRONTEND_URL || process.env.APP_URL);
    if (configured && !configured.includes("localhost") && !configured.includes("127.0.0.1")) {
        return configured;
    }
    const rootUrl = sanitizeBaseUrl((0, workspace_host_1.getRootUrl)());
    if (rootUrl && !rootUrl.includes("localhost") && !rootUrl.includes("127.0.0.1")) {
        return rootUrl;
    }
    return DEFAULT_PRODUCTION_CALLBACK_ORIGIN;
}
function resolveDefaultFrontendOrigin(req) {
    const originHeader = sanitizeBaseUrl(typeof req.headers.origin === "string" ? req.headers.origin : "");
    if (originHeader)
        return originHeader;
    const referer = typeof req.headers.referer === "string" ? req.headers.referer.trim() : "";
    if (referer) {
        try {
            return new URL(referer).origin;
        }
        catch { }
    }
    return resolveCanonicalPlatformOrigin(req);
}
function buildRedirectUrl(baseUrl, params) {
    try {
        const u = new URL(baseUrl);
        for (const [k, v] of Object.entries(params)) {
            if (v !== undefined && v !== "")
                u.searchParams.set(k, v);
        }
        return u.toString();
    }
    catch {
        const qs = new URLSearchParams();
        for (const [k, v] of Object.entries(params)) {
            if (v !== undefined && v !== "")
                qs.set(k, v);
        }
        const sep = baseUrl.includes("?") ? "&" : "?";
        return qs.toString() ? `${baseUrl}${sep}${qs.toString()}` : baseUrl;
    }
}
function createPkcePair() {
    const codeVerifier = crypto_1.default.randomBytes(32).toString("base64url");
    const codeChallenge = crypto_1.default.createHash("sha256").update(codeVerifier).digest("base64url");
    return { codeVerifier, codeChallenge };
}
function createProductivityOAuthState(payload) {
    return jsonwebtoken_1.default.sign({
        typ: "tenant_productivity_oauth",
        ...payload,
        nonce: crypto_1.default.randomBytes(12).toString("hex"),
    }, (0, crypto_config_1.getJwtSecret)(), { algorithm: "HS256", expiresIn: "10m" });
}
function verifyProductivityOAuthState(state, expectedProvider) {
    if (!state || typeof state !== "string")
        return null;
    try {
        const decoded = jsonwebtoken_1.default.verify(state, (0, crypto_config_1.getJwtSecret)(), { algorithms: ["HS256"] });
        if (decoded?.typ !== "tenant_productivity_oauth")
            return null;
        if (decoded?.provider !== expectedProvider)
            return null;
        if (typeof decoded?.tenantId !== "string" || !decoded.tenantId)
            return null;
        if (typeof decoded?.redirectUri !== "string" || !decoded.redirectUri)
            return null;
        const mode = decoded?.mode === "platform" ? "platform" : "manual";
        const oauthFlow = decoded?.oauthFlow === "tab" ? "tab" : "redirect";
        return {
            tenantId: decoded.tenantId,
            userId: String(decoded.userId || ""),
            provider: expectedProvider,
            mode,
            redirectUri: decoded.redirectUri,
            returnOrigin: String(decoded.returnOrigin || ""),
            returnPath: String(decoded.returnPath || "/tenant/integrations"),
            oauthFlow,
            codeVerifier: typeof decoded.codeVerifier === "string" ? decoded.codeVerifier : undefined,
        };
    }
    catch {
        return null;
    }
}
async function checkIsWorkspaceAdmin(req, tenantId) {
    if (req.user?.roles?.includes("super_admin"))
        return true;
    if (req.user?.roles?.some((r) => ["admin", "tenant_admin", "workspace_admin", "owner"].includes(r))) {
        return true;
    }
    if (req.user?.workspaceRole === "owner" || req.user?.workspaceRole === "admin") {
        return true;
    }
    const assignment = await prisma.userRoleAssignment.findUnique({
        where: {
            userId_tenantId: {
                userId: req.user.userId,
                tenantId,
            },
        },
        include: { role: true },
    });
    return (Boolean(assignment?.role?.isActive) &&
        ["Workspace Admin", "Tenant Admin", "Administrator", "Owner"].includes(assignment?.role?.name || ""));
}
async function requireTenantAdmin(req, res, next) {
    const tenantId = (0, tenant_1.resolveTenantId)(req, res);
    if (!tenantId)
        return;
    const isAdmin = await checkIsWorkspaceAdmin(req, tenantId);
    if (!isAdmin) {
        return res.status(403).json({ error: "Forbidden: Workspace Administrator access required" });
    }
    req.resolvedAdminTenantId = tenantId;
    return next();
}
const PROVIDER_REQUIRED_ADDON_SLUGS = {
    "google-slides": ["google-slides"],
    "google-sheets": ["google-sheets", "spreadsheet"],
    onenote: ["onenote"],
    "google-form": ["google-forms", "google-form"],
    "google-docs": ["google-docs", "documents"],
    "google-meet": ["google-meet"],
    "google-calendar": ["google-calendar"],
    "outlook-calendar": ["outlook-calendar"],
    "microsoft-teams": ["microsoft-teams", "teams"],
    "zoho-meeting": ["zoho", "zoho-meeting"],
    "zoom-meeting": ["zoom", "zoom-meeting"],
    sage: ["sage"],
    xero: ["xero"],
    quickbooks: ["quickbooks"],
    woocommerce: ["woocommerce-sync", "woocommerce-hub", "woocommerce"],
    shopify: ["shopify-sync", "shopify"],
    jira: ["jira"],
    salesforce: ["salesforce"],
};
async function isTenantAddonEntitledForProvider(tenantId, provider) {
    const slugs = PROVIDER_REQUIRED_ADDON_SLUGS[provider] || [provider];
    // Enforce Super Admin platform-level kill switch if catalog row is explicitly disabled
    // @bounded-exception: internal-service-helper — Internal FN isTenantAddonEntitledForProvider (addon) requires complete scoped set for transactional/business integrity
    const catalogRows = await prisma.addon.findMany({
        where: { slug: { in: slugs } },
        select: { slug: true, status: true },
    });
    if (catalogRows.length > 0 &&
        catalogRows.some((c) => String(c.status || "").toLowerCase() === "disabled")) {
        return false;
    }
    // @bounded-exception: internal-service-helper — Internal FN isTenantAddonEntitledForProvider (tenantAddon) requires complete scoped set for transactional/business integrity
    const rows = await prisma.tenantAddon.findMany({
        where: {
            tenantId,
            addonSlug: { in: slugs },
        },
        select: { status: true, trialEndsAt: true, superAdminOverride: true },
    });
    if (rows.some((r) => r.superAdminOverride === "force_disabled")) {
        return false;
    }
    if (rows.some((r) => r.superAdminOverride === "force_enabled")) {
        return true;
    }
    const now = new Date();
    return rows.some((row) => {
        if (row.status === "active")
            return true;
        if (row.status === "trial") {
            return !(row.trialEndsAt && now > new Date(row.trialEndsAt));
        }
        return false;
    });
}
// ─── Platform-Managed (Super Admin) OAuth App Persistence ────────────────────
async function loadPlatformVendorConfig(vendor) {
    const row = await prisma.setting.findFirst({
        where: { scope: "PLATFORM", scopeId: null, group: PLATFORM_SETTING_GROUP, key: vendor },
    });
    const val = row?.valueJson || {};
    return {
        enabled: Boolean(val.enabled),
        clientId: String(val.clientId || ""),
        clientSecretEnc: val.clientSecretEnc || null,
        callbackBaseUrl: typeof val.callbackBaseUrl === "string" ? val.callbackBaseUrl : "",
        azureTenantId: typeof val.azureTenantId === "string" && val.azureTenantId.trim() ? val.azureTenantId.trim() : "common",
        zohoRegion: typeof val.zohoRegion === "string" && ZOHO_REGIONS[val.zohoRegion] ? val.zohoRegion : "com",
        accountId: typeof val.accountId === "string" ? val.accountId.trim() : "",
        updatedAt: val.updatedAt || row?.updatedAt?.toISOString() || null,
    };
}
async function loadPlatformReadyMap() {
    const [platformGoogle, platformOneNote, platformZoom, platformZoho] = await Promise.all([
        loadPlatformVendorConfig("google"),
        loadPlatformVendorConfig("onenote"),
        loadPlatformVendorConfig("zoom"),
        loadPlatformVendorConfig("zoho"),
    ]);
    return {
        google: Boolean(platformGoogle.enabled && platformGoogle.clientId.trim() && platformGoogle.clientSecretEnc?.ciphertext),
        onenote: Boolean(platformOneNote.enabled && platformOneNote.clientId.trim() && platformOneNote.clientSecretEnc?.ciphertext),
        zoom: Boolean(platformZoom.enabled && platformZoom.clientId.trim() && platformZoom.clientSecretEnc?.ciphertext),
        zoho: Boolean(platformZoho.enabled && platformZoho.clientId.trim() && platformZoho.clientSecretEnc?.ciphertext),
    };
}
async function savePlatformVendorConfig(vendor, data, updatedBy) {
    const existing = await prisma.setting.findFirst({
        where: { scope: "PLATFORM", scopeId: null, group: PLATFORM_SETTING_GROUP, key: vendor },
    });
    const payload = {
        ...data,
        updatedAt: new Date().toISOString(),
    };
    if (existing) {
        await prisma.setting.update({
            where: { id: existing.id },
            data: {
                valueJson: payload,
                valueType: "json",
                updatedBy: updatedBy || null,
            },
        });
    }
    else {
        await prisma.setting.create({
            data: {
                scope: "PLATFORM",
                scopeId: null,
                group: PLATFORM_SETTING_GROUP,
                key: vendor,
                valueJson: payload,
                valueType: "json",
                updatedBy: updatedBy || null,
            },
        });
    }
}
function serializePlatformVendorConfig(vendor, stored, defaultOrigin) {
    const hasClientSecret = Boolean(stored.clientSecretEnc?.ciphertext);
    const configured = Boolean(stored.clientId.trim() && hasClientSecret);
    const ready = Boolean(stored.enabled && configured);
    const effectiveBaseUrl = sanitizeBaseUrl(stored.callbackBaseUrl) || defaultOrigin;
    const callbackUrls = vendor === "google"
        ? [
            { id: "google-slides", label: "Google Slides", url: `${effectiveBaseUrl}/google-slides/oauth/callback` },
            { id: "google-sheets", label: "Google Sheets", url: `${effectiveBaseUrl}/google-sheets/oauth/callback` },
            { id: "google-form", label: "Google Form", url: `${effectiveBaseUrl}/google-form/oauth/callback` },
            { id: "google-docs", label: "Google Docs", url: `${effectiveBaseUrl}/google-docs/oauth/callback` },
            { id: "google-meet", label: "Google Meet", url: `${effectiveBaseUrl}/google-meet/oauth/callback` },
            { id: "google-calendar", label: "Google Calendar", url: `${effectiveBaseUrl}/google-calendar/oauth/callback` },
        ]
        : vendor === "zoom"
            ? [
                {
                    id: "zoom-meeting",
                    label: "Zoom Meeting",
                    url: `${effectiveBaseUrl}/api/integrations/productivity/zoom-meeting/oauth/callback`,
                },
            ]
            : vendor === "zoho"
                ? [
                    {
                        id: "zoho-meeting",
                        label: "Zoho Meeting",
                        url: `${effectiveBaseUrl}/api/integrations/productivity/zoho-meeting/oauth/callback`,
                    },
                ]
                : [
                    { id: "onenote", label: "Microsoft OneNote", url: `${effectiveBaseUrl}/auth/onenote/callback` },
                    { id: "outlook-calendar", label: "Outlook Calendar", url: `${effectiveBaseUrl}/outlook-calendar/callback` },
                    {
                        id: "microsoft-teams",
                        label: "Microsoft Teams",
                        url: `${effectiveBaseUrl}/api/integrations/productivity/microsoft-teams/oauth/callback`,
                    },
                ];
    return {
        vendor,
        enabled: stored.enabled,
        configured,
        ready,
        clientId: stored.clientId,
        hasClientSecret,
        clientSecretMasked: hasClientSecret ? MASKED_PLACEHOLDER : "",
        callbackBaseUrl: stored.callbackBaseUrl || "",
        effectiveBaseUrl,
        ...(vendor === "onenote" ? { azureTenantId: stored.azureTenantId || "common" } : {}),
        ...(vendor === "zoho" ? { zohoRegion: stored.zohoRegion || "com" } : {}),
        ...(vendor === "zoom" ? { accountId: stored.accountId || "" } : {}),
        callbackUrls,
        updatedAt: stored.updatedAt || null,
    };
}
// ─── Tenant-Scoped Config Persistence ────────────────────────────────────────
function hydrateStoredConfig(val, fallbackUpdatedAt) {
    return {
        enabled: Boolean(val.enabled),
        connectionMode: val.connectionMode === "platform" ? "platform" : "manual",
        clientId: String(val.clientId || ""),
        clientSecretEnc: val.clientSecretEnc || null,
        email: typeof val.email === "string" ? val.email : "",
        calendarId: typeof val.calendarId === "string" ? val.calendarId : "",
        azureTenantId: typeof val.azureTenantId === "string" && val.azureTenantId.trim() ? val.azureTenantId.trim() : "common",
        zohoRegion: typeof val.zohoRegion === "string" && ZOHO_REGIONS[val.zohoRegion] ? val.zohoRegion : "com",
        accountId: typeof val.accountId === "string" ? val.accountId : "",
        serviceAccountJsonEnc: val.serviceAccountJsonEnc || null,
        serviceAccountEmail: val.serviceAccountEmail || null,
        serviceAccountProjectId: val.serviceAccountProjectId || null,
        environmentMode: val.environmentMode === "live" ? "live" : "sandbox",
        defaultSalesAccount: typeof val.defaultSalesAccount === "string" ? val.defaultSalesAccount : "",
        defaultPurchaseAccount: typeof val.defaultPurchaseAccount === "string" ? val.defaultPurchaseAccount : "",
        xeroTenantId: val.xeroTenantId || null,
        xeroTenantName: val.xeroTenantName || null,
        xeroAccounts: Array.isArray(val.xeroAccounts) ? val.xeroAccounts : [],
        realmId: val.realmId || null,
        storeUrl: typeof val.storeUrl === "string" ? val.storeUrl : "",
        consumerKey: typeof val.consumerKey === "string" ? val.consumerKey : "",
        consumerSecretEnc: val.consumerSecretEnc || null,
        shopifyAuthMode: val.shopifyAuthMode === "access_token" ? "access_token" : "client_credentials",
        jiraUrl: typeof val.jiraUrl === "string" ? val.jiraUrl : "",
        jiraEmail: typeof val.jiraEmail === "string" ? val.jiraEmail : "",
        apiTokenEnc: val.apiTokenEnc || null,
        salesforceLoginUrl: typeof val.salesforceLoginUrl === "string" && val.salesforceLoginUrl.trim()
            ? val.salesforceLoginUrl.trim()
            : "https://login.salesforce.com",
        instanceUrl: val.instanceUrl || null,
        authenticated: Boolean(val.authenticated),
        connectedAccountEmail: val.connectedAccountEmail || null,
        connectedAccountName: val.connectedAccountName || null,
        authenticatedAt: val.authenticatedAt || null,
        tokenExpiresAt: val.tokenExpiresAt || null,
        accessTokenEnc: val.accessTokenEnc || null,
        refreshTokenEnc: val.refreshTokenEnc || null,
        lastError: val.lastError || null,
        updatedAt: val.updatedAt || fallbackUpdatedAt || null,
    };
}
async function loadStoredConfig(tenantId, provider) {
    const row = await prisma.setting.findFirst({
        where: { scope: "TENANT", scopeId: tenantId, group: TENANT_SETTING_GROUP, key: provider },
    });
    return hydrateStoredConfig(row?.valueJson || {}, row?.updatedAt?.toISOString() || null);
}
async function saveStoredConfig(tenantId, provider, data, updatedBy) {
    const existing = await prisma.setting.findFirst({
        where: { scope: "TENANT", scopeId: tenantId, group: TENANT_SETTING_GROUP, key: provider },
    });
    const payload = {
        ...data,
        updatedAt: new Date().toISOString(),
    };
    if (existing) {
        await prisma.setting.update({
            where: { id: existing.id },
            data: {
                valueJson: payload,
                valueType: "json",
                updatedBy: updatedBy || null,
            },
        });
    }
    else {
        await prisma.setting.create({
            data: {
                scope: "TENANT",
                scopeId: tenantId,
                group: TENANT_SETTING_GROUP,
                key: provider,
                valueJson: payload,
                valueType: "json",
                updatedBy: updatedBy || null,
            },
        });
    }
}
function serializeProviderConfig(provider, stored, platformReadyMap) {
    const meta = exports.PRODUCTIVITY_OAUTH_PROVIDERS[provider];
    const hasClientSecret = Boolean(stored.clientSecretEnc?.ciphertext);
    const hasServiceAccountJson = Boolean(stored.serviceAccountJsonEnc?.ciphertext);
    const hasConsumerSecret = Boolean(stored.consumerSecretEnc?.ciphertext);
    const hasApiToken = Boolean(stored.apiTokenEnc?.ciphertext);
    const hasAccessToken = Boolean(stored.accessTokenEnc?.ciphertext);
    const platformAvailable = meta.platformVendorKey
        ? Boolean(platformReadyMap[meta.platformVendorKey])
        : false;
    let canAuthenticateManual = false;
    if (meta.authMechanism === "oauth" || meta.authMechanism === "oauth_pkce") {
        canAuthenticateManual = Boolean(stored.clientId.trim() && hasClientSecret);
    }
    else if (meta.authMechanism === "service_account_or_oauth") {
        canAuthenticateManual = Boolean((stored.calendarId?.trim() && hasServiceAccountJson) || (stored.clientId.trim() && hasClientSecret));
    }
    else if (meta.authMechanism === "s2s_oauth") {
        canAuthenticateManual = Boolean(stored.accountId?.trim() && stored.clientId.trim() && hasClientSecret);
    }
    else if (meta.authMechanism === "api_key") {
        canAuthenticateManual = Boolean(stored.storeUrl?.trim() && stored.consumerKey?.trim() && hasConsumerSecret);
    }
    else if (meta.authMechanism === "shopify_dual") {
        canAuthenticateManual =
            stored.shopifyAuthMode === "access_token"
                ? Boolean(stored.storeUrl?.trim() && hasAccessToken)
                : Boolean(stored.storeUrl?.trim() && stored.clientId.trim() && hasClientSecret);
    }
    else if (meta.authMechanism === "api_token") {
        canAuthenticateManual = Boolean(stored.jiraUrl?.trim() && stored.jiraEmail?.trim() && hasApiToken);
    }
    return {
        provider,
        name: meta.name,
        group: meta.group,
        vendor: meta.vendor,
        authMechanism: meta.authMechanism,
        platformVendorKey: meta.platformVendorKey || null,
        callbackPath: meta.callbackPath || null,
        enabled: stored.enabled,
        connectionMode: stored.connectionMode || (platformAvailable && !canAuthenticateManual ? "platform" : "manual"),
        platformAvailable,
        clientId: stored.clientId,
        hasClientSecret,
        clientSecretMasked: hasClientSecret ? MASKED_PLACEHOLDER : "",
        ...(meta.hasEmailField ? { email: stored.email || "" } : {}),
        ...(provider === "google-meet" || provider === "google-calendar"
            ? { calendarId: stored.calendarId || "" }
            : {}),
        ...(provider === "google-calendar"
            ? {
                hasServiceAccountJson,
                serviceAccountEmail: stored.serviceAccountEmail || null,
                serviceAccountProjectId: stored.serviceAccountProjectId || null,
            }
            : {}),
        ...(provider === "outlook-calendar" || provider === "microsoft-teams"
            ? { azureTenantId: stored.azureTenantId || "common" }
            : {}),
        ...(provider === "zoho-meeting" ? { zohoRegion: stored.zohoRegion || "com" } : {}),
        ...(provider === "zoom-meeting" ? { accountId: stored.accountId || "" } : {}),
        ...(provider === "xero" || provider === "quickbooks"
            ? { environmentMode: stored.environmentMode || "sandbox" }
            : {}),
        ...(provider === "xero"
            ? {
                defaultSalesAccount: stored.defaultSalesAccount || "",
                defaultPurchaseAccount: stored.defaultPurchaseAccount || "",
                xeroTenantId: stored.xeroTenantId || null,
                xeroTenantName: stored.xeroTenantName || null,
                xeroAccounts: stored.xeroAccounts || [],
            }
            : {}),
        ...(provider === "quickbooks" ? { realmId: stored.realmId || null } : {}),
        ...(provider === "woocommerce"
            ? {
                storeUrl: stored.storeUrl || "",
                consumerKey: stored.consumerKey || "",
                hasConsumerSecret,
                consumerSecretMasked: hasConsumerSecret ? MASKED_PLACEHOLDER : "",
            }
            : {}),
        ...(provider === "shopify"
            ? {
                storeUrl: stored.storeUrl || "",
                shopifyAuthMode: stored.shopifyAuthMode || "client_credentials",
                hasAccessToken,
                accessTokenMasked: hasAccessToken ? MASKED_PLACEHOLDER : "",
            }
            : {}),
        ...(provider === "jira"
            ? {
                jiraUrl: stored.jiraUrl || "",
                jiraEmail: stored.jiraEmail || "",
                hasApiToken,
                apiTokenMasked: hasApiToken ? MASKED_PLACEHOLDER : "",
            }
            : {}),
        ...(provider === "salesforce"
            ? {
                salesforceLoginUrl: stored.salesforceLoginUrl || "https://login.salesforce.com",
                instanceUrl: stored.instanceUrl || null,
            }
            : {}),
        canAuthenticate: canAuthenticateManual,
        canAuthenticateManual,
        authenticated: stored.authenticated,
        connectedAccountEmail: stored.connectedAccountEmail || null,
        connectedAccountName: stored.connectedAccountName || null,
        authenticatedAt: stored.authenticatedAt || null,
        tokenExpiresAt: stored.tokenExpiresAt || null,
        lastError: stored.lastError || null,
        updatedAt: stored.updatedAt || null,
    };
}
// ─── Helper: Fetch Xero Connections & Chart of Accounts ──────────────────────
async function fetchXeroConnectionsAndAccounts(accessToken) {
    let tenantId = null;
    let tenantName = null;
    const accounts = [];
    try {
        const connRes = await fetch("https://api.xero.com/connections", {
            headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
        });
        if (connRes.ok) {
            const conns = await connRes.json().catch(() => []);
            if (Array.isArray(conns) && conns.length > 0) {
                const org = conns.find((c) => c.tenantType === "ORGANISATION") || conns[0];
                tenantId = org?.tenantId || null;
                tenantName = org?.tenantName || null;
            }
        }
        if (tenantId) {
            const accRes = await fetch("https://api.xero.com/api.xro/2.0/Accounts", {
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    "Xero-tenant-id": tenantId,
                    Accept: "application/json",
                },
            });
            if (accRes.ok) {
                const accData = await accRes.json().catch(() => ({}));
                if (Array.isArray(accData?.Accounts)) {
                    for (const a of accData.Accounts) {
                        if (a.Status === "ACTIVE" && a.Code && a.Name) {
                            accounts.push({
                                accountId: String(a.AccountID || a.Code),
                                code: String(a.Code),
                                name: String(a.Name),
                                type: String(a.Type || ""),
                            });
                        }
                    }
                }
            }
        }
    }
    catch { }
    return { tenantId, tenantName, accounts };
}
/**
 * Shared public OAuth callback handler for ALL OAuth-based tenant integrations:
 * Google Slides/Sheets/Form/Docs/Meet/Calendar, OneNote, Outlook Calendar,
 * Zoho Meeting, Sage, Xero, QuickBooks, Salesforce (with PKCE).
 */
async function handleProductivityOAuthCallback(providerParam, req, res) {
    const providerRaw = String(providerParam || "").toLowerCase();
    const fallbackOrigin = resolveDefaultFrontendOrigin(req);
    if (!isValidProvider(providerRaw)) {
        return res.redirect(buildRedirectUrl(`${fallbackOrigin}/tenant/integrations`, {
            oauth_error: `Unsupported integration provider: ${providerRaw}`,
        }));
    }
    const provider = providerRaw;
    const meta = exports.PRODUCTIVITY_OAUTH_PROVIDERS[provider];
    const state = typeof req.query?.state === "string" ? req.query.state : "";
    const code = typeof req.query?.code === "string" ? req.query.code : "";
    const realmIdFromQuery = typeof req.query?.realmId === "string" ? req.query.realmId.trim() : "";
    const providerError = (typeof req.query?.error_description === "string" && req.query.error_description) ||
        (typeof req.query?.error === "string" && req.query.error) ||
        "";
    const parsedState = verifyProductivityOAuthState(state, provider);
    const stateRedirectOrigin = parsedState?.redirectUri ? sanitizeBaseUrl(parsedState.redirectUri) : "";
    const returnOrigin = oauth_factory_1.OAuthFactory.sanitizeReturnOrigin(parsedState?.returnOrigin, stateRedirectOrigin || fallbackOrigin);
    const returnPath = oauth_factory_1.OAuthFactory.sanitizeReturnPath(parsedState?.returnPath, "/tenant/integrations");
    const isTabFlow = parsedState?.oauthFlow === "tab";
    const targetUrl = isTabFlow
        ? `${returnOrigin}/oauth/meeting-complete`
        : `${returnOrigin}${returnPath}`;
    const redirectWithError = async (message) => {
        if (parsedState?.tenantId) {
            try {
                const current = await loadStoredConfig(parsedState.tenantId, provider);
                await saveStoredConfig(parsedState.tenantId, provider, { ...current, lastError: message }, parsedState.userId || null);
            }
            catch { }
        }
        return res.redirect(buildRedirectUrl(targetUrl, {
            productivity_oauth: provider,
            oauth_mode: parsedState?.mode || "manual",
            oauth_status: "error",
            oauth_error: message,
            ...(isTabFlow ? { oauth_flow: "tab" } : {}),
        }));
    };
    if (!parsedState) {
        return res.redirect(buildRedirectUrl(targetUrl, {
            productivity_oauth: provider,
            oauth_status: "error",
            oauth_error: `${meta.name} OAuth session expired or invalid. Please try authenticating again.`,
        }));
    }
    if (providerError) {
        return redirectWithError(`${meta.name} authentication cancelled or denied: ${providerError}`);
    }
    if (!code) {
        return redirectWithError(`Missing authorization code from ${meta.name}.`);
    }
    try {
        const stored = await loadStoredConfig(parsedState.tenantId, provider);
        let clientId = "";
        let clientSecret = null;
        let tokenUrl = meta.tokenUrl || "";
        if (parsedState.mode === "platform" && meta.platformVendorKey) {
            const platformCfg = await loadPlatformVendorConfig(meta.platformVendorKey);
            clientId = platformCfg.clientId;
            clientSecret = safeDecrypt(platformCfg.clientSecretEnc);
            if (meta.vendor === "microsoft" && platformCfg.azureTenantId) {
                tokenUrl = `https://login.microsoftonline.com/${encodeURIComponent(platformCfg.azureTenantId)}/oauth2/v2.0/token`;
            }
            else if (meta.vendor === "zoho") {
                const dc = ZOHO_REGIONS[platformCfg.zohoRegion || "com"] || ZOHO_REGIONS.com;
                tokenUrl = `${dc.accountsBase}/oauth/v2/token`;
            }
            if (!platformCfg.enabled || !clientId || !clientSecret) {
                return redirectWithError(`Platform One-Click ${meta.name} App is not configured or enabled by Super Admin.`);
            }
        }
        else {
            clientId = stored.clientId;
            clientSecret = safeDecrypt(stored.clientSecretEnc);
            if (!clientId || !clientSecret) {
                return redirectWithError(`Client ID and Client Secret must be saved before authenticating ${meta.name}.`);
            }
            if (meta.vendor === "microsoft" && stored.azureTenantId) {
                tokenUrl = `https://login.microsoftonline.com/${encodeURIComponent(stored.azureTenantId)}/oauth2/v2.0/token`;
            }
            else if (meta.vendor === "zoho") {
                const dc = ZOHO_REGIONS[stored.zohoRegion || "com"] || ZOHO_REGIONS.com;
                tokenUrl = `${dc.accountsBase}/oauth/v2/token`;
            }
            else if (meta.vendor === "salesforce") {
                const sfBase = normalizeHttpUrl(stored.salesforceLoginUrl) || "https://login.salesforce.com";
                tokenUrl = `${sfBase}/services/oauth2/token`;
            }
        }
        const tokenBody = new URLSearchParams({
            code,
            redirect_uri: parsedState.redirectUri,
            grant_type: "authorization_code",
        });
        const tokenHeaders = {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
        };
        if (meta.tokenAuthMethod === "basic") {
            tokenHeaders.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
        }
        else {
            tokenBody.set("client_id", clientId);
            tokenBody.set("client_secret", clientSecret);
        }
        if (meta.vendor === "microsoft" && meta.scopes) {
            tokenBody.set("scope", meta.scopes);
        }
        if (parsedState.codeVerifier) {
            tokenBody.set("code_verifier", parsedState.codeVerifier);
        }
        const safeTokenUrl = await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(tokenUrl, { allowHttpInDev: false });
        const tokenRes = await fetch(safeTokenUrl.url, {
            method: "POST",
            headers: tokenHeaders,
            body: tokenBody,
            redirect: "error",
        });
        const tokenData = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenData.access_token) {
            const errMsg = tokenData.error_description ||
                tokenData.error?.message ||
                tokenData.error ||
                `Failed to exchange ${meta.name} authorization code`;
            return redirectWithError(String(errMsg));
        }
        // Fetch provider-specific connected account & organization metadata (best-effort)
        let connectedEmail = stored.email || null;
        let connectedName = null;
        let xeroTenantId = stored.xeroTenantId || null;
        let xeroTenantName = stored.xeroTenantName || null;
        let xeroAccounts = stored.xeroAccounts || [];
        let realmId = realmIdFromQuery || stored.realmId || null;
        let instanceUrl = typeof tokenData.instance_url === "string" ? tokenData.instance_url : stored.instanceUrl || null;
        try {
            if (meta.vendor === "google" && meta.userInfoUrl) {
                const userRes = await fetch(meta.userInfoUrl, {
                    headers: { Authorization: `Bearer ${tokenData.access_token}` },
                });
                if (userRes.ok) {
                    const userData = await userRes.json().catch(() => ({}));
                    connectedEmail = userData.email || connectedEmail;
                    connectedName = userData.name || null;
                }
            }
            else if (meta.vendor === "microsoft" && meta.userInfoUrl) {
                const userRes = await fetch(meta.userInfoUrl, {
                    headers: { Authorization: `Bearer ${tokenData.access_token}` },
                });
                if (userRes.ok) {
                    const userData = await userRes.json().catch(() => ({}));
                    connectedEmail = userData.mail || userData.userPrincipalName || connectedEmail;
                    connectedName = userData.displayName || null;
                }
            }
            else if (meta.vendor === "xero") {
                const xeroInfo = await fetchXeroConnectionsAndAccounts(String(tokenData.access_token));
                xeroTenantId = xeroInfo.tenantId || xeroTenantId;
                xeroTenantName = xeroInfo.tenantName || xeroTenantName;
                if (xeroInfo.accounts.length > 0)
                    xeroAccounts = xeroInfo.accounts;
                connectedName = xeroTenantName || "Xero Organisation";
            }
            else if (meta.vendor === "quickbooks") {
                const isLive = stored.environmentMode === "live";
                if (realmId) {
                    const qboApiBase = isLive
                        ? "https://quickbooks.api.intuit.com"
                        : "https://sandbox-quickbooks.api.intuit.com";
                    const infoRes = await fetch(`${qboApiBase}/v3/company/${encodeURIComponent(realmId)}/companyinfo/${encodeURIComponent(realmId)}`, {
                        headers: {
                            Authorization: `Bearer ${tokenData.access_token}`,
                            Accept: "application/json",
                        },
                    });
                    if (infoRes.ok) {
                        const infoData = await infoRes.json().catch(() => ({}));
                        connectedName = infoData?.CompanyInfo?.CompanyName || `QuickBooks Realm ${realmId}`;
                        connectedEmail = infoData?.CompanyInfo?.Email?.Address || connectedEmail;
                    }
                    else {
                        connectedName = `QuickBooks Realm ${realmId}`;
                    }
                }
            }
            else if (meta.vendor === "sage" && meta.userInfoUrl) {
                const uRes = await fetch(meta.userInfoUrl, {
                    headers: { Authorization: `Bearer ${tokenData.access_token}`, Accept: "application/json" },
                });
                if (uRes.ok) {
                    const uData = await uRes.json().catch(() => ({}));
                    connectedEmail = uData?.email || connectedEmail;
                    connectedName = uData?.displayed_as || "Sage Business Cloud";
                }
            }
            else if (meta.vendor === "salesforce" && typeof tokenData.id === "string") {
                const safeSfId = await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(tokenData.id, {
                    allowHttpInDev: false,
                    allowedHostnames: ["login.salesforce.com", "test.salesforce.com", ".salesforce.com", ".my.salesforce.com", ".force.com"],
                });
                const uRes = await fetch(safeSfId.url, {
                    headers: { Authorization: `Bearer ${tokenData.access_token}`, Accept: "application/json" },
                    redirect: "error",
                });
                if (uRes.ok) {
                    const uData = await uRes.json().catch(() => ({}));
                    connectedEmail = uData?.email || uData?.username || connectedEmail;
                    connectedName = uData?.display_name || "Salesforce Org";
                }
            }
            else if (meta.vendor === "zoho") {
                connectedName = `Zoho Meeting (${(stored.zohoRegion || "com").toUpperCase()})`;
            }
            else if (meta.vendor === "zoom" && meta.userInfoUrl) {
                const uRes = await fetch(meta.userInfoUrl, {
                    headers: { Authorization: `Bearer ${tokenData.access_token}`, Accept: "application/json" },
                });
                if (uRes.ok) {
                    const uData = await uRes.json().catch(() => ({}));
                    connectedEmail = uData?.email || connectedEmail;
                    const full = `${uData?.first_name || ""} ${uData?.last_name || ""}`.trim();
                    connectedName = full || uData?.display_name || "Zoom Account";
                }
            }
        }
        catch { }
        const accessTokenEnc = (0, settings_service_1.encryptSecret)(String(tokenData.access_token));
        const refreshTokenEnc = tokenData.refresh_token
            ? (0, settings_service_1.encryptSecret)(String(tokenData.refresh_token))
            : stored.refreshTokenEnc || null;
        const expiresInSec = Number(tokenData.expires_in) || 3600;
        const tokenExpiresAt = new Date(Date.now() + expiresInSec * 1000).toISOString();
        await saveStoredConfig(parsedState.tenantId, provider, {
            ...stored,
            enabled: true,
            connectionMode: parsedState.mode,
            authenticated: true,
            connectedAccountEmail: connectedEmail,
            connectedAccountName: connectedName,
            xeroTenantId,
            xeroTenantName,
            xeroAccounts,
            realmId,
            instanceUrl,
            authenticatedAt: new Date().toISOString(),
            tokenExpiresAt,
            accessTokenEnc,
            refreshTokenEnc,
            lastError: null,
        }, parsedState.userId || null);
        return res.redirect(buildRedirectUrl(targetUrl, {
            productivity_oauth: provider,
            oauth_mode: parsedState.mode,
            oauth_status: "connected",
            ...(connectedEmail ? { email: connectedEmail } : {}),
            ...(isTabFlow ? { oauth_flow: "tab" } : {}),
        }));
    }
    catch (err) {
        console.error(`[ProductivityOAuth] Callback error for ${provider}:`, err);
        return redirectWithError(err?.message || `Failed to complete ${meta.name} authentication.`);
    }
}
exports.tenantProductivityOAuthRouter = (0, express_1.Router)();
// ─── SUPER ADMIN ROUTES (MUST come before /:provider wildcard routes!) ───────
exports.tenantProductivityOAuthRouter.get("/platform", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const defaultOrigin = resolveCanonicalPlatformOrigin(req);
        const [googleCfg, onenoteCfg, zoomCfg, zohoCfg, walletCfg] = await Promise.all([
            loadPlatformVendorConfig("google"),
            loadPlatformVendorConfig("onenote"),
            loadPlatformVendorConfig("zoom"),
            loadPlatformVendorConfig("zoho"),
            (0, digital_id_wallet_config_service_1.getSanitizedDigitalWalletConfig)().catch(() => null),
        ]);
        return res.json({
            success: true,
            defaultCallbackBaseUrl: defaultOrigin,
            googleCloud: walletCfg
                ? {
                    projectId: walletCfg.google.projectId,
                    hasApiKey: walletCfg.google.hasApiKey,
                    apiKeyUid: walletCfg.google.apiKeyUid,
                    enabledApis: walletCfg.google.enabledApis,
                    serviceAccountEmail: walletCfg.google.serviceAccountEmail,
                    consoleCredentialsUrl: walletCfg.google.consoleCredentialsUrl,
                }
                : null,
            platform: {
                google: serializePlatformVendorConfig("google", googleCfg, defaultOrigin),
                onenote: serializePlatformVendorConfig("onenote", onenoteCfg, defaultOrigin),
                zoom: serializePlatformVendorConfig("zoom", zoomCfg, defaultOrigin),
                zoho: serializePlatformVendorConfig("zoho", zohoCfg, defaultOrigin),
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load platform productivity OAuth config" });
    }
});
exports.tenantProductivityOAuthRouter.put("/platform/:vendor", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const vendorRaw = String(req.params.vendor || "").toLowerCase();
        if (!isValidPlatformVendor(vendorRaw)) {
            return res.status(400).json({ error: `Unsupported platform vendor '${vendorRaw}'. Use 'google', 'onenote', 'zoom', or 'zoho'.` });
        }
        const existing = await loadPlatformVendorConfig(vendorRaw);
        const enabled = req.body?.enabled !== undefined ? Boolean(req.body.enabled) : existing.enabled;
        const clientId = req.body?.clientId !== undefined ? String(req.body.clientId).trim() : existing.clientId;
        const rawSecret = req.body?.clientSecret !== undefined ? String(req.body.clientSecret).trim() : "";
        let callbackBaseUrl = existing.callbackBaseUrl || "";
        if (req.body?.callbackBaseUrl !== undefined) {
            const rawBase = String(req.body.callbackBaseUrl || "").trim();
            if (rawBase) {
                const clean = sanitizeBaseUrl(rawBase);
                if (!clean) {
                    return res.status(400).json({ error: "Platform Callback Base URL must be a valid http(s) URL." });
                }
                callbackBaseUrl = clean;
            }
            else {
                callbackBaseUrl = "";
            }
        }
        let azureTenantId = existing.azureTenantId || "common";
        if (vendorRaw === "onenote" && req.body?.azureTenantId !== undefined) {
            azureTenantId = String(req.body.azureTenantId || "").trim() || "common";
        }
        let zohoRegion = existing.zohoRegion || "com";
        if (vendorRaw === "zoho" && req.body?.zohoRegion !== undefined) {
            const nextReg = String(req.body.zohoRegion || "com").trim().toLowerCase();
            if (ZOHO_REGIONS[nextReg])
                zohoRegion = nextReg;
        }
        let accountId = existing.accountId || "";
        if (vendorRaw === "zoom" && req.body?.accountId !== undefined) {
            accountId = String(req.body.accountId || "").trim();
        }
        let clientSecretEnc = existing.clientSecretEnc;
        if (rawSecret && !isMaskedSecretInput(rawSecret)) {
            clientSecretEnc = (0, settings_service_1.encryptSecret)(rawSecret);
        }
        const updated = {
            enabled,
            clientId,
            clientSecretEnc,
            callbackBaseUrl,
            ...(vendorRaw === "onenote" ? { azureTenantId } : {}),
            ...(vendorRaw === "zoho" ? { zohoRegion } : {}),
            ...(vendorRaw === "zoom" ? { accountId } : {}),
        };
        await savePlatformVendorConfig(vendorRaw, updated, req.user?.userId || null);
        (0, super_audit_1.writeSuperAuditLog)(req, {
            action: `platform_productivity_oauth.${vendorRaw}.updated`,
            entityType: "PlatformSetting",
            entityId: `${PLATFORM_SETTING_GROUP}:${vendorRaw}`,
            after: {
                vendor: vendorRaw,
                enabled,
                hasClientId: Boolean(clientId),
                hasClientSecret: Boolean(clientSecretEnc?.ciphertext),
                callbackBaseUrl: callbackBaseUrl || "auto",
            },
        }).catch(() => { });
        const defaultOrigin = resolveCanonicalPlatformOrigin(req);
        const serialized = serializePlatformVendorConfig(vendorRaw, updated, defaultOrigin);
        return res.json({
            success: true,
            message: `${vendorRaw === "google"
                ? "Google Productivity & Meetings"
                : vendorRaw === "zoom"
                    ? "Zoom Meeting OAuth"
                    : vendorRaw === "zoho"
                        ? "Zoho Meeting OAuth"
                        : "Microsoft 365 (Teams, OneNote & Outlook)"} Platform App saved securely.`,
            config: serialized,
        });
    }
    catch (err) {
        return res.status(err?.status || 500).json({
            error: err?.message || "Failed to save platform productivity OAuth config",
        });
    }
});
exports.tenantProductivityOAuthRouter.post("/platform/:vendor/test", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    const startedAt = Date.now();
    try {
        const vendorRaw = String(req.params.vendor || "").trim().toLowerCase();
        if (!isValidPlatformVendor(vendorRaw)) {
            return res.status(400).json({
                success: false,
                error: `Unsupported platform productivity vendor: ${vendorRaw}`,
            });
        }
        const existing = await loadPlatformVendorConfig(vendorRaw);
        const clientId = req.body?.clientId !== undefined ? String(req.body.clientId || "").trim() : existing.clientId.trim();
        const rawSecret = req.body?.clientSecret !== undefined ? String(req.body.clientSecret || "").trim() : "";
        const clientSecret = rawSecret && !isMaskedSecretInput(rawSecret) ? rawSecret : safeDecrypt(existing.clientSecretEnc) || "";
        const accountId = req.body?.accountId !== undefined ? String(req.body.accountId || "").trim() : (existing.accountId || "").trim();
        const azureTenantId = req.body?.azureTenantId !== undefined
            ? String(req.body.azureTenantId || "common").trim() || "common"
            : (existing.azureTenantId || "common").trim();
        const rawZohoRegion = String(req.body?.zohoRegion !== undefined ? req.body.zohoRegion : existing.zohoRegion || "com")
            .trim()
            .toLowerCase();
        const zohoRegion = ZOHO_REGIONS[rawZohoRegion] ? rawZohoRegion : "com";
        const defaultOrigin = resolveCanonicalPlatformOrigin(req);
        const rawBase = req.body?.callbackBaseUrl !== undefined
            ? String(req.body.callbackBaseUrl || "").trim()
            : existing.callbackBaseUrl || "";
        const baseOrigin = rawBase ? sanitizeBaseUrl(rawBase) : defaultOrigin;
        if (!baseOrigin) {
            return res.status(400).json({
                success: false,
                error: "Platform Callback Base URL must be a valid http(s) origin.",
            });
        }
        if (!clientId) {
            return res.status(400).json({ success: false, error: "OAuth Client ID is required." });
        }
        if (!clientSecret) {
            return res.status(400).json({ success: false, error: "OAuth Client Secret is required." });
        }
        if (vendorRaw === "zoom") {
            const redirectUri = `${baseOrigin}/api/integrations/productivity/zoom-meeting/oauth/callback`;
            const probeUrl = `https://zoom.us/oauth/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}`;
            if (accountId) {
                const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
                const tokenRes = await fetch(`https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(accountId)}`, { method: "POST", headers: { Authorization: `Basic ${basic}` } });
                const tokenData = await tokenRes.json().catch(() => ({}));
                if (!tokenRes.ok || !tokenData.access_token) {
                    return res.status(400).json({
                        success: false,
                        error: tokenData.reason || tokenData.error || "Zoom S2S token verification failed.",
                    });
                }
                return res.json({
                    success: true,
                    latencyMs: Date.now() - startedAt,
                    redirectUri,
                    sampleAuthorizeUrl: probeUrl,
                    message: `Zoom S2S & OAuth verified cleanly. Live Zoom token issued (Redirect URI: ${redirectUri}).`,
                });
            }
            const metaRes = await fetch("https://zoom.us/.well-known/oauth-authorization-server", { method: "GET" }).catch(() => null);
            return res.json({
                success: true,
                latencyMs: Date.now() - startedAt,
                redirectUri,
                sampleAuthorizeUrl: probeUrl,
                discoveryReachable: Boolean(metaRes?.ok),
                message: `Zoom OAuth configuration verified (${metaRes?.ok ? "Zoom OAuth endpoint reachable" : "Credentials formatted"} · Redirect URI: ${redirectUri}).`,
            });
        }
        if (vendorRaw === "zoho") {
            const redirectUri = `${baseOrigin}/api/integrations/productivity/zoho-meeting/oauth/callback`;
            const metaUrl = `https://accounts.zoho.${zohoRegion}/.well-known/openid-configuration`;
            const metaRes = await fetch(metaUrl, { method: "GET" }).catch(() => null);
            return res.json({
                success: true,
                latencyMs: Date.now() - startedAt,
                redirectUri,
                zohoRegion,
                discoveryReachable: Boolean(metaRes?.ok),
                message: `Zoho Meeting OAuth (${zohoRegion.toUpperCase()}) verified cleanly (${metaRes?.ok ? "Zoho Accounts endpoint reachable" : "Credentials formatted"} · Redirect URI: ${redirectUri}).`,
            });
        }
        if (vendorRaw === "onenote") {
            if (!/^[a-zA-Z0-9.-]{1,128}$/.test(azureTenantId)) {
                return res.status(400).json({ success: false, error: "Invalid Azure Tenant ID format." });
            }
            const redirectUri = `${baseOrigin}/api/integrations/productivity/microsoft-teams/oauth/callback`;
            const metaUrl = `https://login.microsoftonline.com/${encodeURIComponent(azureTenantId)}/v2.0/.well-known/openid-configuration`;
            const metaRes = await fetch(metaUrl, { method: "GET" }).catch(() => null);
            if (metaRes && metaRes.status === 400) {
                return res.status(400).json({
                    success: false,
                    error: `Microsoft Azure Tenant '${azureTenantId}' returned HTTP 400 from OpenID metadata.`,
                });
            }
            return res.json({
                success: true,
                latencyMs: Date.now() - startedAt,
                redirectUri,
                azureTenantId,
                discoveryReachable: Boolean(metaRes?.ok),
                message: `Microsoft Teams & 365 OAuth verified cleanly (Tenant: ${azureTenantId} · Redirect URI: ${redirectUri}).`,
            });
        }
        // Google Meet & Productivity
        const redirectUri = `${baseOrigin}/api/integrations/productivity/google-meet/oauth/callback`;
        const metaRes = await fetch("https://accounts.google.com/.well-known/openid-configuration", {
            method: "GET",
        }).catch(() => null);
        return res.json({
            success: true,
            latencyMs: Date.now() - startedAt,
            redirectUri,
            discoveryReachable: Boolean(metaRes?.ok),
            message: `Google Meet & Workspace OAuth verified cleanly (${metaRes?.ok ? "Google OAuth discovery reachable" : "Credentials formatted"} · Redirect URI: ${redirectUri}).`,
        });
    }
    catch (err) {
        return res.status(500).json({
            success: false,
            error: err?.message || "Platform productivity OAuth verification failed",
        });
    }
});
// ─── PUBLIC OAUTH CALLBACK ───────────────────────────────────────────────────
exports.tenantProductivityOAuthRouter.get("/:provider/oauth/callback", async (req, res) => {
    return handleProductivityOAuthCallback(String(req.params.provider || ""), req, res);
});
// ─── WORKSPACE-SAFE MEETING ADDON AVAILABILITY, OAUTH CONNECT & PROVISION ────
const MEETING_OAUTH_PROVIDER_SET = new Set([
    "zoom-meeting",
    "zoho-meeting",
    "microsoft-teams",
    "google-meet",
]);
exports.tenantProductivityOAuthRouter.get("/meetings/availability", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const [isAdmin, hubConfiguredMap] = await Promise.all([
            checkIsWorkspaceAdmin(req, tenantId),
            booking_conferencing_service_1.BookingConferencingService.getProviderHubConnectionMap(tenantId).catch(() => ({})),
        ]);
        const providers = await meeting_oauth_bridge_service_1.MeetingOAuthBridgeService.getMeetingAddonsAvailability(tenantId, {
            hubConfiguredMap,
            isAdmin,
        });
        return res.json({ success: true, providers });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load meeting addon availability" });
    }
});
exports.tenantProductivityOAuthRouter.post("/meetings/:provider/oauth/start", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const providerRaw = String(req.params.provider || "").toLowerCase();
        if (!isValidProvider(providerRaw) || !MEETING_OAUTH_PROVIDER_SET.has(providerRaw)) {
            return res.status(400).json({ error: `Unsupported meeting add-on provider: ${providerRaw}` });
        }
        const meta = exports.PRODUCTIVITY_OAUTH_PROVIDERS[providerRaw];
        const entitled = await isTenantAddonEntitledForProvider(tenantId, providerRaw);
        if (!entitled) {
            return res.status(403).json({
                error: `${meta.name} add-on is locked for this organization. Please purchase it first or contact your Admin.`,
                code: "ADDON_REQUIRED",
                provider: providerRaw,
            });
        }
        const stored = await loadStoredConfig(tenantId, providerRaw);
        const platformCfg = meta.platformVendorKey
            ? await loadPlatformVendorConfig(meta.platformVendorKey)
            : null;
        const platformSecret = platformCfg ? safeDecrypt(platformCfg.clientSecretEnc) : null;
        const manualSecret = safeDecrypt(stored.clientSecretEnc);
        const platformAvailable = Boolean(platformCfg?.enabled && platformCfg.clientId.trim() && platformSecret);
        const manualAvailable = Boolean(stored.clientId.trim() && manualSecret);
        const requestedMode = req.body?.mode === "manual" && manualAvailable
            ? "manual"
            : platformAvailable
                ? "platform"
                : "manual";
        const fallbackOrigin = resolveDefaultFrontendOrigin(req);
        const rawOrigin = req.body?.returnOrigin || req.headers.origin || fallbackOrigin;
        const returnPath = oauth_factory_1.OAuthFactory.sanitizeReturnPath(req.body?.returnPath, "/calendar");
        const oauthFlow = req.body?.oauthFlow === "tab" ? "tab" : "redirect";
        let clientId = "";
        let redirectUri = "";
        let authorizeUrl = meta.authorizeUrl || "";
        let returnOrigin = fallbackOrigin;
        if (requestedMode === "platform" && platformCfg && platformAvailable) {
            clientId = platformCfg.clientId.trim();
            const canonicalBase = sanitizeBaseUrl(platformCfg.callbackBaseUrl) || resolveCanonicalPlatformOrigin(req);
            returnOrigin = oauth_factory_1.OAuthFactory.sanitizeReturnOrigin(rawOrigin, canonicalBase);
            redirectUri = `${canonicalBase}${meta.callbackPath}`;
            if (meta.vendor === "microsoft" && platformCfg.azureTenantId) {
                authorizeUrl = `https://login.microsoftonline.com/${encodeURIComponent(platformCfg.azureTenantId)}/oauth2/v2.0/authorize`;
            }
            else if (meta.vendor === "zoho") {
                const dc = ZOHO_REGIONS[platformCfg.zohoRegion || "com"] || ZOHO_REGIONS.com;
                authorizeUrl = `${dc.accountsBase}/oauth/v2/auth`;
            }
        }
        else if (manualAvailable) {
            clientId = stored.clientId.trim();
            returnOrigin = oauth_factory_1.OAuthFactory.sanitizeReturnOrigin(rawOrigin, fallbackOrigin);
            redirectUri = `${returnOrigin}${meta.callbackPath}`;
            if (meta.vendor === "microsoft" && stored.azureTenantId) {
                authorizeUrl = `https://login.microsoftonline.com/${encodeURIComponent(stored.azureTenantId)}/oauth2/v2.0/authorize`;
            }
            else if (meta.vendor === "zoho") {
                const dc = ZOHO_REGIONS[stored.zohoRegion || "com"] || ZOHO_REGIONS.com;
                authorizeUrl = `${dc.accountsBase}/oauth/v2/auth`;
            }
        }
        else {
            return res.status(400).json({
                error: `${meta.name} OAuth app is not configured yet. Ask your Super Admin to enable One-Click ${meta.name} Connect or configure credentials in Tenant Integrations.`,
                code: "CREDENTIALS_REQUIRED",
            });
        }
        const state = createProductivityOAuthState({
            tenantId,
            userId: req.user?.userId || "",
            provider: providerRaw,
            mode: requestedMode,
            redirectUri,
            returnOrigin,
            returnPath,
            oauthFlow,
        });
        const params = new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirectUri,
            response_type: "code",
            state,
        });
        if (meta.scopes)
            params.set("scope", meta.scopes);
        if (meta.vendor === "google") {
            params.set("access_type", "offline");
            params.set("prompt", "consent select_account");
        }
        else if (meta.vendor === "microsoft") {
            params.set("response_mode", "query");
        }
        else if (meta.vendor === "zoho") {
            params.set("access_type", "offline");
            params.set("prompt", "consent");
        }
        return res.json({
            success: true,
            provider: providerRaw,
            mode: requestedMode,
            authUrl: `${authorizeUrl}?${params.toString()}`,
            redirectUri,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to initiate meeting add-on login" });
    }
});
exports.tenantProductivityOAuthRouter.post("/meetings/provision", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const providerRaw = String(req.body?.providerId || "").trim();
        if (!(0, booking_conferencing_service_1.isValidVideoProviderId)(providerRaw)) {
            return res.status(400).json({ error: `Unsupported meeting add-on provider: ${providerRaw}` });
        }
        const entitled = await meeting_oauth_bridge_service_1.MeetingOAuthBridgeService.isMeetingAddonEntitled(tenantId, providerRaw);
        if (!entitled) {
            return res.status(403).json({
                error: "This Meeting Add-on is locked for your workspace. Purchase it in Tenant Add-ons or contact your Admin.",
                code: "ADDON_REQUIRED",
                providerId: providerRaw,
            });
        }
        const room = await booking_conferencing_service_1.BookingConferencingService.provisionMeetingRoom(tenantId, {
            ...(req.body || {}),
            requireLive: true,
        });
        return res.status(201).json({ success: true, data: room });
    }
    catch (err) {
        return res.status(err?.statusCode || 400).json({
            error: err?.message || "Failed to provision meeting room",
            code: err?.code,
        });
    }
});
// ─── TENANT ADMIN ROUTES ─────────────────────────────────────────────────────
exports.tenantProductivityOAuthRouter.get("/", auth_1.requireAuth, requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = req.resolvedAdminTenantId;
        const [rows, platformReadyMap] = await Promise.all([
            // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped setting set required for GET / integrity
            prisma.setting.findMany({
                where: { scope: "TENANT", scopeId: tenantId, group: TENANT_SETTING_GROUP },
            }),
            loadPlatformReadyMap(),
        ]);
        const byKey = new Map();
        for (const r of rows) {
            if (r.key && r.valueJson && typeof r.valueJson === "object") {
                byKey.set(r.key, r.valueJson);
            }
        }
        const integrations = {};
        for (const provider of exports.PRODUCTIVITY_PROVIDER_ORDER) {
            const stored = hydrateStoredConfig(byKey.get(provider) || {});
            integrations[provider] = serializeProviderConfig(provider, stored, platformReadyMap);
        }
        return res.json({
            success: true,
            platformReady: platformReadyMap,
            integrations,
            providers: exports.PRODUCTIVITY_PROVIDER_ORDER.map((id) => integrations[id]),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to fetch tenant integrations" });
    }
});
// PUT /api/integrations/productivity/:provider — Save Tenant integration configuration (AES-256 encrypted secrets)
exports.tenantProductivityOAuthRouter.put("/:provider", auth_1.requireAuth, requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = req.resolvedAdminTenantId;
        const providerRaw = String(req.params.provider || "").toLowerCase();
        if (!isValidProvider(providerRaw)) {
            return res.status(400).json({ error: `Unsupported integration provider: ${providerRaw}` });
        }
        const meta = exports.PRODUCTIVITY_OAUTH_PROVIDERS[providerRaw];
        const entitled = await isTenantAddonEntitledForProvider(tenantId, providerRaw);
        if (!entitled) {
            return res.status(403).json({
                error: `${meta.name} add-on is locked for this organization. Please purchase and activate it from Add-ons Marketplace first.`,
                code: "ADDON_REQUIRED",
                provider: providerRaw,
            });
        }
        const [existing, platformReadyMap] = await Promise.all([
            loadStoredConfig(tenantId, providerRaw),
            loadPlatformReadyMap(),
        ]);
        const body = req.body && typeof req.body === "object" ? req.body : {};
        const updated = { ...existing };
        let credentialsChanged = false;
        if (body.enabled !== undefined)
            updated.enabled = Boolean(body.enabled);
        // Standard OAuth Client ID & Client Secret (also Salesforce Consumer Key/Secret, Shopify Client ID/Secret)
        if (body.clientId !== undefined) {
            const nextCid = String(body.clientId).trim();
            if (nextCid !== existing.clientId)
                credentialsChanged = true;
            updated.clientId = nextCid;
        }
        if (body.clientSecret !== undefined) {
            const rawSec = String(body.clientSecret).trim();
            if (rawSec && !isMaskedSecretInput(rawSec)) {
                updated.clientSecretEnc = (0, settings_service_1.encryptSecret)(rawSec);
                credentialsChanged = true;
            }
        }
        // OneNote Email
        if (meta.hasEmailField && body.email !== undefined) {
            const nextEmail = String(body.email).trim();
            if (nextEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
                return res.status(400).json({ error: "Please enter a valid email address for OneNote." });
            }
            updated.email = nextEmail;
        }
        // Google Meet & Google Calendar ID
        if ((providerRaw === "google-meet" || providerRaw === "google-calendar") && body.calendarId !== undefined) {
            updated.calendarId = String(body.calendarId).trim();
        }
        // Google Calendar Service Account JSON key
        if (providerRaw === "google-calendar" && body.serviceAccountJson !== undefined) {
            const rawJson = String(body.serviceAccountJson).trim();
            if (rawJson && !isMaskedSecretInput(rawJson)) {
                let parsedSa;
                try {
                    parsedSa = JSON.parse(rawJson);
                }
                catch {
                    return res.status(400).json({ error: "Google Calendar JSON File must be valid JSON." });
                }
                if (!parsedSa.client_email || !parsedSa.private_key) {
                    return res.status(400).json({
                        error: "Invalid Google Service Account JSON: missing required 'client_email' or 'private_key' fields.",
                    });
                }
                if (parsedSa.token_uri) {
                    await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(String(parsedSa.token_uri), {
                        allowHttpInDev: false,
                        allowedHostnames: ["oauth2.googleapis.com", "accounts.google.com"],
                    });
                }
                updated.serviceAccountJsonEnc = (0, settings_service_1.encryptSecret)(rawJson);
                updated.serviceAccountEmail = String(parsedSa.client_email);
                updated.serviceAccountProjectId = parsedSa.project_id ? String(parsedSa.project_id) : null;
                credentialsChanged = true;
            }
        }
        // Microsoft Teams / Outlook Calendar Azure Tenant ID
        if ((providerRaw === "outlook-calendar" || providerRaw === "microsoft-teams") && body.azureTenantId !== undefined) {
            const nextTid = String(body.azureTenantId).trim() || "common";
            if (!/^[a-zA-Z0-9.-]{1,128}$/.test(nextTid)) {
                return res.status(400).json({ error: "Invalid Azure Tenant ID format." });
            }
            if (nextTid !== existing.azureTenantId)
                credentialsChanged = true;
            updated.azureTenantId = nextTid;
        }
        // Zoho Meeting Data Center Region
        if (providerRaw === "zoho-meeting" && body.zohoRegion !== undefined) {
            const reg = String(body.zohoRegion).trim().toLowerCase();
            if (!ZOHO_REGIONS[reg]) {
                return res.status(400).json({ error: `Unsupported Zoho region '${reg}'.` });
            }
            if (reg !== existing.zohoRegion)
                credentialsChanged = true;
            updated.zohoRegion = reg;
        }
        // Zoom Meeting Account ID
        if (providerRaw === "zoom-meeting" && body.accountId !== undefined) {
            const nextAid = String(body.accountId).trim();
            if (nextAid !== existing.accountId)
                credentialsChanged = true;
            updated.accountId = nextAid;
        }
        // Xero & QuickBooks Environment Mode + Xero Default Accounts
        if ((providerRaw === "xero" || providerRaw === "quickbooks") && body.environmentMode !== undefined) {
            const nextEnv = body.environmentMode === "live" ? "live" : "sandbox";
            if (nextEnv !== existing.environmentMode)
                credentialsChanged = true;
            updated.environmentMode = nextEnv;
        }
        if (providerRaw === "xero") {
            if (body.defaultSalesAccount !== undefined) {
                updated.defaultSalesAccount = String(body.defaultSalesAccount).trim();
            }
            if (body.defaultPurchaseAccount !== undefined) {
                updated.defaultPurchaseAccount = String(body.defaultPurchaseAccount).trim();
            }
        }
        // WooCommerce
        if (providerRaw === "woocommerce") {
            if (body.storeUrl !== undefined) {
                const rawUrl = String(body.storeUrl).trim();
                if (rawUrl) {
                    const cleanUrl = normalizeHttpUrl(rawUrl);
                    if (!cleanUrl)
                        return res.status(400).json({ error: "Please enter a valid WooCommerce Store URL." });
                    const safeWoo = await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(cleanUrl, { allowHttpInDev: false });
                    const validatedUrl = safeWoo.url.replace(/\/+$/, "");
                    if (validatedUrl !== existing.storeUrl)
                        credentialsChanged = true;
                    updated.storeUrl = validatedUrl;
                }
                else {
                    updated.storeUrl = "";
                }
            }
            if (body.consumerKey !== undefined) {
                const nextCk = String(body.consumerKey).trim();
                if (nextCk !== existing.consumerKey)
                    credentialsChanged = true;
                updated.consumerKey = nextCk;
            }
            if (body.consumerSecret !== undefined) {
                const rawCs = String(body.consumerSecret).trim();
                if (rawCs && !isMaskedSecretInput(rawCs)) {
                    updated.consumerSecretEnc = (0, settings_service_1.encryptSecret)(rawCs);
                    credentialsChanged = true;
                }
            }
        }
        // Shopify (Client Credentials 2026 OR Legacy Static Access Token)
        if (providerRaw === "shopify") {
            if (body.shopifyAuthMode !== undefined) {
                const nextAuth = body.shopifyAuthMode === "access_token" ? "access_token" : "client_credentials";
                if (nextAuth !== existing.shopifyAuthMode)
                    credentialsChanged = true;
                updated.shopifyAuthMode = nextAuth;
            }
            if (body.storeUrl !== undefined) {
                const rawShop = String(body.storeUrl).trim();
                if (rawShop) {
                    const cleanShop = normalizeShopifyDomain(rawShop);
                    if (!cleanShop) {
                        return res.status(400).json({ error: "Please enter a valid Shopify store domain (e.g. mystore.myshopify.com)." });
                    }
                    await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(`https://${cleanShop}`, { allowHttpInDev: false });
                    if (cleanShop !== existing.storeUrl)
                        credentialsChanged = true;
                    updated.storeUrl = cleanShop;
                }
                else {
                    updated.storeUrl = "";
                }
            }
            if (body.accessToken !== undefined) {
                const rawTok = String(body.accessToken).trim();
                if (rawTok && !isMaskedSecretInput(rawTok)) {
                    updated.accessTokenEnc = (0, settings_service_1.encryptSecret)(rawTok);
                    credentialsChanged = true;
                }
            }
        }
        // Jira
        if (providerRaw === "jira") {
            if (body.jiraUrl !== undefined) {
                const rawJira = String(body.jiraUrl).trim();
                if (rawJira) {
                    const cleanJira = normalizeHttpUrl(rawJira);
                    if (!cleanJira)
                        return res.status(400).json({ error: "Please enter a valid Jira URL (e.g. https://yourcompany.atlassian.net)." });
                    const safeJira = await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(cleanJira, { allowHttpInDev: false });
                    const validatedJira = safeJira.url.replace(/\/+$/, "");
                    if (validatedJira !== existing.jiraUrl)
                        credentialsChanged = true;
                    updated.jiraUrl = validatedJira;
                }
                else {
                    updated.jiraUrl = "";
                }
            }
            if (body.jiraEmail !== undefined) {
                const nextJe = String(body.jiraEmail).trim();
                if (nextJe && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextJe)) {
                    return res.status(400).json({ error: "Please enter a valid Jira email address." });
                }
                if (nextJe !== existing.jiraEmail)
                    credentialsChanged = true;
                updated.jiraEmail = nextJe;
            }
            if (body.apiToken !== undefined) {
                const rawTok = String(body.apiToken).trim();
                if (rawTok && !isMaskedSecretInput(rawTok)) {
                    updated.apiTokenEnc = (0, settings_service_1.encryptSecret)(rawTok);
                    credentialsChanged = true;
                }
            }
        }
        // Salesforce Login URL (supports My Domain / Sandbox / Production)
        if (providerRaw === "salesforce" && body.salesforceLoginUrl !== undefined) {
            const rawSf = String(body.salesforceLoginUrl).trim();
            const cleanSf = rawSf ? normalizeHttpUrl(rawSf) : "https://login.salesforce.com";
            if (!cleanSf) {
                return res.status(400).json({ error: "Please enter a valid Salesforce Login URL (e.g. https://login.salesforce.com)." });
            }
            const safeSf = await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(cleanSf, {
                allowHttpInDev: false,
                allowedHostnames: ["login.salesforce.com", "test.salesforce.com", ".salesforce.com", ".my.salesforce.com", ".force.com"],
            });
            const validatedSf = safeSf.url.replace(/\/+$/, "");
            if (validatedSf !== existing.salesforceLoginUrl)
                credentialsChanged = true;
            updated.salesforceLoginUrl = validatedSf;
        }
        // Reset auth session if manual credentials changed while in manual mode
        const shouldResetAuth = credentialsChanged && existing.connectionMode !== "platform";
        if (shouldResetAuth) {
            updated.authenticated = false;
            updated.connectedAccountEmail = null;
            updated.connectedAccountName = null;
            updated.authenticatedAt = null;
            updated.tokenExpiresAt = null;
            if (providerRaw !== "shopify" || updated.shopifyAuthMode !== "access_token") {
                updated.accessTokenEnc = null;
            }
            updated.refreshTokenEnc = null;
            updated.lastError = null;
        }
        await saveStoredConfig(tenantId, providerRaw, updated, req.user?.userId || null);
        return res.json({
            success: true,
            message: `${meta.name} settings saved securely.`,
            integration: serializeProviderConfig(providerRaw, updated, platformReadyMap),
        });
    }
    catch (err) {
        if (err instanceof ssrf_guard_service_1.SsrfGuardError) {
            return res.status(400).json({ error: err.message, code: err.code });
        }
        return res.status(err?.status || 500).json({
            error: err?.message || "Failed to save integration settings",
        });
    }
});
// POST /api/integrations/productivity/:provider/oauth/start — Supports BOTH mode="platform" & mode="manual" (+ PKCE for Salesforce!)
exports.tenantProductivityOAuthRouter.post("/:provider/oauth/start", auth_1.requireAuth, requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = req.resolvedAdminTenantId;
        const providerRaw = String(req.params.provider || "").toLowerCase();
        if (!isValidProvider(providerRaw)) {
            return res.status(400).json({ error: `Unsupported integration provider: ${providerRaw}` });
        }
        const meta = exports.PRODUCTIVITY_OAUTH_PROVIDERS[providerRaw];
        const entitled = await isTenantAddonEntitledForProvider(tenantId, providerRaw);
        if (!entitled) {
            return res.status(403).json({
                error: `${meta.name} add-on is locked for this organization. Please purchase and activate it from Add-ons Marketplace first.`,
                code: "ADDON_REQUIRED",
                provider: providerRaw,
            });
        }
        if (!meta.callbackPath || !meta.authorizeUrl) {
            return res.status(400).json({
                error: `${meta.name} uses direct credential verification instead of browser OAuth redirect. Use Verify Connection.`,
            });
        }
        const requestedMode = req.body?.mode === "platform" && meta.platformVendorKey ? "platform" : "manual";
        const stored = await loadStoredConfig(tenantId, providerRaw);
        let loginHintEmail = stored.email || "";
        if (meta.hasEmailField && typeof req.body?.email === "string" && req.body.email.trim()) {
            const cleanEmail = req.body.email.trim();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
                return res.status(400).json({ error: "Please enter a valid email address." });
            }
            loginHintEmail = cleanEmail;
            if (cleanEmail !== stored.email) {
                await saveStoredConfig(tenantId, providerRaw, { ...stored, email: cleanEmail }, req.user?.userId || null);
            }
        }
        const fallbackOrigin = resolveDefaultFrontendOrigin(req);
        const rawOrigin = req.body?.returnOrigin || req.headers.origin || fallbackOrigin;
        const returnPath = oauth_factory_1.OAuthFactory.sanitizeReturnPath(req.body?.returnPath, "/tenant/integrations");
        let clientId = "";
        let redirectUri = "";
        let authorizeUrl = meta.authorizeUrl;
        let returnOrigin = fallbackOrigin;
        if (requestedMode === "platform" && meta.platformVendorKey) {
            const platformCfg = await loadPlatformVendorConfig(meta.platformVendorKey);
            const platformSecret = safeDecrypt(platformCfg.clientSecretEnc);
            if (!platformCfg.enabled || !platformCfg.clientId.trim() || !platformSecret) {
                return res.status(400).json({
                    error: `One-Click ${meta.name} Connect is not configured by your Platform Super Admin yet. Ask Super Admin to enable it under Super Admin → Platform Integrations, or use the Manual Config tab.`,
                    code: "PLATFORM_OAUTH_NOT_CONFIGURED",
                });
            }
            clientId = platformCfg.clientId.trim();
            const canonicalBase = sanitizeBaseUrl(platformCfg.callbackBaseUrl) || resolveCanonicalPlatformOrigin(req);
            returnOrigin = oauth_factory_1.OAuthFactory.sanitizeReturnOrigin(rawOrigin, canonicalBase);
            redirectUri = `${canonicalBase}${meta.callbackPath}`;
            if (meta.vendor === "microsoft" && platformCfg.azureTenantId) {
                authorizeUrl = `https://login.microsoftonline.com/${encodeURIComponent(platformCfg.azureTenantId)}/oauth2/v2.0/authorize`;
            }
            else if (meta.vendor === "zoho") {
                const dc = ZOHO_REGIONS[platformCfg.zohoRegion || "com"] || ZOHO_REGIONS.com;
                authorizeUrl = `${dc.accountsBase}/oauth/v2/auth`;
            }
        }
        else {
            const decryptedSecret = safeDecrypt(stored.clientSecretEnc);
            if (!stored.clientId || !decryptedSecret) {
                return res.status(400).json({
                    error: "Save Client ID and Client Secret first before authenticating.",
                    code: "CREDENTIALS_REQUIRED",
                });
            }
            clientId = stored.clientId.trim();
            returnOrigin = oauth_factory_1.OAuthFactory.sanitizeReturnOrigin(rawOrigin, fallbackOrigin);
            redirectUri = `${returnOrigin}${meta.callbackPath}`;
            if (meta.vendor === "microsoft" && stored.azureTenantId) {
                authorizeUrl = `https://login.microsoftonline.com/${encodeURIComponent(stored.azureTenantId)}/oauth2/v2.0/authorize`;
            }
            else if (meta.vendor === "zoho") {
                const dc = ZOHO_REGIONS[stored.zohoRegion || "com"] || ZOHO_REGIONS.com;
                authorizeUrl = `${dc.accountsBase}/oauth/v2/auth`;
            }
            else if (meta.vendor === "salesforce") {
                const sfBase = normalizeHttpUrl(stored.salesforceLoginUrl) || "https://login.salesforce.com";
                authorizeUrl = `${sfBase}/services/oauth2/authorize`;
            }
        }
        // Generate PKCE S256 for Salesforce (required by modern Salesforce External Client Apps & Connected Apps)
        let codeVerifier;
        let codeChallenge;
        if (meta.authMechanism === "oauth_pkce") {
            const pkce = createPkcePair();
            codeVerifier = pkce.codeVerifier;
            codeChallenge = pkce.codeChallenge;
        }
        const state = createProductivityOAuthState({
            tenantId,
            userId: req.user?.userId || "",
            provider: providerRaw,
            mode: requestedMode,
            redirectUri,
            returnOrigin,
            returnPath,
            codeVerifier,
        });
        const params = new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirectUri,
            response_type: "code",
            state,
        });
        if (meta.scopes) {
            params.set("scope", meta.scopes);
        }
        if (meta.vendor === "google") {
            params.set("access_type", "offline");
            params.set("prompt", "consent select_account");
            params.set("include_granted_scopes", "true");
        }
        else if (meta.vendor === "microsoft") {
            params.set("response_mode", "query");
            if (loginHintEmail)
                params.set("login_hint", loginHintEmail);
        }
        else if (meta.vendor === "zoho") {
            params.set("access_type", "offline");
            params.set("prompt", "consent");
        }
        else if (meta.vendor === "sage") {
            params.set("filter", "apiv3.1");
        }
        else if (meta.vendor === "salesforce" && codeChallenge) {
            params.set("code_challenge", codeChallenge);
            params.set("code_challenge_method", "S256");
        }
        const authUrl = `${authorizeUrl}?${params.toString()}`;
        return res.json({
            success: true,
            provider: providerRaw,
            mode: requestedMode,
            authUrl,
            redirectUri,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to initiate OAuth authentication" });
    }
});
// POST /api/integrations/productivity/:provider/verify — Live Server-to-Server / API Credential Verification
exports.tenantProductivityOAuthRouter.post("/:provider/verify", auth_1.requireAuth, requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = req.resolvedAdminTenantId;
        const providerRaw = String(req.params.provider || "").toLowerCase();
        if (!isValidProvider(providerRaw)) {
            return res.status(400).json({ error: `Unsupported integration provider: ${providerRaw}` });
        }
        const meta = exports.PRODUCTIVITY_OAUTH_PROVIDERS[providerRaw];
        const entitled = await isTenantAddonEntitledForProvider(tenantId, providerRaw);
        if (!entitled) {
            return res.status(403).json({
                error: `${meta.name} add-on is locked for this organization. Please purchase and activate it from Add-ons Marketplace first.`,
                code: "ADDON_REQUIRED",
                provider: providerRaw,
            });
        }
        const [stored, platformReadyMap] = await Promise.all([
            loadStoredConfig(tenantId, providerRaw),
            loadPlatformReadyMap(),
        ]);
        const failVerify = async (msg) => {
            await saveStoredConfig(tenantId, providerRaw, { ...stored, lastError: msg }, req.user?.userId || null);
            return res.status(400).json({ error: msg });
        };
        // 1. ZOOM SERVER-TO-SERVER OAUTH
        if (providerRaw === "zoom-meeting") {
            const clientSecret = safeDecrypt(stored.clientSecretEnc);
            if (!stored.accountId || !stored.clientId || !clientSecret) {
                return failVerify("Save Account ID, Client ID, and Client Secret first.");
            }
            const basic = Buffer.from(`${stored.clientId}:${clientSecret}`).toString("base64");
            const tokenRes = await fetch(`https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(stored.accountId)}`, { method: "POST", headers: { Authorization: `Basic ${basic}` } });
            const tokenData = await tokenRes.json().catch(() => ({}));
            if (!tokenRes.ok || !tokenData.access_token) {
                return failVerify(tokenData.reason || tokenData.error || "Zoom Server-to-Server OAuth token exchange failed.");
            }
            let email = null;
            let name = `Zoom Account (${stored.accountId})`;
            try {
                const meRes = await fetch("https://api.zoom.us/v2/users/me", {
                    headers: { Authorization: `Bearer ${tokenData.access_token}` },
                });
                if (meRes.ok) {
                    const me = await meRes.json().catch(() => ({}));
                    email = me.email || null;
                    name = `${me.first_name || ""} ${me.last_name || ""}`.trim() || name;
                }
            }
            catch { }
            const updated = {
                ...stored,
                enabled: true,
                connectionMode: "manual",
                authenticated: true,
                connectedAccountEmail: email,
                connectedAccountName: name,
                authenticatedAt: new Date().toISOString(),
                tokenExpiresAt: new Date(Date.now() + (Number(tokenData.expires_in) || 3600) * 1000).toISOString(),
                accessTokenEnc: (0, settings_service_1.encryptSecret)(String(tokenData.access_token)),
                lastError: null,
            };
            await saveStoredConfig(tenantId, providerRaw, updated, req.user?.userId || null);
            return res.json({
                success: true,
                message: "Zoom Server-to-Server OAuth verified successfully.",
                integration: serializeProviderConfig(providerRaw, updated, platformReadyMap),
            });
        }
        // 2. GOOGLE CALENDAR SERVICE ACCOUNT JSON
        if (providerRaw === "google-calendar") {
            const rawJson = safeDecrypt(stored.serviceAccountJsonEnc);
            if (!stored.calendarId || !rawJson) {
                return failVerify("Save Google Calendar ID and Google Service Account JSON File first.");
            }
            let sa;
            try {
                sa = JSON.parse(rawJson);
            }
            catch {
                return failVerify("Stored Google Service Account JSON is malformed.");
            }
            if (!sa.client_email || !sa.private_key) {
                return failVerify("Service Account JSON is missing client_email or private_key.");
            }
            const now = Math.floor(Date.now() / 1000);
            let assertion;
            try {
                assertion = jsonwebtoken_1.default.sign({
                    iss: sa.client_email,
                    scope: "https://www.googleapis.com/auth/calendar",
                    aud: sa.token_uri || "https://oauth2.googleapis.com/token",
                    iat: now,
                    exp: now + 3600,
                }, String(sa.private_key).replace(/\\n/g, "\n"), { algorithm: "RS256" });
            }
            catch (signErr) {
                return failVerify(`Invalid Service Account private key: ${signErr?.message}`);
            }
            const safeTokenUri = await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(sa.token_uri || "https://oauth2.googleapis.com/token", { allowHttpInDev: false, allowedHostnames: ["oauth2.googleapis.com", "accounts.google.com"] });
            const tokenRes = await fetch(safeTokenUri.url, {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams({
                    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
                    assertion,
                }),
                redirect: "error",
            });
            const tokenData = await tokenRes.json().catch(() => ({}));
            if (!tokenRes.ok || !tokenData.access_token) {
                return failVerify(tokenData.error_description || tokenData.error || "Google Service Account token exchange failed.");
            }
            const updated = {
                ...stored,
                enabled: true,
                connectionMode: "manual",
                authenticated: true,
                connectedAccountEmail: String(sa.client_email),
                connectedAccountName: `Service Account (${sa.project_id || "GCP"})`,
                authenticatedAt: new Date().toISOString(),
                tokenExpiresAt: new Date(Date.now() + (Number(tokenData.expires_in) || 3600) * 1000).toISOString(),
                accessTokenEnc: (0, settings_service_1.encryptSecret)(String(tokenData.access_token)),
                lastError: null,
            };
            await saveStoredConfig(tenantId, providerRaw, updated, req.user?.userId || null);
            return res.json({
                success: true,
                message: `Google Calendar Service Account (${sa.client_email}) verified successfully.`,
                integration: serializeProviderConfig(providerRaw, updated, platformReadyMap),
            });
        }
        // 3. WOOCOMMERCE REST API v3
        if (providerRaw === "woocommerce") {
            const consumerSecret = safeDecrypt(stored.consumerSecretEnc);
            if (!stored.storeUrl || !stored.consumerKey || !consumerSecret) {
                return failVerify("Save Store URL, Consumer Key, and Consumer Secret first.");
            }
            const safeWc = await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(`${stored.storeUrl.replace(/\/+$/, "")}/wp-json/wc/v3/system_status`, { allowHttpInDev: false });
            const basic = Buffer.from(`${stored.consumerKey}:${consumerSecret}`).toString("base64");
            const wcRes = await fetch(safeWc.url, {
                headers: { Authorization: `Basic ${basic}`, Accept: "application/json" },
                redirect: "error",
            });
            if (!wcRes.ok) {
                return failVerify(`WooCommerce API returned HTTP ${wcRes.status}. Check Store URL and Consumer Key/Secret permissions.`);
            }
            const wcData = await wcRes.json().catch(() => ({}));
            const updated = {
                ...stored,
                enabled: true,
                connectionMode: "manual",
                authenticated: true,
                connectedAccountName: wcData?.environment?.site_url || stored.storeUrl,
                connectedAccountEmail: stored.storeUrl,
                authenticatedAt: new Date().toISOString(),
                lastError: null,
            };
            await saveStoredConfig(tenantId, providerRaw, updated, req.user?.userId || null);
            return res.json({
                success: true,
                message: "WooCommerce store connection verified successfully.",
                integration: serializeProviderConfig(providerRaw, updated, platformReadyMap),
            });
        }
        // 4. SHOPIFY (Dev Dashboard Client Credentials 2026 OR Legacy Access Token)
        if (providerRaw === "shopify") {
            if (!stored.storeUrl) {
                return failVerify("Save Shopify Store URL (*.myshopify.com) first.");
            }
            const shopHost = stored.storeUrl;
            let activeAccessToken = "";
            let expiresAt = null;
            if (stored.shopifyAuthMode === "access_token") {
                const savedTok = safeDecrypt(stored.accessTokenEnc);
                if (!savedTok)
                    return failVerify("Save Shopify Admin API Access Token first.");
                activeAccessToken = savedTok;
            }
            else {
                const clientSecret = safeDecrypt(stored.clientSecretEnc);
                if (!stored.clientId || !clientSecret) {
                    return failVerify("Save Shopify Client ID and Client Secret (Dev Dashboard App) first.");
                }
                const safeTokUrl = await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(`https://${shopHost}/admin/oauth/access_token`, {
                    allowHttpInDev: false,
                });
                const tokRes = await fetch(safeTokUrl.url, {
                    method: "POST",
                    headers: { "Content-Type": "application/json", Accept: "application/json" },
                    body: JSON.stringify({
                        client_id: stored.clientId,
                        client_secret: clientSecret,
                        grant_type: "client_credentials",
                    }),
                    redirect: "error",
                });
                const tokData = await tokRes.json().catch(() => ({}));
                if (!tokRes.ok || !tokData.access_token) {
                    return failVerify(tokData.error_description || tokData.error || `Shopify Client Credentials exchange failed (HTTP ${tokRes.status}).`);
                }
                activeAccessToken = String(tokData.access_token);
                expiresAt = new Date(Date.now() + (Number(tokData.expires_in) || 86400) * 1000).toISOString();
            }
            const safeShopApi = await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(`https://${shopHost}/admin/api/2025-01/shop.json`, {
                allowHttpInDev: false,
            });
            const shopRes = await fetch(safeShopApi.url, {
                headers: { "X-Shopify-Access-Token": activeAccessToken, Accept: "application/json" },
                redirect: "error",
            });
            if (!shopRes.ok) {
                return failVerify(`Shopify Admin API returned HTTP ${shopRes.status}. Verify app installation & API scopes.`);
            }
            const shopData = await shopRes.json().catch(() => ({}));
            const updated = {
                ...stored,
                enabled: true,
                connectionMode: "manual",
                authenticated: true,
                connectedAccountName: shopData?.shop?.name || shopHost,
                connectedAccountEmail: shopData?.shop?.email || shopHost,
                authenticatedAt: new Date().toISOString(),
                tokenExpiresAt: expiresAt,
                accessTokenEnc: (0, settings_service_1.encryptSecret)(activeAccessToken),
                lastError: null,
            };
            await saveStoredConfig(tenantId, providerRaw, updated, req.user?.userId || null);
            return res.json({
                success: true,
                message: `Shopify store (${updated.connectedAccountName}) verified successfully.`,
                integration: serializeProviderConfig(providerRaw, updated, platformReadyMap),
            });
        }
        // 5. JIRA CLOUD REST API v3
        if (providerRaw === "jira") {
            const apiToken = safeDecrypt(stored.apiTokenEnc);
            if (!stored.jiraUrl || !stored.jiraEmail || !apiToken) {
                return failVerify("Save Jira URL, Jira Email, and Jira API Token first.");
            }
            const safeJiraApi = await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(`${stored.jiraUrl.replace(/\/+$/, "")}/rest/api/3/myself`, { allowHttpInDev: false });
            const basic = Buffer.from(`${stored.jiraEmail}:${apiToken}`).toString("base64");
            const meRes = await fetch(safeJiraApi.url, {
                headers: { Authorization: `Basic ${basic}`, Accept: "application/json" },
                redirect: "error",
            });
            if (!meRes.ok) {
                return failVerify(`Jira API returned HTTP ${meRes.status}. Verify Jira URL, email, and API token.`);
            }
            const meData = await meRes.json().catch(() => ({}));
            const updated = {
                ...stored,
                enabled: true,
                connectionMode: "manual",
                authenticated: true,
                connectedAccountEmail: meData?.emailAddress || stored.jiraEmail,
                connectedAccountName: meData?.displayName || stored.jiraEmail,
                authenticatedAt: new Date().toISOString(),
                lastError: null,
            };
            await saveStoredConfig(tenantId, providerRaw, updated, req.user?.userId || null);
            return res.json({
                success: true,
                message: `Jira connected as ${updated.connectedAccountName}.`,
                integration: serializeProviderConfig(providerRaw, updated, platformReadyMap),
            });
        }
        // 6. XERO REFRESH ACCOUNTS
        if (providerRaw === "xero") {
            const accessToken = safeDecrypt(stored.accessTokenEnc);
            if (!stored.authenticated || !accessToken) {
                return failVerify("Connect your Xero Account first to load chart of accounts.");
            }
            const xeroInfo = await fetchXeroConnectionsAndAccounts(accessToken);
            const updated = {
                ...stored,
                xeroTenantId: xeroInfo.tenantId || stored.xeroTenantId,
                xeroTenantName: xeroInfo.tenantName || stored.xeroTenantName,
                xeroAccounts: xeroInfo.accounts,
                lastError: null,
            };
            await saveStoredConfig(tenantId, providerRaw, updated, req.user?.userId || null);
            return res.json({
                success: true,
                message: `Synced ${xeroInfo.accounts.length} active Xero accounts.`,
                integration: serializeProviderConfig(providerRaw, updated, platformReadyMap),
            });
        }
        return res.status(400).json({ error: `${meta.name} uses OAuth browser authorization.` });
    }
    catch (err) {
        if (err instanceof ssrf_guard_service_1.SsrfGuardError) {
            return res.status(400).json({ error: err.message, code: err.code });
        }
        return res.status(500).json({ error: err?.message || "Verification failed" });
    }
});
// POST /api/integrations/productivity/:provider/disconnect — Revoke active auth state while preserving credentials
exports.tenantProductivityOAuthRouter.post("/:provider/disconnect", auth_1.requireAuth, requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = req.resolvedAdminTenantId;
        const providerRaw = String(req.params.provider || "").toLowerCase();
        if (!isValidProvider(providerRaw)) {
            return res.status(400).json({ error: `Unsupported integration provider: ${providerRaw}` });
        }
        const meta = exports.PRODUCTIVITY_OAUTH_PROVIDERS[providerRaw];
        const entitled = await isTenantAddonEntitledForProvider(tenantId, providerRaw);
        if (!entitled) {
            return res.status(403).json({
                error: `${meta.name} add-on is locked for this organization. Please purchase and activate it from Add-ons Marketplace first.`,
                code: "ADDON_REQUIRED",
                provider: providerRaw,
            });
        }
        const [existing, platformReadyMap] = await Promise.all([
            loadStoredConfig(tenantId, providerRaw),
            loadPlatformReadyMap(),
        ]);
        const updated = {
            ...existing,
            authenticated: false,
            connectedAccountEmail: null,
            connectedAccountName: null,
            authenticatedAt: null,
            tokenExpiresAt: null,
            accessTokenEnc: providerRaw === "shopify" && existing.shopifyAuthMode === "access_token"
                ? existing.accessTokenEnc
                : null,
            refreshTokenEnc: null,
            lastError: null,
        };
        await saveStoredConfig(tenantId, providerRaw, updated, req.user?.userId || null);
        return res.json({
            success: true,
            message: `${meta.name} disconnected.`,
            integration: serializeProviderConfig(providerRaw, updated, platformReadyMap),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to disconnect integration" });
    }
});
