"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MailOAuthService = exports.ZOHO_REGION_ENDPOINTS = exports.OAUTH_SECRET_PREFIX = void 0;
exports.encodeOAuthMailSecret = encodeOAuthMailSecret;
exports.parseOAuthMailSecret = parseOAuthMailSecret;
exports.getPlatformOAuthCredentials = getPlatformOAuthCredentials;
exports.resolveMailOAuthPayloadForAccount = resolveMailOAuthPayloadForAccount;
const net_1 = __importDefault(require("net"));
const tls_1 = __importDefault(require("tls"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const nodemailer_1 = __importDefault(require("nodemailer"));
const prisma_1 = require("../../prisma");
const tenant_context_1 = require("../../context/tenant-context");
const tenant_connection_manager_service_1 = require("../tenant-connection-manager.service");
const crypto_config_1 = require("../../lib/crypto-config");
const workspace_host_1 = require("../../lib/workspace-host");
const settings_service_1 = require("../settings/settings.service");
const user_email_crypto_service_1 = require("./user-email-crypto.service");
const microsoft_graph_mail_adapter_1 = require("./microsoft-graph-mail.adapter");
Object.defineProperty(exports, "OAUTH_SECRET_PREFIX", { enumerable: true, get: function () { return microsoft_graph_mail_adapter_1.OAUTH_SECRET_PREFIX; } });
const mail_status_types_1 = require("./mail-status.types");
exports.ZOHO_REGION_ENDPOINTS = {
    com: {
        accountsBase: "https://accounts.zoho.com",
        mailApiBase: "https://mail.zoho.com",
        imapHost: "imap.zoho.com",
        smtpHost: "smtp.zoho.com",
    },
    in: {
        accountsBase: "https://accounts.zoho.in",
        mailApiBase: "https://mail.zoho.in",
        imapHost: "imap.zoho.in",
        smtpHost: "smtp.zoho.in",
    },
    eu: {
        accountsBase: "https://accounts.zoho.eu",
        mailApiBase: "https://mail.zoho.eu",
        imapHost: "imap.zoho.eu",
        smtpHost: "smtp.zoho.eu",
    },
    "com.au": {
        accountsBase: "https://accounts.zoho.com.au",
        mailApiBase: "https://mail.zoho.com.au",
        imapHost: "imap.zoho.com.au",
        smtpHost: "smtp.zoho.com.au",
    },
    jp: {
        accountsBase: "https://accounts.zoho.jp",
        mailApiBase: "https://mail.zoho.jp",
        imapHost: "imap.zoho.jp",
        smtpHost: "smtp.zoho.jp",
    },
};
function encodeOAuthMailSecret(payload) {
    return (0, microsoft_graph_mail_adapter_1.encodeOAuthPayload)(payload);
}
function parseOAuthMailSecret(raw) {
    return (0, microsoft_graph_mail_adapter_1.parseOAuthPayload)(raw);
}
function getSafeCallbackOrigin(req) {
    const configured = process.env.MAIL_OAUTH_CALLBACK_ORIGIN ||
        process.env.OAUTH_PUBLIC_ORIGIN ||
        process.env.PUBLIC_APP_URL;
    if (configured && configured.trim()) {
        return configured.trim().replace(/\/+$/, "");
    }
    const rootUrl = (0, workspace_host_1.getRootUrl)().replace(/\/+$/, "");
    let rootHost = "localhost";
    try {
        rootHost = new URL(rootUrl).hostname.toLowerCase().replace(/^www\./, "");
    }
    catch { }
    if (req) {
        const xfProto = String(req.headers?.["x-forwarded-proto"] || "").split(",")[0].trim();
        const proto = xfProto || req.protocol || "https";
        const xfHost = String(req.headers?.["x-forwarded-host"] || "").split(",")[0].trim();
        const rawHost = xfHost || req.get?.("host") || "";
        const hostOnly = rawHost.split(":")[0].toLowerCase();
        if (hostOnly === "localhost" || hostOnly === "127.0.0.1" || hostOnly.endsWith(".localhost")) {
            const devPort = process.env.FRONTEND_PORT || "3000";
            return `http://localhost:${devPort}`;
        }
        if (rootHost !== "localhost" && (hostOnly === rootHost || hostOnly === `www.${rootHost}` || hostOnly.endsWith(`.${rootHost}`))) {
            return `https://${rootHost === "masterhrms.com" ? "www.masterhrms.com" : `www.${rootHost}`}`;
        }
        if (rawHost) {
            return `${proto}://${rawHost}`.replace(/\/+$/, "");
        }
    }
    if (rootHost === "masterhrms.com") {
        return "https://www.masterhrms.com";
    }
    return rootUrl;
}
function sanitizeReturnOrigin(origin) {
    const fallback = (0, workspace_host_1.getRootUrl)().replace(/\/+$/, "");
    if (!origin || typeof origin !== "string")
        return fallback;
    try {
        const url = new URL(origin);
        if (url.protocol !== "http:" && url.protocol !== "https:")
            return fallback;
        const host = url.hostname.toLowerCase();
        const rootHost = new URL(fallback).hostname.toLowerCase().replace(/^www\./, "");
        if (host === "localhost" ||
            host === "127.0.0.1" ||
            host.endsWith(".localhost") ||
            host === rootHost ||
            host.endsWith(`.${rootHost}`)) {
            return url.origin;
        }
    }
    catch { }
    return fallback;
}
async function getPlatformOAuthCredentials(provider) {
    const [grp, maskedGrp] = await Promise.all([
        settings_service_1.SettingsService.getGroup("PLATFORM", null, "oauth", { decryptSecrets: true }).catch(() => null),
        settings_service_1.SettingsService.getGroup("PLATFORM", null, "oauth", { decryptSecrets: false }).catch(() => null),
    ]);
    const v = grp?.values || {};
    const mv = maskedGrp?.values || {};
    const enabled = Boolean(v[`oauth.${provider}_enabled`]);
    const clientId = String(v[`oauth.${provider}_client_id`] || "").trim();
    const clientSecret = String(v[`oauth.${provider}_client_secret`] || "").trim();
    const secretMeta = mv[`oauth.${provider}_client_secret`];
    const secretUnreadable = Boolean(clientId &&
        !clientSecret &&
        secretMeta &&
        typeof secretMeta === "object" &&
        secretMeta.set &&
        secretMeta.decryptFailed);
    const microsoftTenantId = String(v["oauth.microsoft_tenant_id"] || "common").trim() || "common";
    // Mail OAuth MUST default to 'common' so Outlook.com consumer & multi-tenant M365 accounts
    // resolve their real home mailbox instead of becoming Entra B2B #EXT# shadow guests.
    const microsoftMailTenantId = String(v["oauth.microsoft_mail_tenant_id"] || "common").trim() || "common";
    const rawZohoRegion = String(v["oauth.zoho_region"] || "in").trim();
    const zohoRegion = exports.ZOHO_REGION_ENDPOINTS[rawZohoRegion] ? rawZohoRegion : "in";
    return {
        enabled,
        configured: Boolean(clientId && clientSecret),
        ready: Boolean(enabled && clientId && clientSecret),
        secretUnreadable,
        clientId,
        clientSecret,
        microsoftTenantId,
        microsoftMailTenantId,
        zohoRegion,
    };
}
function buildXOAuth2Token(email, accessToken) {
    return Buffer.from(`user=${email}\x01auth=Bearer ${accessToken}\x01\x01`, "utf8").toString("base64");
}
function resolveImapFolderForOAuthProvider(provider, requestedFolder) {
    const upper = String(requestedFolder || "INBOX").toUpperCase();
    if (upper === "INBOX")
        return "INBOX";
    if (provider === "google") {
        if (upper.includes("SENT"))
            return "[Gmail]/Sent Mail";
        if (upper.includes("DRAFT"))
            return "[Gmail]/Drafts";
        if (upper.includes("TRASH") || upper.includes("DELETED"))
            return "[Gmail]/Trash";
        if (upper.includes("SPAM") || upper.includes("JUNK"))
            return "[Gmail]/Spam";
        return requestedFolder;
    }
    if (provider === "yahoo") {
        if (upper.includes("SENT"))
            return "Sent";
        if (upper.includes("DRAFT"))
            return "Draft";
        if (upper.includes("TRASH") || upper.includes("DELETED"))
            return "Trash";
        if (upper.includes("SPAM") || upper.includes("JUNK"))
            return "Bulk Mail";
        return requestedFolder;
    }
    return requestedFolder;
}
function matchZohoFolderType(folderObj, requestedFolder) {
    const reqUp = String(requestedFolder || "INBOX").toUpperCase();
    const fName = String(folderObj?.folderName || "").toUpperCase();
    const fType = String(folderObj?.folderType || "").toUpperCase();
    if (reqUp === "INBOX")
        return fType === "INBOX" || fName === "INBOX";
    if (reqUp.includes("SENT"))
        return fType === "SENT" || fName.includes("SENT");
    if (reqUp.includes("DRAFT"))
        return fType === "DRAFTS" || fName.includes("DRAFT");
    if (reqUp.includes("TRASH"))
        return fType === "TRASH" || fName.includes("TRASH");
    if (reqUp.includes("SPAM") || reqUp.includes("JUNK"))
        return fType === "SPAM" || fName.includes("SPAM");
    return false;
}
function authModeForProvider(provider) {
    if (provider === "microsoft")
        return "MICROSOFT_GRAPH";
    if (provider === "google")
        return "GOOGLE_XOAUTH2";
    if (provider === "zoho")
        return "ZOHO_OAUTH";
    return "YAHOO_XOAUTH2";
}
function endpointMetadataForProvider(provider, zohoRegion) {
    if (provider === "microsoft") {
        // Dedicated Graph transport metadata — NEVER conflate Graph OAuth with outlook.office365.com:993 IMAP
        return {
            inProtocol: "GRAPH",
            inHost: "graph.microsoft.com",
            inPort: 443,
            inSec: "HTTPS",
            smtpHost: "graph.microsoft.com",
            smtpPort: 443,
            smtpSec: "HTTPS",
        };
    }
    if (provider === "google") {
        return {
            inProtocol: "IMAP",
            inHost: "imap.gmail.com",
            inPort: 993,
            inSec: "SSL/TLS",
            smtpHost: "smtp.gmail.com",
            smtpPort: 465,
            smtpSec: "SSL/TLS",
        };
    }
    if (provider === "zoho") {
        return {
            inProtocol: "ZOHO_API",
            inHost: new URL(exports.ZOHO_REGION_ENDPOINTS[zohoRegion].mailApiBase).hostname,
            inPort: 443,
            inSec: "HTTPS",
            smtpHost: new URL(exports.ZOHO_REGION_ENDPOINTS[zohoRegion].mailApiBase).hostname,
            smtpPort: 443,
            smtpSec: "HTTPS",
        };
    }
    return {
        inProtocol: "IMAP",
        inHost: "imap.mail.yahoo.com",
        inPort: 993,
        inSec: "SSL/TLS",
        smtpHost: "smtp.mail.yahoo.com",
        smtpPort: 465,
        smtpSec: "SSL/TLS",
    };
}
class MailOAuthService {
    /**
     * Public provider availability for the logged-in Mail UI (never exposes secrets)
     */
    static async getAvailableProviders() {
        const [google, zoho, microsoft, yahoo] = await Promise.all([
            getPlatformOAuthCredentials("google"),
            getPlatformOAuthCredentials("zoho"),
            getPlatformOAuthCredentials("microsoft"),
            getPlatformOAuthCredentials("yahoo"),
        ]);
        return {
            google: {
                enabled: google.enabled,
                configured: google.configured,
                ready: google.ready,
                secretUnreadable: google.secretUnreadable,
            },
            zoho: {
                enabled: zoho.enabled,
                configured: zoho.configured,
                ready: zoho.ready,
                secretUnreadable: zoho.secretUnreadable,
                region: zoho.zohoRegion,
            },
            microsoft: {
                enabled: microsoft.enabled,
                configured: microsoft.configured,
                ready: microsoft.ready,
                secretUnreadable: microsoft.secretUnreadable,
                authority: microsoft.microsoftMailTenantId,
            },
            yahoo: {
                enabled: yahoo.enabled,
                configured: yahoo.configured,
                ready: yahoo.ready,
                secretUnreadable: yahoo.secretUnreadable,
            },
        };
    }
    /**
     * Build Authorize URL for a given user + provider using Super Admin Platform OAuth credentials
     */
    static async createAuthorizeUrl(params) {
        const creds = await getPlatformOAuthCredentials(params.provider);
        if (creds.secretUnreadable) {
            throw new Error(`${params.provider.toUpperCase()} Mail OAuth Client Secret is stored in DB but cannot be decrypted by this server (SETTINGS_ENCRYPTION_KEY mismatch). Re-save the Client Secret in /super/integrations or set the matching SETTINGS_ENCRYPTION_KEY.`);
        }
        if (!creds.enabled || !creds.configured) {
            throw new Error(`${params.provider.toUpperCase()} Mail OAuth is not enabled or configured by the Platform Super Admin in /super/integrations.`);
        }
        const origin = getSafeCallbackOrigin(params.req);
        const callbackUrl = `${origin}/api/oauth/mail/${params.provider}/callback`;
        const region = params.zohoRegion && exports.ZOHO_REGION_ENDPOINTS[params.zohoRegion]
            ? params.zohoRegion
            : creds.zohoRegion;
        const requestedAuthority = String(params.authority || "").trim();
        const microsoftAuthority = params.provider === "microsoft"
            ? requestedAuthority || creds.microsoftMailTenantId || "common"
            : undefined;
        const state = jsonwebtoken_1.default.sign({
            kind: "mail_oauth",
            provider: params.provider,
            userId: params.userId,
            tenantId: params.tenantId,
            zohoRegion: region,
            authority: microsoftAuthority,
            reconnectAccountId: params.reconnectAccountId || undefined,
            returnOrigin: sanitizeReturnOrigin(params.returnOrigin),
            returnPath: params.returnPath && params.returnPath.startsWith("/") ? params.returnPath : "/email",
            oauthFlow: params.oauthFlow === "tab" ? "tab" : "redirect",
            redirectUri: callbackUrl,
        }, (0, crypto_config_1.getJwtSecret)(), { expiresIn: "10m" });
        if (params.provider === "google") {
            const qs = new URLSearchParams({
                client_id: creds.clientId,
                redirect_uri: callbackUrl,
                response_type: "code",
                access_type: "offline",
                prompt: "consent",
                scope: "https://mail.google.com/ openid email profile",
                state,
            });
            return { url: `https://accounts.google.com/o/oauth2/v2/auth?${qs.toString()}`, callbackUrl };
        }
        if (params.provider === "microsoft") {
            const qs = new URLSearchParams({
                client_id: creds.clientId,
                redirect_uri: callbackUrl,
                response_type: "code",
                response_mode: "query",
                prompt: "consent",
                scope: "offline_access User.Read Mail.Read Mail.ReadWrite Mail.Send openid email profile",
                state,
            });
            return {
                url: `https://login.microsoftonline.com/${encodeURIComponent(microsoftAuthority || "common")}/oauth2/v2.0/authorize?${qs.toString()}`,
                callbackUrl,
            };
        }
        if (params.provider === "zoho") {
            const reg = exports.ZOHO_REGION_ENDPOINTS[region];
            const qs = new URLSearchParams({
                client_id: creds.clientId,
                redirect_uri: callbackUrl,
                response_type: "code",
                access_type: "offline",
                prompt: "consent",
                scope: "ZohoMail.accounts.READ,ZohoMail.messages.ALL,ZohoMail.folders.ALL,AaaServer.profile.READ",
                state,
            });
            return { url: `${reg.accountsBase}/oauth/v2/auth?${qs.toString()}`, callbackUrl };
        }
        const qs = new URLSearchParams({
            client_id: creds.clientId,
            redirect_uri: callbackUrl,
            response_type: "code",
            scope: "openid email profile mail-w",
            state,
        });
        return { url: `https://api.login.yahoo.com/oauth2/request_auth?${qs.toString()}`, callbackUrl };
    }
    /**
     * Handle browser redirect callback from Google / Microsoft / Zoho / Yahoo.
     * NEVER marks Microsoft accounts CONNECTED unless both /v1.0/me AND /v1.0/me/mailFolders/inbox succeed.
     */
    static async handleOAuthCallback(providerParam, query) {
        const provider = String(providerParam || "").toLowerCase();
        const rawState = String(query?.state || "");
        const errorParam = String(query?.error_description || query?.error || "").trim();
        let returnOrigin = (0, workspace_host_1.getRootUrl)().replace(/\/+$/, "");
        let returnPath = "/email";
        let oauthFlow = "redirect";
        const buildReturnUrl = (qsParams) => {
            const qs = new URLSearchParams(qsParams);
            if (oauthFlow === "tab") {
                qs.set("mailOAuthFlow", "tab");
            }
            return `${returnOrigin}${returnPath}?${qs.toString()}`;
        };
        try {
            const decoded = jsonwebtoken_1.default.verify(rawState, (0, crypto_config_1.getJwtSecret)());
            if (!decoded || decoded.kind !== "mail_oauth" || decoded.provider !== provider) {
                throw new Error("Invalid OAuth state");
            }
            returnOrigin = sanitizeReturnOrigin(decoded.returnOrigin);
            returnPath = decoded.returnPath && String(decoded.returnPath).startsWith("/") ? String(decoded.returnPath) : "/email";
            oauthFlow = decoded.oauthFlow === "tab" ? "tab" : "redirect";
            if (errorParam) {
                return buildReturnUrl({ mailOAuthError: (0, mail_status_types_1.redactSensitiveText)(errorParam) });
            }
            const code = String(query?.code || "").trim();
            if (!code) {
                return buildReturnUrl({ mailOAuthError: "Missing authorization code" });
            }
            const creds = await getPlatformOAuthCredentials(provider);
            if (!creds.configured) {
                return buildReturnUrl({ mailOAuthError: "Platform OAuth app is not configured" });
            }
            const redirectUri = String(decoded.redirectUri || `${returnOrigin}/api/oauth/mail/${provider}/callback`);
            const zohoRegion = decoded.zohoRegion && exports.ZOHO_REGION_ENDPOINTS[decoded.zohoRegion]
                ? decoded.zohoRegion
                : creds.zohoRegion;
            const msAuthority = provider === "microsoft"
                ? String(decoded.authority || creds.microsoftMailTenantId || "common").trim() || "common"
                : undefined;
            // 1. Exchange authorization code for tokens
            let tokenJson = {};
            if (provider === "google") {
                const res = await fetch("https://oauth2.googleapis.com/token", {
                    method: "POST",
                    headers: { "Content-Type": "application/x-www-form-urlencoded" },
                    body: new URLSearchParams({
                        code,
                        client_id: creds.clientId,
                        client_secret: creds.clientSecret,
                        redirect_uri: redirectUri,
                        grant_type: "authorization_code",
                    }),
                });
                tokenJson = await res.json();
                if (!res.ok || !tokenJson.access_token) {
                    throw new Error(tokenJson.error_description || tokenJson.error || "Google token exchange failed");
                }
            }
            else if (provider === "microsoft") {
                const res = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(msAuthority)}/oauth2/v2.0/token`, {
                    method: "POST",
                    headers: { "Content-Type": "application/x-www-form-urlencoded" },
                    body: new URLSearchParams({
                        code,
                        client_id: creds.clientId,
                        client_secret: creds.clientSecret,
                        redirect_uri: redirectUri,
                        grant_type: "authorization_code",
                    }),
                });
                tokenJson = await res.json();
                if (!res.ok || !tokenJson.access_token) {
                    const errCode = Array.isArray(tokenJson?.error_codes) && tokenJson.error_codes[0] ? ` (AADSTS${tokenJson.error_codes[0]})` : "";
                    throw new Error((0, mail_status_types_1.redactSensitiveText)(tokenJson.error_description || tokenJson.error || "Microsoft token exchange failed") + errCode);
                }
            }
            else if (provider === "zoho") {
                const reg = exports.ZOHO_REGION_ENDPOINTS[zohoRegion];
                const res = await fetch(`${reg.accountsBase}/oauth/v2/token`, {
                    method: "POST",
                    headers: { "Content-Type": "application/x-www-form-urlencoded" },
                    body: new URLSearchParams({
                        code,
                        client_id: creds.clientId,
                        client_secret: creds.clientSecret,
                        redirect_uri: redirectUri,
                        grant_type: "authorization_code",
                    }),
                });
                tokenJson = await res.json();
                if (!res.ok || !tokenJson.access_token) {
                    throw new Error(tokenJson.error || "Zoho token exchange failed");
                }
            }
            else if (provider === "yahoo") {
                const basic = Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString("base64");
                const res = await fetch("https://api.login.yahoo.com/oauth2/get_token", {
                    method: "POST",
                    headers: {
                        Authorization: `Basic ${basic}`,
                        "Content-Type": "application/x-www-form-urlencoded",
                    },
                    body: new URLSearchParams({
                        code,
                        redirect_uri: redirectUri,
                        grant_type: "authorization_code",
                    }),
                });
                tokenJson = await res.json();
                if (!res.ok || !tokenJson.access_token) {
                    throw new Error(tokenJson.error_description || tokenJson.error || "Yahoo token exchange failed");
                }
            }
            const tenantRecord = await prisma_1.rawPrisma.tenant.findUnique({
                where: { id: decoded.tenantId },
                select: { id: true },
            });
            if (!tenantRecord) {
                throw new Error("Workspace tenant not found for OAuth mailbox linking.");
            }
            const expiresInSec = Number(tokenJson.expires_in || 3600);
            const expiresAt = Date.now() + expiresInSec * 1000;
            const grantedScope = tokenJson.scope ? String(tokenJson.scope) : undefined;
            let email = "";
            let displayName = "";
            let zohoAccountId;
            let subjectId;
            let verifiedMailboxEmail;
            let verifiedStatus = "CONNECTED";
            let verifiedStatusMessage = `Connected via ${provider.toUpperCase()} OAuth 2.0`;
            if (provider === "microsoft") {
                let secretPayload = {
                    v: 1,
                    provider: "microsoft",
                    authority: msAuthority,
                    scope: grantedScope,
                    accessToken: String(tokenJson.access_token),
                    refreshToken: tokenJson.refresh_token ? String(tokenJson.refresh_token) : undefined,
                    expiresAt,
                };
                const verification = await microsoft_graph_mail_adapter_1.MicrosoftGraphMailAdapter.verifyConnection({
                    payload: secretPayload,
                    getCredentials: () => getPlatformOAuthCredentials("microsoft"),
                    requireSendPermission: false,
                });
                secretPayload = verification.payload;
                if (!verification.success || !verification.identity) {
                    // NEVER mark an account CONNECTED if Graph mailbox connectivity fails (e.g. #EXT# shadow or missing permissions)
                    const errDetail = verification.error || verification.message;
                    const reconnectId = decoded.reconnectAccountId ? String(decoded.reconnectAccountId) : null;
                    if (reconnectId) {
                        await prisma_1.rawPrisma.userEmailAccount
                            ?.updateMany?.({
                            where: { id: reconnectId, userId: decoded.userId, tenantId: tenantRecord.id },
                            data: {
                                status: verification.status,
                                statusMessage: errDetail.slice(0, 1000),
                                lastErrorCode: verification.errorCode || "GRAPH_VERIFY_FAILED",
                                lastErrorDetail: errDetail,
                                lastErrorRequestId: verification.diagnostic?.requestId || verification.diagnostic?.clientRequestId || null,
                                lastErrorAt: new Date(),
                            },
                        })
                            .catch(() => { });
                    }
                    return buildReturnUrl({ mailOAuthError: errDetail });
                }
                email = verification.identity.email;
                displayName = verification.identity.displayName;
                subjectId = verification.identity.id || undefined;
                verifiedMailboxEmail = verification.identity.email;
                verifiedStatus = "CONNECTED";
                verifiedStatusMessage = verification.message;
                secretPayload.subjectId = subjectId;
                secretPayload.verifiedEmail = verifiedMailboxEmail;
                const encrypted = (0, user_email_crypto_service_1.encryptEmailSecret)(encodeOAuthMailSecret(secretPayload));
                const endpoints = endpointMetadataForProvider("microsoft", zohoRegion);
                const tenantConn = tenant_connection_manager_service_1.TenantConnectionManager.getInstance();
                const resolvedTenant = await tenantConn
                    .getClientForTenant(tenantRecord.id)
                    .catch(() => ({
                    client: prisma_1.rawPrisma,
                    strategy: "SHARED_SCHEMA",
                    status: "ACTIVE",
                }));
                let savedAccount = null;
                await (0, tenant_context_1.runWithTenantContext)({
                    tenantId: tenantRecord.id,
                    userId: decoded.userId,
                    roles: [],
                    status: resolvedTenant.status,
                    tenancyStrategy: resolvedTenant.strategy,
                    db: resolvedTenant.client?.__isDynamicProxyFacade
                        ? prisma_1.rawPrisma
                        : resolvedTenant.client || prisma_1.rawPrisma,
                }, async () => {
                    let existing = null;
                    if (decoded.reconnectAccountId) {
                        existing = await prisma_1.prisma.userEmailAccount.findFirst({
                            where: { id: String(decoded.reconnectAccountId), userId: decoded.userId, tenantId: decoded.tenantId },
                        });
                    }
                    if (!existing) {
                        existing = await prisma_1.prisma.userEmailAccount.findFirst({
                            where: { userId: decoded.userId, tenantId: decoded.tenantId, email },
                        });
                    }
                    const existingCount = await prisma_1.prisma.userEmailAccount.count({
                        where: { userId: decoded.userId, tenantId: decoded.tenantId },
                    });
                    const accountData = {
                        email,
                        displayName: displayName || email,
                        fromName: displayName || email,
                        username: email,
                        authMode: authModeForProvider("microsoft"),
                        provider: "microsoft",
                        authority: msAuthority,
                        grantedScopes: secretPayload.scope || grantedScope || null,
                        externalSubjectId: subjectId || null,
                        verifiedMailboxEmail,
                        tokenExpiresAt: new Date(secretPayload.expiresAt),
                        incomingProtocol: endpoints.inProtocol,
                        incomingHost: endpoints.inHost,
                        incomingPort: endpoints.inPort,
                        incomingSecurity: endpoints.inSec,
                        incomingPassCipher: encrypted.ciphertext,
                        incomingPassIv: encrypted.iv,
                        incomingPassAuthTag: encrypted.authTag,
                        smtpHost: endpoints.smtpHost,
                        smtpPort: endpoints.smtpPort,
                        smtpSecurity: endpoints.smtpSec,
                        smtpUser: email,
                        smtpPassCipher: encrypted.ciphertext,
                        smtpPassIv: encrypted.iv,
                        smtpPassAuthTag: encrypted.authTag,
                        status: verifiedStatus,
                        statusMessage: verifiedStatusMessage,
                        lastTestedAt: new Date(),
                        lastErrorCode: null,
                        lastErrorDetail: null,
                        lastErrorRequestId: null,
                        lastErrorAt: null,
                    };
                    if (existing) {
                        savedAccount = await prisma_1.prisma.userEmailAccount.update({
                            where: { id: existing.id },
                            data: accountData,
                        });
                        // Clear old folder delta links if the identity switched (e.g. from legacy #EXT# to real Outlook)
                        if (existing.email !== email) {
                            await prisma_1.rawPrisma?.userEmailFolder
                                ?.deleteMany?.({ where: { accountId: existing.id } })
                                .catch(() => { });
                            await prisma_1.rawPrisma?.userEmailMessage
                                ?.deleteMany?.({ where: { accountId: existing.id } })
                                .catch(() => { });
                        }
                    }
                    else {
                        savedAccount = await prisma_1.prisma.userEmailAccount.create({
                            data: {
                                userId: decoded.userId,
                                tenantId: decoded.tenantId,
                                ...accountData,
                                isDefault: existingCount === 0,
                            },
                        });
                    }
                });
                // Kick off initial bounded INBOX sync so the user immediately lands on populated folders/messages
                if (savedAccount?.id) {
                    await microsoft_graph_mail_adapter_1.MicrosoftGraphMailAdapter.syncAndListMessages({
                        acc: savedAccount,
                        payload: secretPayload,
                        getCredentials: () => getPlatformOAuthCredentials("microsoft"),
                        folder: "INBOX",
                        limit: 20,
                        maxSyncPages: 1,
                    }).catch(() => { });
                }
                return buildReturnUrl({ mailConnected: provider, email });
            }
            // Google / Zoho / Yahoo profile resolution
            if (provider === "google") {
                const infoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
                    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
                });
                const info = await infoRes.json();
                email = String(info.email || "").trim().toLowerCase();
                displayName = String(info.name || email).trim();
                subjectId = info.id ? String(info.id) : undefined;
            }
            else if (provider === "zoho") {
                const reg = exports.ZOHO_REGION_ENDPOINTS[zohoRegion];
                const accRes = await fetch(`${reg.mailApiBase}/api/accounts`, {
                    headers: { Authorization: `Zoho-oauthtoken ${tokenJson.access_token}` },
                });
                const accJson = await accRes.json();
                const firstAcc = Array.isArray(accJson?.data) ? accJson.data[0] : null;
                if (firstAcc) {
                    zohoAccountId = String(firstAcc.accountId || "");
                    email = String(firstAcc.primaryEmailAddress || firstAcc.incomingUserName || "").trim().toLowerCase();
                    displayName = String(firstAcc.displayName || firstAcc.accountName || email).trim();
                }
                if (!email) {
                    const userInfoRes = await fetch(`${reg.accountsBase}/oauth/user/info`, {
                        headers: { Authorization: `Zoho-oauthtoken ${tokenJson.access_token}` },
                    });
                    const uInfo = await userInfoRes.json().catch(() => ({}));
                    email = String(uInfo.Email || uInfo.email || "").trim().toLowerCase();
                    displayName = String(uInfo.Display_Name || uInfo.First_Name || email).trim();
                }
            }
            else if (provider === "yahoo") {
                const infoRes = await fetch("https://api.login.yahoo.com/openid/v1/userinfo", {
                    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
                });
                const info = await infoRes.json();
                email = String(info.email || "").trim().toLowerCase();
                displayName = String(info.name || email).trim();
                subjectId = info.sub ? String(info.sub) : undefined;
            }
            if (!email || !email.includes("@")) {
                throw new Error("Could not resolve mailbox email address from OAuth profile.");
            }
            const secretPayload = {
                v: 1,
                provider,
                zohoRegion: provider === "zoho" ? zohoRegion : undefined,
                zohoAccountId,
                scope: grantedScope,
                subjectId,
                verifiedEmail: email,
                accessToken: String(tokenJson.access_token),
                refreshToken: tokenJson.refresh_token ? String(tokenJson.refresh_token) : undefined,
                expiresAt,
            };
            const encrypted = (0, user_email_crypto_service_1.encryptEmailSecret)(encodeOAuthMailSecret(secretPayload));
            const endpoints = endpointMetadataForProvider(provider, zohoRegion);
            const tenantConn = tenant_connection_manager_service_1.TenantConnectionManager.getInstance();
            const resolvedTenant = await tenantConn
                .getClientForTenant(tenantRecord.id)
                .catch(() => ({
                client: prisma_1.rawPrisma,
                strategy: "SHARED_SCHEMA",
                status: "ACTIVE",
            }));
            await (0, tenant_context_1.runWithTenantContext)({
                tenantId: tenantRecord.id,
                userId: decoded.userId,
                roles: [],
                status: resolvedTenant.status,
                tenancyStrategy: resolvedTenant.strategy,
                db: resolvedTenant.client?.__isDynamicProxyFacade
                    ? prisma_1.rawPrisma
                    : resolvedTenant.client || prisma_1.rawPrisma,
            }, async () => {
                const existing = await prisma_1.prisma.userEmailAccount.findFirst({
                    where: { userId: decoded.userId, tenantId: decoded.tenantId, email },
                });
                const existingCount = await prisma_1.prisma.userEmailAccount.count({
                    where: { userId: decoded.userId, tenantId: decoded.tenantId },
                });
                const baseData = {
                    displayName: displayName || email,
                    fromName: displayName || email,
                    username: email,
                    authMode: authModeForProvider(provider),
                    provider,
                    grantedScopes: grantedScope || null,
                    externalSubjectId: subjectId || null,
                    verifiedMailboxEmail: email,
                    tokenExpiresAt: new Date(expiresAt),
                    incomingProtocol: endpoints.inProtocol,
                    incomingHost: endpoints.inHost,
                    incomingPort: endpoints.inPort,
                    incomingSecurity: endpoints.inSec,
                    incomingPassCipher: encrypted.ciphertext,
                    incomingPassIv: encrypted.iv,
                    incomingPassAuthTag: encrypted.authTag,
                    smtpHost: endpoints.smtpHost,
                    smtpPort: endpoints.smtpPort,
                    smtpSecurity: endpoints.smtpSec,
                    smtpUser: email,
                    smtpPassCipher: encrypted.ciphertext,
                    smtpPassIv: encrypted.iv,
                    smtpPassAuthTag: encrypted.authTag,
                    status: "CONNECTED",
                    statusMessage: `Connected via ${provider.toUpperCase()} OAuth 2.0`,
                    lastTestedAt: new Date(),
                    lastErrorCode: null,
                    lastErrorDetail: null,
                    lastErrorRequestId: null,
                    lastErrorAt: null,
                };
                if (existing) {
                    await prisma_1.prisma.userEmailAccount.update({
                        where: { id: existing.id },
                        data: baseData,
                    });
                }
                else {
                    await prisma_1.prisma.userEmailAccount.create({
                        data: {
                            userId: decoded.userId,
                            tenantId: decoded.tenantId,
                            email,
                            ...baseData,
                            isDefault: existingCount === 0,
                        },
                    });
                }
            });
            return buildReturnUrl({ mailConnected: provider, email });
        }
        catch (err) {
            console.error(`[MailOAuthService] handleOAuthCallback(${provider}) failed:`, (0, mail_status_types_1.redactSensitiveText)(err?.stack || err?.message || String(err)));
            return buildReturnUrl({ mailOAuthError: (0, mail_status_types_1.redactSensitiveText)(err?.message || "Mail OAuth connection failed") });
        }
    }
    /**
     * Best-effort upstream OAuth token revocation when disconnecting a mailbox.
     */
    static async revokeAccountToken(acc) {
        try {
            if (!acc?.incomingPassCipher || !acc?.incomingPassIv || !acc?.incomingPassAuthTag) {
                return { attempted: false, revoked: false };
            }
            const plain = (0, user_email_crypto_service_1.decryptEmailSecret)({
                ciphertext: acc.incomingPassCipher,
                iv: acc.incomingPassIv,
                authTag: acc.incomingPassAuthTag,
            });
            const oauth = parseOAuthMailSecret(plain);
            if (!oauth) {
                return { attempted: false, revoked: false };
            }
            const tokenToRevoke = oauth.refreshToken || oauth.accessToken;
            if (!tokenToRevoke) {
                return { attempted: false, revoked: false, provider: oauth.provider };
            }
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 5000);
            try {
                if (oauth.provider === "google") {
                    const res = await fetch("https://oauth2.googleapis.com/revoke", {
                        method: "POST",
                        headers: { "Content-Type": "application/x-www-form-urlencoded" },
                        body: new URLSearchParams({ token: tokenToRevoke }),
                        signal: controller.signal,
                    });
                    return { attempted: true, revoked: res.ok, provider: oauth.provider };
                }
                if (oauth.provider === "zoho") {
                    const reg = exports.ZOHO_REGION_ENDPOINTS[oauth.zohoRegion || "in"];
                    const res = await fetch(`${reg.accountsBase}/oauth/v2/token/revoke`, {
                        method: "POST",
                        headers: { "Content-Type": "application/x-www-form-urlencoded" },
                        body: new URLSearchParams({ token: tokenToRevoke }),
                        signal: controller.signal,
                    });
                    return { attempted: true, revoked: res.ok, provider: oauth.provider };
                }
            }
            finally {
                clearTimeout(timeout);
            }
            return { attempted: false, revoked: true, provider: oauth.provider };
        }
        catch {
            return { attempted: false, revoked: false };
        }
    }
    /**
     * Ensure stored OAuth accessToken is valid; delegates Microsoft to MicrosoftGraphMailAdapter
     * (with concurrency lock, rotation persistence, and failure detection).
     */
    static async resolveValidOAuthToken(accountOrId, rawSecret) {
        const parsed = parseOAuthMailSecret(rawSecret);
        if (!parsed)
            return null;
        const acc = typeof accountOrId === "string" ? { id: accountOrId } : accountOrId || { id: "" };
        const accountId = String(acc.id || "");
        if (parsed.provider === "microsoft") {
            const outcome = await microsoft_graph_mail_adapter_1.MicrosoftGraphMailAdapter.ensureValidToken(acc, parsed, () => getPlatformOAuthCredentials("microsoft"));
            if (outcome.ok && outcome.payload) {
                return outcome.payload;
            }
            // Throw structured auth failure instead of returning an expired accessToken!
            const err = new Error(outcome.message || "Microsoft OAuth authentication expired or revoked.");
            err.code = outcome.classification === "REAUTH_REQUIRED" ? "MAIL_REAUTH_REQUIRED" : "MAIL_AUTH_EXPIRED";
            err.accountStatus = outcome.classification || "REAUTH_REQUIRED";
            err.errorCode = outcome.errorCode;
            err.upstreamStatus = 401;
            err.requiresReauth = outcome.classification === "REAUTH_REQUIRED";
            err.authExpired = outcome.classification === "AUTH_EXPIRED";
            throw err;
        }
        if (parsed.expiresAt && parsed.expiresAt - 60_000 > Date.now()) {
            return parsed;
        }
        if (!parsed.refreshToken) {
            return parsed;
        }
        const creds = await getPlatformOAuthCredentials(parsed.provider);
        if (!creds.configured)
            return parsed;
        let tokenJson = null;
        if (parsed.provider === "google") {
            const res = await fetch("https://oauth2.googleapis.com/token", {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams({
                    refresh_token: parsed.refreshToken,
                    client_id: creds.clientId,
                    client_secret: creds.clientSecret,
                    grant_type: "refresh_token",
                }),
            });
            if (res.ok)
                tokenJson = await res.json();
        }
        else if (parsed.provider === "zoho") {
            const reg = exports.ZOHO_REGION_ENDPOINTS[parsed.zohoRegion || creds.zohoRegion];
            const res = await fetch(`${reg.accountsBase}/oauth/v2/token`, {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams({
                    refresh_token: parsed.refreshToken,
                    client_id: creds.clientId,
                    client_secret: creds.clientSecret,
                    grant_type: "refresh_token",
                }),
            });
            if (res.ok)
                tokenJson = await res.json();
        }
        else if (parsed.provider === "yahoo") {
            const basic = Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString("base64");
            const res = await fetch("https://api.login.yahoo.com/oauth2/get_token", {
                method: "POST",
                headers: {
                    Authorization: `Basic ${basic}`,
                    "Content-Type": "application/x-www-form-urlencoded",
                },
                body: new URLSearchParams({
                    refresh_token: parsed.refreshToken,
                    grant_type: "refresh_token",
                }),
            });
            if (res.ok)
                tokenJson = await res.json();
        }
        if (tokenJson?.access_token) {
            const expiresAt = Date.now() + Number(tokenJson.expires_in || 3600) * 1000;
            const updated = {
                ...parsed,
                accessToken: String(tokenJson.access_token),
                refreshToken: tokenJson.refresh_token ? String(tokenJson.refresh_token) : parsed.refreshToken,
                expiresAt,
            };
            const enc = (0, user_email_crypto_service_1.encryptEmailSecret)(encodeOAuthMailSecret(updated));
            if (accountId && typeof prisma_1.rawPrisma?.userEmailAccount?.update === "function") {
                await prisma_1.rawPrisma.userEmailAccount
                    .update({
                    where: { id: accountId },
                    data: {
                        incomingPassCipher: enc.ciphertext,
                        incomingPassIv: enc.iv,
                        incomingPassAuthTag: enc.authTag,
                        smtpPassCipher: enc.ciphertext,
                        smtpPassIv: enc.iv,
                        smtpPassAuthTag: enc.authTag,
                        tokenExpiresAt: new Date(expiresAt),
                    },
                })
                    .catch(() => { });
            }
            return updated;
        }
        const authErr = new Error(`${parsed.provider.toUpperCase()} OAuth token expired or revoked. Please reconnect.`);
        authErr.code = "MAIL_REAUTH_REQUIRED";
        authErr.accountStatus = "REAUTH_REQUIRED";
        authErr.upstreamStatus = 401;
        authErr.requiresReauth = true;
        throw authErr;
    }
    static async testIncomingOAuth(acc, oauth) {
        if (oauth.provider === "microsoft") {
            const res = await microsoft_graph_mail_adapter_1.MicrosoftGraphMailAdapter.verifyConnection({
                acc,
                payload: oauth,
                getCredentials: () => getPlatformOAuthCredentials("microsoft"),
                expectedSubjectId: acc.externalSubjectId,
                expectedEmail: acc.verifiedMailboxEmail || acc.email,
            });
            return {
                success: res.success,
                status: res.status,
                message: res.message,
                error: res.error,
                errorCode: res.errorCode,
                upstreamStatus: res.diagnostic?.status,
                diagnostic: res.diagnostic,
            };
        }
        if (oauth.provider === "zoho") {
            const reg = exports.ZOHO_REGION_ENDPOINTS[oauth.zohoRegion || "in"];
            const res = await fetch(`${reg.mailApiBase}/api/accounts`, {
                headers: { Authorization: `Zoho-oauthtoken ${oauth.accessToken}` },
            });
            if (!res.ok) {
                return {
                    success: false,
                    status: res.status === 401 ? "AUTH_EXPIRED" : "SYNC_FAILED",
                    message: "Zoho Mail API verification failed",
                    error: `HTTP ${res.status}`,
                    upstreamStatus: res.status,
                };
            }
            return { success: true, status: "CONNECTED", message: `Verified Zoho Mail inbox (${acc.email}) via Zoho OAuth.` };
        }
        // Google / Yahoo IMAP XOAUTH2
        return new Promise((resolve) => {
            const isTls = acc.incomingSecurity === "SSL/TLS" || Number(acc.incomingPort) === 993;
            let buffer = "";
            let resolved = false;
            const finish = (r) => {
                if (resolved)
                    return;
                resolved = true;
                try {
                    socket.destroy();
                }
                catch { }
                resolve(r);
            };
            const opts = { host: acc.incomingHost, port: Number(acc.incomingPort) || 993, timeout: 8000, rejectUnauthorized: true };
            const socket = isTls ? tls_1.default.connect(opts) : net_1.default.connect(opts);
            socket.on("timeout", () => finish({ success: false, status: "SYNC_FAILED", message: "IMAP XOAUTH2 timeout", error: "ETIMEDOUT" }));
            socket.on("error", (err) => finish({ success: false, status: "SYNC_FAILED", message: "IMAP XOAUTH2 error", error: err?.message }));
            socket.on("data", (chunk) => {
                buffer += chunk.toString("utf8");
                if (buffer.includes("* OK") && !buffer.includes("a001")) {
                    const xoauth2 = buildXOAuth2Token(acc.email, oauth.accessToken);
                    socket.write(`a001 AUTHENTICATE XOAUTH2 ${xoauth2}\r\n`);
                }
                else if (buffer.includes("a001 OK")) {
                    finish({ success: true, status: "CONNECTED", message: `Verified ${oauth.provider.toUpperCase()} IMAP XOAUTH2 (${acc.email}).` });
                }
                else if (buffer.includes("a001 NO") || buffer.includes("a001 BAD")) {
                    finish({ success: false, status: "REAUTH_REQUIRED", message: "IMAP XOAUTH2 authentication rejected", error: "OAuth token rejected" });
                }
            });
        });
    }
    static async testOutgoingOAuth(acc, oauth) {
        if (oauth.provider === "microsoft") {
            const res = await microsoft_graph_mail_adapter_1.MicrosoftGraphMailAdapter.verifyConnection({
                acc,
                payload: oauth,
                getCredentials: () => getPlatformOAuthCredentials("microsoft"),
                requireSendPermission: true,
                expectedSubjectId: acc.externalSubjectId,
                expectedEmail: acc.verifiedMailboxEmail || acc.email,
            });
            return {
                success: res.success,
                status: res.status,
                message: res.message,
                error: res.error,
                errorCode: res.errorCode,
                upstreamStatus: res.diagnostic?.status,
                diagnostic: res.diagnostic,
            };
        }
        if (oauth.provider === "zoho") {
            return this.testIncomingOAuth(acc, oauth);
        }
        try {
            const isSsl = acc.smtpSecurity === "SSL/TLS" || Number(acc.smtpPort) === 465;
            const transporter = nodemailer_1.default.createTransport({
                host: acc.smtpHost,
                port: Number(acc.smtpPort) || 465,
                secure: isSsl,
                auth: {
                    type: "OAuth2",
                    user: acc.email,
                    accessToken: oauth.accessToken,
                },
                tls: { rejectUnauthorized: true },
                connectionTimeout: 8000,
                greetingTimeout: 8000,
            });
            await transporter.verify();
            return { success: true, status: "CONNECTED", message: `Verified ${oauth.provider.toUpperCase()} SMTP OAuth2 (${acc.email}).` };
        }
        catch (err) {
            return { success: false, status: "SYNC_FAILED", message: "SMTP OAuth2 verification failed", error: err?.message || "SMTP error" };
        }
    }
    static async listFoldersOAuth(acc, oauth, options = {}) {
        if (oauth.provider === "microsoft") {
            if (!options.forceSync && typeof prisma_1.rawPrisma?.userEmailFolder?.findMany === "function" && acc?.id) {
                const cached = await prisma_1.rawPrisma.userEmailFolder.findMany({
                    where: { accountId: acc.id, tenantId: acc.tenantId, userId: acc.userId },
                    orderBy: [{ displayName: "asc" }],
                });
                if (cached.length > 0) {
                    return { success: true, folders: cached };
                }
            }
            const res = await microsoft_graph_mail_adapter_1.MicrosoftGraphMailAdapter.syncFolders({
                acc,
                payload: oauth,
                getCredentials: () => getPlatformOAuthCredentials("microsoft"),
            });
            return {
                success: res.ok,
                folders: res.folders,
                error: res.diagnostic?.message,
                upstreamStatus: res.diagnostic?.status,
                graphError: res.diagnostic,
                requiresReauth: res.diagnostic?.requiresReauth,
                authExpired: res.diagnostic?.authExpired,
            };
        }
        return {
            success: true,
            folders: [
                { id: "INBOX", remoteFolderId: "INBOX", wellKnownName: "inbox", folderKey: "INBOX", displayName: "Inbox", unreadCount: 0, totalCount: 0 },
                { id: "Sent", remoteFolderId: "Sent", wellKnownName: "sentitems", folderKey: "Sent", displayName: "Sent", unreadCount: 0, totalCount: 0 },
                { id: "Trash", remoteFolderId: "Trash", wellKnownName: "deleteditems", folderKey: "Trash", displayName: "Trash", unreadCount: 0, totalCount: 0 },
                { id: "Spam", remoteFolderId: "Spam", wellKnownName: "junkemail", folderKey: "Spam", displayName: "Spam / Junk", unreadCount: 0, totalCount: 0 },
            ],
        };
    }
    static async fetchMessagesOAuth(acc, oauth, options = {}) {
        const folder = options.folder || "INBOX";
        const limit = Math.min(50, Math.max(1, options.limit || 20));
        if (oauth.provider === "microsoft") {
            return microsoft_graph_mail_adapter_1.MicrosoftGraphMailAdapter.syncAndListMessages({
                acc,
                payload: oauth,
                getCredentials: () => getPlatformOAuthCredentials("microsoft"),
                folder,
                page: options.page,
                limit,
                fullResync: options.fullResync,
            });
        }
        if (oauth.provider === "zoho") {
            const reg = exports.ZOHO_REGION_ENDPOINTS[oauth.zohoRegion || "in"];
            let accountId = oauth.zohoAccountId;
            if (!accountId) {
                const accRes = await fetch(`${reg.mailApiBase}/api/accounts`, {
                    headers: { Authorization: `Zoho-oauthtoken ${oauth.accessToken}` },
                });
                const accJson = await accRes.json();
                accountId = accJson?.data?.[0]?.accountId;
            }
            if (!accountId) {
                return { success: false, accountStatus: "SYNC_FAILED", total: 0, messages: [], error: "Zoho Mail account ID not found" };
            }
            const foldersRes = await fetch(`${reg.mailApiBase}/api/accounts/${accountId}/folders`, {
                headers: { Authorization: `Zoho-oauthtoken ${oauth.accessToken}` },
            });
            const foldersJson = await foldersRes.json();
            const folderObj = (Array.isArray(foldersJson?.data) ? foldersJson.data : []).find((f) => matchZohoFolderType(f, folder));
            const folderParam = folderObj?.folderId ? `&folderId=${encodeURIComponent(folderObj.folderId)}` : "";
            const listRes = await fetch(`${reg.mailApiBase}/api/accounts/${accountId}/messages/view?limit=${limit}${folderParam}`, { headers: { Authorization: `Zoho-oauthtoken ${oauth.accessToken}` } });
            if (!listRes.ok) {
                return {
                    success: false,
                    accountStatus: listRes.status === 401 ? "AUTH_EXPIRED" : "SYNC_FAILED",
                    total: 0,
                    messages: [],
                    error: `Zoho Mail API error (${listRes.status})`,
                    upstreamStatus: listRes.status,
                    requiresReauth: listRes.status === 401,
                    authExpired: listRes.status === 401,
                };
            }
            const listJson = await listRes.json();
            const rows = Array.isArray(listJson?.data) ? listJson.data : [];
            const messages = rows.map((m) => ({
                uid: `${m.folderId || folderObj?.folderId || "0"}:${m.messageId}`,
                subject: m.subject || "(No Subject)",
                from: m.fromAddress || m.sender || "Unknown Sender",
                to: m.toAddress || acc.email,
                date: m.receivedTime ? new Date(Number(m.receivedTime)).toLocaleDateString() : "Today",
                unread: m.status === "0" || m.status === 0,
                snippet: m.summary || "",
            }));
            return { success: true, accountStatus: "CONNECTED", total: messages.length, messages };
        }
        // Google / Yahoo IMAP XOAUTH2
        const targetFolder = resolveImapFolderForOAuthProvider(oauth.provider, folder);
        return new Promise((resolve) => {
            const isTls = acc.incomingSecurity === "SSL/TLS" || Number(acc.incomingPort) === 993;
            let buffer = "";
            const messages = [];
            let total = 0;
            let resolved = false;
            const finish = (r) => {
                if (resolved)
                    return;
                resolved = true;
                try {
                    socket.destroy();
                }
                catch { }
                resolve(r);
            };
            const opts = { host: acc.incomingHost, port: Number(acc.incomingPort) || 993, timeout: 10000, rejectUnauthorized: true };
            const socket = isTls ? tls_1.default.connect(opts) : net_1.default.connect(opts);
            socket.on("timeout", () => finish({ success: false, accountStatus: "SYNC_FAILED", total: 0, messages: [], error: "IMAP timeout" }));
            socket.on("error", (err) => finish({ success: false, accountStatus: "SYNC_FAILED", total: 0, messages: [], error: err?.message }));
            let state = "GREETING";
            socket.on("data", (chunk) => {
                buffer += chunk.toString("utf8");
                if (state === "GREETING" && buffer.includes("* OK")) {
                    state = "LOGIN";
                    buffer = "";
                    const xoauth2 = buildXOAuth2Token(acc.email, oauth.accessToken);
                    socket.write(`a001 AUTHENTICATE XOAUTH2 ${xoauth2}\r\n`);
                }
                else if (state === "LOGIN" && buffer.includes("a001 OK")) {
                    state = "SELECT";
                    buffer = "";
                    socket.write(`a002 SELECT "${targetFolder}"\r\n`);
                }
                else if (state === "SELECT" && buffer.includes("a002 OK")) {
                    const matchExists = buffer.match(/\*\s+(\d+)\s+EXISTS/i);
                    total = matchExists ? parseInt(matchExists[1], 10) : 0;
                    if (total === 0)
                        return finish({ success: true, accountStatus: "CONNECTED", total: 0, messages: [] });
                    state = "FETCH";
                    buffer = "";
                    const fetchStart = Math.max(1, total - limit + 1);
                    socket.write(`a003 FETCH ${fetchStart}:${total} (UID FLAGS BODY.PEEK[HEADER.FIELDS (SUBJECT FROM TO DATE)])\r\n`);
                }
                else if (state === "FETCH" && buffer.includes("a003 OK")) {
                    const chunks = buffer.split(/\*\s+\d+\s+FETCH/gi).slice(1);
                    for (let i = 0; i < chunks.length; i++) {
                        const raw = chunks[i];
                        const uidMatch = raw.match(/UID\s+(\d+)/i);
                        const uid = uidMatch ? uidMatch[1] : String(i + 1);
                        const subjectMatch = raw.match(/Subject:\s*(.*?)(\r?\n[^\s]|$)/is);
                        const fromMatch = raw.match(/From:\s*(.*?)(\r?\n[^\s]|$)/is);
                        const toMatch = raw.match(/To:\s*(.*?)(\r?\n[^\s]|$)/is);
                        const dateMatch = raw.match(/Date:\s*(.*?)(\r?\n[^\s]|$)/is);
                        messages.unshift({
                            uid,
                            subject: subjectMatch ? subjectMatch[1].trim() : "(No Subject)",
                            from: fromMatch ? fromMatch[1].trim() : "Unknown Sender",
                            to: toMatch ? toMatch[1].trim() : acc.email,
                            date: dateMatch ? new Date(dateMatch[1].trim()).toLocaleDateString() : "Today",
                            unread: !raw.includes("\\Seen"),
                        });
                    }
                    finish({ success: true, accountStatus: "CONNECTED", total, messages });
                }
                else if (buffer.includes("a001 NO") || buffer.includes("a001 BAD")) {
                    finish({
                        success: false,
                        accountStatus: "REAUTH_REQUIRED",
                        total: 0,
                        messages: [],
                        error: "IMAP XOAUTH2 authentication failed",
                        requiresReauth: true,
                    });
                }
                else if (buffer.includes("a002 NO") || buffer.includes("a002 BAD")) {
                    finish({ success: false, accountStatus: "SYNC_FAILED", total: 0, messages: [], error: `Cannot select folder ${folder}` });
                }
            });
        });
    }
    static async fetchMessageDetailOAuth(acc, oauth, uid, folder = "INBOX") {
        if (oauth.provider === "microsoft") {
            return microsoft_graph_mail_adapter_1.MicrosoftGraphMailAdapter.fetchMessageDetail({
                acc,
                payload: oauth,
                uid,
                getCredentials: () => getPlatformOAuthCredentials("microsoft"),
            });
        }
        if (oauth.provider === "zoho") {
            const reg = exports.ZOHO_REGION_ENDPOINTS[oauth.zohoRegion || "in"];
            const accountId = oauth.zohoAccountId;
            const [folderId, messageId] = uid.includes(":") ? uid.split(":", 2) : ["0", uid];
            if (!accountId)
                return { success: false, error: "Missing Zoho account ID" };
            const res = await fetch(`${reg.mailApiBase}/api/accounts/${accountId}/folders/${encodeURIComponent(folderId)}/messages/${encodeURIComponent(messageId)}/content`, { headers: { Authorization: `Zoho-oauthtoken ${oauth.accessToken}` } });
            if (!res.ok)
                return { success: false, error: `Zoho Mail API error (${res.status})`, upstreamStatus: res.status };
            const json = await res.json();
            const content = json?.data?.content || "";
            return {
                success: true,
                message: {
                    uid,
                    subject: json?.data?.subject || "Zoho Message",
                    from: json?.data?.fromAddress || "",
                    to: json?.data?.toAddress || acc.email,
                    date: new Date().toISOString(),
                    unread: false,
                    text: content.replace(/<[^>]+>/g, " ").trim(),
                    html: content,
                },
            };
        }
        const targetFolder = resolveImapFolderForOAuthProvider(oauth.provider, folder);
        return new Promise((resolve) => {
            const isTls = acc.incomingSecurity === "SSL/TLS" || Number(acc.incomingPort) === 993;
            let buffer = "";
            let resolved = false;
            const finish = (r) => {
                if (resolved)
                    return;
                resolved = true;
                try {
                    socket.destroy();
                }
                catch { }
                resolve(r);
            };
            const opts = { host: acc.incomingHost, port: Number(acc.incomingPort) || 993, timeout: 10000, rejectUnauthorized: true };
            const socket = isTls ? tls_1.default.connect(opts) : net_1.default.connect(opts);
            socket.on("timeout", () => finish({ success: false, error: "Socket timeout" }));
            socket.on("error", (err) => finish({ success: false, error: err?.message }));
            let state = "GREETING";
            socket.on("data", (chunk) => {
                buffer += chunk.toString("utf8");
                if (state === "GREETING" && buffer.includes("* OK")) {
                    state = "LOGIN";
                    buffer = "";
                    const xoauth2 = buildXOAuth2Token(acc.email, oauth.accessToken);
                    socket.write(`a001 AUTHENTICATE XOAUTH2 ${xoauth2}\r\n`);
                }
                else if (state === "LOGIN" && buffer.includes("a001 OK")) {
                    state = "SELECT";
                    buffer = "";
                    socket.write(`a002 SELECT "${targetFolder}"\r\n`);
                }
                else if (state === "SELECT" && buffer.includes("a002 OK")) {
                    state = "FETCH";
                    buffer = "";
                    socket.write(`a003 UID FETCH ${uid} (BODY.PEEK[])\r\n`);
                }
                else if (state === "FETCH" && buffer.includes("a003 OK")) {
                    const subjectMatch = buffer.match(/Subject:\s*(.*?)(\r?\n[^\s]|$)/is);
                    const fromMatch = buffer.match(/From:\s*(.*?)(\r?\n[^\s]|$)/is);
                    const toMatch = buffer.match(/To:\s*(.*?)(\r?\n[^\s]|$)/is);
                    const dateMatch = buffer.match(/Date:\s*(.*?)(\r?\n[^\s]|$)/is);
                    const bodySplit = buffer.split(/\r?\n\r?\n/);
                    const text = bodySplit.length > 1 ? bodySplit.slice(1).join("\n\n").replace(/\r?\na003 OK.*$/i, "").trim() : "No text content.";
                    finish({
                        success: true,
                        message: {
                            uid,
                            subject: subjectMatch ? subjectMatch[1].trim() : "(No Subject)",
                            from: fromMatch ? fromMatch[1].trim() : "Unknown",
                            to: toMatch ? toMatch[1].trim() : acc.email,
                            date: dateMatch ? dateMatch[1].trim() : new Date().toISOString(),
                            unread: false,
                            text,
                            html: `<div style="font-family: sans-serif; white-space: pre-wrap;">${text}</div>`,
                        },
                    });
                }
            });
        });
    }
    static async sendOAuthMail(acc, oauth, emailData) {
        const toList = Array.isArray(emailData.to) ? emailData.to : [emailData.to];
        if (oauth.provider === "microsoft") {
            return microsoft_graph_mail_adapter_1.MicrosoftGraphMailAdapter.sendMail({
                acc,
                payload: oauth,
                emailData,
                getCredentials: () => getPlatformOAuthCredentials("microsoft"),
            });
        }
        if (oauth.provider === "zoho") {
            const reg = exports.ZOHO_REGION_ENDPOINTS[oauth.zohoRegion || "in"];
            let accountId = oauth.zohoAccountId;
            if (!accountId) {
                const accRes = await fetch(`${reg.mailApiBase}/api/accounts`, {
                    headers: { Authorization: `Zoho-oauthtoken ${oauth.accessToken}` },
                });
                const accJson = await accRes.json();
                accountId = accJson?.data?.[0]?.accountId;
            }
            if (!accountId)
                return { success: false, error: "Zoho Mail account ID not found" };
            const res = await fetch(`${reg.mailApiBase}/api/accounts/${accountId}/messages`, {
                method: "POST",
                headers: {
                    Authorization: `Zoho-oauthtoken ${oauth.accessToken}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    fromAddress: acc.email,
                    toAddress: toList.join(", "),
                    subject: emailData.subject || "No Subject",
                    content: emailData.html || `<div style="font-family:sans-serif;line-height:1.5;">${(emailData.body || "").replace(/\n/g, "<br/>")}</div>`,
                    mailFormat: "html",
                }),
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok || json?.status?.code >= 400) {
                return { success: false, error: json?.data?.moreInfo || json?.status?.description || `Zoho Mail send error (${res.status})`, upstreamStatus: res.status };
            }
            return { success: true, messageId: String(json?.data?.messageId || `zoho-${Date.now()}`), accepted: toList };
        }
        // Google / Yahoo SMTP OAuth2
        try {
            const isSsl = acc.smtpSecurity === "SSL/TLS" || Number(acc.smtpPort) === 465;
            const transporter = nodemailer_1.default.createTransport({
                host: acc.smtpHost,
                port: Number(acc.smtpPort) || 465,
                secure: isSsl,
                auth: {
                    type: "OAuth2",
                    user: acc.email,
                    accessToken: oauth.accessToken,
                },
                tls: { rejectUnauthorized: true },
                connectionTimeout: 10000,
                greetingTimeout: 10000,
            });
            const senderHeader = `"${acc.fromName || acc.displayName || acc.email}" <${acc.email}>`;
            const info = await transporter.sendMail({
                from: senderHeader,
                to: toList.join(", "),
                subject: emailData.subject || "No Subject",
                text: emailData.body || "",
                html: emailData.html || `<div style="font-family: sans-serif; line-height: 1.5;">${(emailData.body || "").replace(/\n/g, "<br/>")}</div>`,
            });
            return { success: true, messageId: info.messageId, accepted: info.accepted };
        }
        catch (err) {
            return { success: false, error: err?.message || "SMTP OAuth2 dispatch failed" };
        }
    }
}
exports.MailOAuthService = MailOAuthService;
async function resolveMailOAuthPayloadForAccount(acc, cipher, iv, authTag) {
    const plain = (0, user_email_crypto_service_1.decryptEmailSecret)({ ciphertext: cipher, iv, authTag });
    const oauth = await MailOAuthService.resolveValidOAuthToken(acc, plain);
    return { plain, oauth };
}
