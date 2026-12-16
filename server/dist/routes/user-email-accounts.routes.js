"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.userEmailAccountsRouter = void 0;
exports.handleMailOAuthCallback = handleMailOAuthCallback;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const user_email_crypto_service_1 = require("../services/email/user-email-crypto.service");
const user_mail_client_service_1 = require("../services/email/user-mail-client.service");
const mail_oauth_service_1 = require("../services/email/mail-oauth.service");
exports.userEmailAccountsRouter = (0, express_1.Router)();
/**
 * Public-safe OAuth redirect handler (mounted before requireAuth in index.ts)
 */
async function handleMailOAuthCallback(req, res) {
    const provider = String(req.params?.provider || "").toLowerCase();
    const redirectUrl = await mail_oauth_service_1.MailOAuthService.handleOAuthCallback(provider, req.query);
    return res.redirect(redirectUrl);
}
// Require authentication and tenant context for user mailbox routes
exports.userEmailAccountsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
function resolvePaidMailAddonForOAuth(provider, viaAddon) {
    if (provider === "microsoft") {
        return viaAddon === "godaddy-mail" ? "godaddy-mail" : "outlook-mail";
    }
    if (provider === "zoho")
        return "zoho-mail";
    if (provider === "yahoo")
        return "yahoo-mail";
    return null; // google is Free
}
function detectListedMailProvider(params) {
    const hosts = `${String(params.incomingHost || "")} ${String(params.smtpHost || "")}`.toLowerCase();
    const emails = `${String(params.email || "")} ${String(params.username || "")}`.toLowerCase();
    const extractDomain = (val) => {
        const at = val.lastIndexOf("@");
        return at >= 0 ? val.slice(at + 1).trim() : "";
    };
    const emailDomain = extractDomain(String(params.email || ""));
    const userDomain = extractDomain(String(params.username || ""));
    const domainText = ` ${emailDomain} ${userDomain} `;
    if (hosts.includes("gmail.com") ||
        hosts.includes("googlemail.com") ||
        hosts.includes("smtp.google.com") ||
        emailDomain === "gmail.com" ||
        emailDomain === "googlemail.com" ||
        userDomain === "gmail.com" ||
        userDomain === "googlemail.com") {
        return { key: "gmail", orderNumber: 3, title: "Gmail", addonSlug: null };
    }
    if (hosts.includes("office365.com") ||
        hosts.includes("outlook.com") ||
        hosts.includes("hotmail.com") ||
        hosts.includes("live.com") ||
        /\s(outlook|hotmail|live|msn)\.[a-z.]+\s/.test(domainText)) {
        return { key: "outlook", orderNumber: 4, title: "Outlook", addonSlug: "outlook-mail" };
    }
    if (hosts.includes("zoho.") ||
        hosts.includes("zohomail.") ||
        /\s(zoho|zohomail)\.[a-z.]+\s/.test(domainText)) {
        return { key: "zoho", orderNumber: 5, title: "Zoho Mail", addonSlug: "zoho-mail" };
    }
    if (hosts.includes("secureserver.net") || hosts.includes("godaddy.")) {
        return { key: "godaddy", orderNumber: 6, title: "GoDaddy", addonSlug: "godaddy-mail" };
    }
    if (hosts.includes("hostinger.")) {
        return { key: "hostinger", orderNumber: 7, title: "Hostinger", addonSlug: "hostinger-mail" };
    }
    if (hosts.includes("titan.email")) {
        return { key: "titan", orderNumber: 8, title: "Titan", addonSlug: "titan-mail" };
    }
    if (hosts.includes("yahoo.") ||
        hosts.includes("ymail.") ||
        hosts.includes("rocketmail.") ||
        /\s(yahoo|ymail|rocketmail)\.[a-z.]+\s/.test(domainText)) {
        return { key: "yahoo", orderNumber: 9, title: "Yahoo", addonSlug: "yahoo-mail" };
    }
    if (hosts.includes("mail.me.com") ||
        hosts.includes("icloud.com") ||
        emailDomain === "icloud.com" ||
        emailDomain === "me.com" ||
        emailDomain === "mac.com" ||
        userDomain === "icloud.com" ||
        userDomain === "me.com" ||
        userDomain === "mac.com" ||
        emails.endsWith("@icloud.com")) {
        return { key: "icloud", orderNumber: 10, title: "iCloud", addonSlug: "icloud-mail" };
    }
    return null;
}
function resolvePaidMailAddonForHostConfig(params) {
    const key = String(params.providerKey || "").toLowerCase().trim();
    if (key === "outlook")
        return "outlook-mail";
    if (key === "zoho")
        return "zoho-mail";
    if (key === "godaddy")
        return "godaddy-mail";
    if (key === "hostinger")
        return "hostinger-mail";
    if (key === "titan")
        return "titan-mail";
    if (key === "yahoo")
        return "yahoo-mail";
    if (key === "icloud")
        return "icloud-mail";
    const detected = detectListedMailProvider(params);
    if (detected?.addonSlug)
        return detected.addonSlug;
    return null;
}
// Helper to sanitize account output (strip all cryptographic secrets)
function sanitizeAccount(acc) {
    const { incomingPassCipher, incomingPassIv, incomingPassAuthTag, smtpPassCipher, smtpPassIv, smtpPassAuthTag, ...safe } = acc;
    let isOAuth = false;
    let oauthProvider;
    try {
        if (incomingPassCipher && incomingPassIv && incomingPassAuthTag) {
            const plain = (0, user_email_crypto_service_1.decryptEmailSecret)({
                ciphertext: incomingPassCipher,
                iv: incomingPassIv,
                authTag: incomingPassAuthTag,
            });
            const parsed = (0, mail_oauth_service_1.parseOAuthMailSecret)(plain);
            if (parsed) {
                isOAuth = true;
                oauthProvider = parsed.provider;
            }
        }
    }
    catch {
        const msg = String(acc?.statusMessage || "").toLowerCase();
        if (acc?.authMode === "MICROSOFT_GRAPH" || msg.includes("microsoft")) {
            isOAuth = true;
            oauthProvider = "microsoft";
        }
        else if (msg.includes("oauth 2.0")) {
            isOAuth = true;
            if (msg.includes("google"))
                oauthProvider = "google";
            else if (msg.includes("zoho"))
                oauthProvider = "zoho";
            else if (msg.includes("yahoo"))
                oauthProvider = "yahoo";
        }
    }
    if (!oauthProvider && acc?.provider && ["microsoft", "google", "zoho", "yahoo"].includes(String(acc.provider))) {
        isOAuth = true;
        oauthProvider = acc.provider;
    }
    return {
        ...safe,
        authMode: safe.authMode ||
            (oauthProvider === "microsoft"
                ? "MICROSOFT_GRAPH"
                : oauthProvider
                    ? `${oauthProvider.toUpperCase()}_OAUTH`
                    : "PASSWORD"),
        provider: safe.provider || oauthProvider || String(safe.incomingProtocol || "imap").toLowerCase(),
        isOAuth,
        oauthProvider,
        hasIncomingPassword: Boolean(incomingPassCipher),
        hasSmtpPassword: Boolean(smtpPassCipher),
    };
}
function sendMailAdapterFailure(res, failure, fallbackMessage) {
    const upstreamStatus = Number(failure?.upstreamStatus || failure?.graphError?.status || 0) || undefined;
    const requiresReauth = Boolean(failure?.requiresReauth || failure?.graphError?.requiresReauth);
    const authExpired = Boolean(failure?.authExpired || failure?.graphError?.authExpired);
    const accountStatus = failure?.accountStatus ||
        failure?.status ||
        failure?.graphError?.classification ||
        (requiresReauth ? "REAUTH_REQUIRED" : authExpired ? "AUTH_EXPIRED" : "SYNC_FAILED");
    let code = String(failure?.code || "");
    if (!code) {
        if (accountStatus === "REAUTH_REQUIRED" || requiresReauth)
            code = "MAIL_REAUTH_REQUIRED";
        else if (accountStatus === "AUTH_EXPIRED" || authExpired)
            code = "MAIL_AUTH_EXPIRED";
        else if (upstreamStatus === 401)
            code = "MAIL_GRAPH_UNAUTHORIZED";
        else
            code = "MAIL_SYNC_FAILED";
    }
    const httpStatus = requiresReauth || authExpired || upstreamStatus === 401 || upstreamStatus === 403 ? 424 : 502;
    return res.status(httpStatus).json({
        success: false,
        code,
        accountStatus,
        upstreamStatus,
        requiresReauth,
        authExpired,
        error: failure?.error || failure?.message || fallbackMessage,
        errorCode: failure?.errorCode || failure?.graphError?.errorCode,
        graphError: failure?.graphError,
        protocolNote: failure?.protocolNote,
    });
}
async function assertAccountAddonEntitled(req, acc) {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
        return { entitled: false, reason: "Missing workspace tenant context", requiredAddon: "" };
    }
    const isSuperAdmin = Boolean(req.user?.roles?.includes("super_admin"));
    let oauthProvider;
    try {
        if (acc?.incomingPassCipher && acc?.incomingPassIv && acc?.incomingPassAuthTag) {
            const plain = (0, user_email_crypto_service_1.decryptEmailSecret)({
                ciphertext: acc.incomingPassCipher,
                iv: acc.incomingPassIv,
                authTag: acc.incomingPassAuthTag,
            });
            oauthProvider = (0, mail_oauth_service_1.parseOAuthMailSecret)(plain)?.provider;
        }
    }
    catch { }
    if (oauthProvider === "microsoft") {
        const [outlookEnt, godaddyEnt] = await Promise.all([
            (0, entitlements_1.checkTenantEntitlement)(tenantId, "outlook-mail", isSuperAdmin),
            (0, entitlements_1.checkTenantEntitlement)(tenantId, "godaddy-mail", isSuperAdmin),
        ]);
        if (outlookEnt.entitled || godaddyEnt.entitled)
            return { entitled: true };
        return {
            entitled: false,
            reason: outlookEnt.reason ||
                "Paid add-on 'outlook-mail' (or 'godaddy-mail') is required to use this Microsoft mailbox.",
            requiredAddon: "outlook-mail",
        };
    }
    if (oauthProvider === "zoho") {
        const zohoEnt = await (0, entitlements_1.checkTenantEntitlement)(tenantId, "zoho-mail", isSuperAdmin);
        if (zohoEnt.entitled)
            return { entitled: true };
        return {
            entitled: false,
            reason: zohoEnt.reason || "Paid add-on 'zoho-mail' is required to use Zoho Mail.",
            requiredAddon: "zoho-mail",
        };
    }
    if (oauthProvider === "yahoo") {
        const yahooEnt = await (0, entitlements_1.checkTenantEntitlement)(tenantId, "yahoo-mail", isSuperAdmin);
        if (yahooEnt.entitled)
            return { entitled: true };
        return {
            entitled: false,
            reason: yahooEnt.reason || "Paid add-on 'yahoo-mail' is required to use Yahoo Mail.",
            requiredAddon: "yahoo-mail",
        };
    }
    if (oauthProvider === "google") {
        return { entitled: true };
    }
    const hostAddon = resolvePaidMailAddonForHostConfig({
        email: acc.email,
        username: acc.username,
        incomingHost: acc.incomingHost,
        smtpHost: acc.smtpHost,
    });
    if (!hostAddon)
        return { entitled: true };
    const ent = await (0, entitlements_1.checkTenantEntitlement)(tenantId, hostAddon, isSuperAdmin);
    if (ent.entitled)
        return { entitled: true };
    return {
        entitled: false,
        reason: ent.reason || `Paid add-on '${hostAddon}' is required for this mailbox.`,
        requiredAddon: hostAddon,
    };
}
async function disconnectAndDeleteAccount(userId, tenantId, existing) {
    await prisma_1.prisma.userEmailAccount
        .update({
        where: { id: existing.id },
        data: { status: "DISCONNECTED", statusMessage: "Mailbox disconnected by user." },
    })
        .catch(() => { });
    const revokeResult = await mail_oauth_service_1.MailOAuthService.revokeAccountToken(existing);
    await prisma_1.prisma.userEmailAccount.delete({
        where: { id: existing.id },
    });
    let promotedAccountId = null;
    if (existing.isDefault) {
        const nextAcc = await prisma_1.prisma.userEmailAccount.findFirst({
            where: { userId, tenantId },
            orderBy: [{ createdAt: "desc" }],
        });
        if (nextAcc) {
            await prisma_1.prisma.userEmailAccount.update({
                where: { id: nextAcc.id },
                data: { isDefault: true },
            });
            promotedAccountId = nextAcc.id;
        }
    }
    return {
        success: true,
        revokedOAuth: revokeResult.revoked,
        oauthProvider: revokeResult.provider,
        promotedAccountId,
        message: revokeResult.provider
            ? `Email account ${existing.email} disconnected and OAuth session revoked.`
            : `Email account ${existing.email} disconnected and deleted.`,
    };
}
/**
 * GET /api/user/email-accounts
 * List all email accounts belonging to current authenticated user
 */
exports.userEmailAccountsRouter.get("/", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId) {
            return res.status(401).json({ error: "Unauthorized user or workspace context" });
        }
        const accounts = await prisma_1.prisma.userEmailAccount.findMany({
            where: { userId, tenantId },
            orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
        });
        return res.json(accounts.map(sanitizeAccount));
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to list email accounts" });
    }
});
/**
 * GET /api/user/email-accounts/oauth/providers
 * Lists which OAuth mail providers Super Admin has configured & enabled
 */
exports.userEmailAccountsRouter.get("/oauth/providers", async (_req, res) => {
    try {
        const providers = await mail_oauth_service_1.MailOAuthService.getAvailableProviders();
        return res.json({ success: true, providers });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load OAuth mail providers" });
    }
});
/**
 * POST /api/user/email-accounts/oauth/:provider/authorize
 * Generate OAuth authorization URL for direct user mailbox connect (Google / Zoho / Microsoft / Yahoo)
 */
exports.userEmailAccountsRouter.post("/oauth/:provider/authorize", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId) {
            return res.status(401).json({ error: "Unauthorized user or workspace context" });
        }
        const provider = String(req.params.provider || "").toLowerCase();
        if (!["google", "zoho", "microsoft", "yahoo"].includes(provider)) {
            return res.status(400).json({ error: `Unsupported OAuth mail provider: ${provider}` });
        }
        const viaAddon = String(req.body?.viaAddon || "").toLowerCase().trim() || undefined;
        const requiredAddon = resolvePaidMailAddonForOAuth(provider, viaAddon);
        if (requiredAddon) {
            const isSuperAdmin = Boolean(req.user?.roles?.includes("super_admin"));
            const entitlement = await (0, entitlements_1.checkTenantEntitlement)(tenantId, requiredAddon, isSuperAdmin);
            if (!entitlement.entitled) {
                return res.status(403).json({
                    error: entitlement.reason || `Paid add-on '${requiredAddon}' is required to connect this mail provider. Contact your Workspace Admin.`,
                    code: "ADDON_NOT_ENTITLED",
                    requiredAddon,
                });
            }
        }
        let reconnectAccountId;
        if (req.body?.reconnectAccountId) {
            const owned = await prisma_1.prisma.userEmailAccount.findFirst({
                where: { id: String(req.body.reconnectAccountId), userId, tenantId },
                select: { id: true },
            });
            if (owned)
                reconnectAccountId = owned.id;
        }
        const result = await mail_oauth_service_1.MailOAuthService.createAuthorizeUrl({
            provider,
            userId,
            tenantId,
            zohoRegion: req.body?.zohoRegion,
            authority: typeof req.body?.authority === "string" ? req.body.authority : undefined,
            reconnectAccountId,
            returnOrigin: req.body?.returnOrigin || req.headers?.origin,
            returnPath: req.body?.returnPath || "/email",
            oauthFlow: req.body?.oauthFlow === "tab" ? "tab" : "redirect",
            req,
        });
        return res.json({ success: true, ...result });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to initialize OAuth connection" });
    }
});
/**
 * GET /api/user/email-accounts/:id
 * Retrieve a single account details
 */
exports.userEmailAccountsRouter.get("/:id", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        const { id } = req.params;
        const account = await prisma_1.prisma.userEmailAccount.findFirst({
            where: { id, userId, tenantId },
        });
        if (!account) {
            return res.status(404).json({ error: "Email account not found" });
        }
        return res.json(sanitizeAccount(account));
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch email account" });
    }
});
/**
 * POST /api/user/email-accounts
 * Create a new personal email account
 */
exports.userEmailAccountsRouter.post("/", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId) {
            return res.status(401).json({ error: "Unauthorized user or workspace context" });
        }
        const { providerKey, email, displayName, fromName, username, incomingProtocol = "IMAP", incomingHost, incomingPort = 993, incomingSecurity = "SSL/TLS", incomingPassword, smtpHost, smtpPort = 465, smtpSecurity = "SSL/TLS", smtpUser, smtpPassword, isDefault = false, } = req.body;
        const normalizedKey = String(providerKey || "").toLowerCase().trim();
        const isManualSlot = !normalizedKey || normalizedKey === "manual_imap" || normalizedKey === "manual_pop";
        if (isManualSlot) {
            const listedMatch = detectListedMailProvider({
                email,
                username,
                incomingHost,
                smtpHost,
            });
            if (listedMatch) {
                return res.status(400).json({
                    error: `${listedMatch.title} cannot be added through generic IMAP/POP. Please select #${listedMatch.orderNumber} ${listedMatch.title} from the Mail Provider list${listedMatch.addonSlug ? ` (requires the '${listedMatch.addonSlug}' add-on)` : ""}.`,
                    code: "MANUAL_PROVIDER_NOT_ALLOWED",
                    suggestedProvider: listedMatch.key,
                    requiredAddon: listedMatch.addonSlug,
                });
            }
        }
        const requiredAddon = resolvePaidMailAddonForHostConfig({
            providerKey,
            email,
            username,
            incomingHost,
            smtpHost,
        });
        if (requiredAddon) {
            const isSuperAdmin = Boolean(req.user?.roles?.includes("super_admin"));
            const entitlement = await (0, entitlements_1.checkTenantEntitlement)(tenantId, requiredAddon, isSuperAdmin);
            if (!entitlement.entitled) {
                return res.status(403).json({
                    error: entitlement.reason || `Paid add-on '${requiredAddon}' is required to connect this provider. Contact your Workspace Admin.`,
                    code: "ADDON_NOT_ENTITLED",
                    requiredAddon,
                });
            }
        }
        if (!email || !email.includes("@")) {
            return res.status(400).json({ error: "Valid email address is required" });
        }
        if (!incomingHost || !smtpHost) {
            return res.status(400).json({ error: "Incoming and SMTP server hostnames are required" });
        }
        if (!incomingPassword || !smtpPassword) {
            return res.status(400).json({ error: "Incoming and SMTP passwords or app passwords are required" });
        }
        // SSRF checks
        const incomingSsrf = await (0, user_email_crypto_service_1.validateHostForSsrf)(incomingHost);
        if (!incomingSsrf.valid) {
            return res.status(400).json({ error: `Invalid incoming host: ${incomingSsrf.reason}` });
        }
        const smtpSsrf = await (0, user_email_crypto_service_1.validateHostForSsrf)(smtpHost);
        if (!smtpSsrf.valid) {
            return res.status(400).json({ error: `Invalid SMTP host: ${smtpSsrf.reason}` });
        }
        // Encrypt credentials
        const encIncoming = (0, user_email_crypto_service_1.encryptEmailSecret)(incomingPassword);
        const encSmtp = (0, user_email_crypto_service_1.encryptEmailSecret)(smtpPassword);
        // If marked default, unset other defaults for this user
        if (isDefault) {
            await prisma_1.prisma.userEmailAccount.updateMany({
                where: { userId, tenantId },
                data: { isDefault: false },
            });
        }
        // If first account for user, make it default automatically
        const existingCount = await prisma_1.prisma.userEmailAccount.count({
            where: { userId, tenantId },
        });
        const makeDefault = isDefault || existingCount === 0;
        const account = await prisma_1.prisma.userEmailAccount.create({
            data: {
                userId,
                tenantId,
                email: email.trim().toLowerCase(),
                displayName: displayName?.trim() || email.trim(),
                fromName: fromName?.trim() || displayName?.trim() || email.trim(),
                username: username?.trim() || email.trim(),
                incomingProtocol: incomingProtocol.toUpperCase() === "POP3" ? "POP3" : "IMAP",
                incomingHost: incomingHost.trim(),
                incomingPort: Number(incomingPort),
                incomingSecurity: incomingSecurity || "SSL/TLS",
                incomingPassCipher: encIncoming.ciphertext,
                incomingPassIv: encIncoming.iv,
                incomingPassAuthTag: encIncoming.authTag,
                smtpHost: smtpHost.trim(),
                smtpPort: Number(smtpPort),
                smtpSecurity: smtpSecurity || "SSL/TLS",
                smtpUser: smtpUser?.trim() || username?.trim() || email.trim(),
                smtpPassCipher: encSmtp.ciphertext,
                smtpPassIv: encSmtp.iv,
                smtpPassAuthTag: encSmtp.authTag,
                status: "NOT_CONFIGURED",
                isDefault: makeDefault,
            },
        });
        return res.status(201).json(sanitizeAccount(account));
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create email account" });
    }
});
/**
 * PUT /api/user/email-accounts/:id
 * Update an existing email account (preserves existing password if not re-submitted)
 */
exports.userEmailAccountsRouter.put("/:id", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        const { id } = req.params;
        const existing = await prisma_1.prisma.userEmailAccount.findFirst({
            where: { id, userId, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Email account not found" });
        }
        const { email, displayName, fromName, username, incomingProtocol, incomingHost, incomingPort, incomingSecurity, incomingPassword, smtpHost, smtpPort, smtpSecurity, smtpUser, smtpPassword, isDefault, } = req.body;
        const resultingEmail = email ? email.trim().toLowerCase() : existing.email;
        const resultingUsername = username !== undefined ? username?.trim() : existing.username;
        const resultingIncomingHost = incomingHost ? incomingHost.trim() : existing.incomingHost;
        const resultingSmtpHost = smtpHost ? smtpHost.trim() : existing.smtpHost;
        const requiredAddonOnUpdate = resolvePaidMailAddonForHostConfig({
            providerKey: req.body?.providerKey,
            email: resultingEmail,
            username: resultingUsername || undefined,
            incomingHost: resultingIncomingHost,
            smtpHost: resultingSmtpHost,
        });
        if (requiredAddonOnUpdate) {
            const isSuperAdmin = Boolean(req.user?.roles?.includes("super_admin"));
            const entitlement = await (0, entitlements_1.checkTenantEntitlement)(tenantId, requiredAddonOnUpdate, isSuperAdmin);
            if (!entitlement.entitled) {
                return res.status(403).json({
                    error: entitlement.reason ||
                        `Paid add-on '${requiredAddonOnUpdate}' is required for this mail provider host/domain.`,
                    code: "ADDON_NOT_ENTITLED",
                    requiredAddon: requiredAddonOnUpdate,
                });
            }
        }
        const isOAuthAccount = existing.authMode !== "PASSWORD" || sanitizeAccount(existing).isOAuth;
        const dataToUpdate = {};
        if (!isOAuthAccount) {
            if (email)
                dataToUpdate.email = email.trim().toLowerCase();
            if (username !== undefined)
                dataToUpdate.username = username?.trim();
            if (incomingProtocol)
                dataToUpdate.incomingProtocol = incomingProtocol.toUpperCase() === "POP3" ? "POP3" : "IMAP";
            if (incomingHost) {
                const ssrf = await (0, user_email_crypto_service_1.validateHostForSsrf)(incomingHost);
                if (!ssrf.valid)
                    return res.status(400).json({ error: ssrf.reason });
                dataToUpdate.incomingHost = incomingHost.trim();
            }
            if (incomingPort)
                dataToUpdate.incomingPort = Number(incomingPort);
            if (incomingSecurity)
                dataToUpdate.incomingSecurity = incomingSecurity;
            if (incomingPassword && incomingPassword.trim().length > 0) {
                const enc = (0, user_email_crypto_service_1.encryptEmailSecret)(incomingPassword);
                dataToUpdate.incomingPassCipher = enc.ciphertext;
                dataToUpdate.incomingPassIv = enc.iv;
                dataToUpdate.incomingPassAuthTag = enc.authTag;
            }
            if (smtpHost) {
                const ssrf = await (0, user_email_crypto_service_1.validateHostForSsrf)(smtpHost);
                if (!ssrf.valid)
                    return res.status(400).json({ error: ssrf.reason });
                dataToUpdate.smtpHost = smtpHost.trim();
            }
            if (smtpPort)
                dataToUpdate.smtpPort = Number(smtpPort);
            if (smtpSecurity)
                dataToUpdate.smtpSecurity = smtpSecurity;
            if (smtpUser !== undefined)
                dataToUpdate.smtpUser = smtpUser?.trim();
            if (smtpPassword && smtpPassword.trim().length > 0) {
                const enc = (0, user_email_crypto_service_1.encryptEmailSecret)(smtpPassword);
                dataToUpdate.smtpPassCipher = enc.ciphertext;
                dataToUpdate.smtpPassIv = enc.iv;
                dataToUpdate.smtpPassAuthTag = enc.authTag;
            }
        }
        if (displayName !== undefined)
            dataToUpdate.displayName = displayName?.trim();
        if (fromName !== undefined)
            dataToUpdate.fromName = fromName?.trim();
        if (isDefault !== undefined && isDefault) {
            await prisma_1.prisma.userEmailAccount.updateMany({
                where: { userId, tenantId },
                data: { isDefault: false },
            });
            dataToUpdate.isDefault = true;
        }
        const updated = await prisma_1.prisma.userEmailAccount.update({
            where: { id },
            data: dataToUpdate,
        });
        return res.json(sanitizeAccount(updated));
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update email account" });
    }
});
/**
 * POST /api/user/email-accounts/:id/set-default
 * Set account as user's primary/default mail account
 */
exports.userEmailAccountsRouter.post("/:id/set-default", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        const { id } = req.params;
        const acc = await prisma_1.prisma.userEmailAccount.findFirst({
            where: { id, userId, tenantId },
        });
        if (!acc) {
            return res.status(404).json({ error: "Email account not found" });
        }
        const entCheck = await assertAccountAddonEntitled(req, acc);
        if (!entCheck.entitled) {
            return res.status(403).json({
                error: entCheck.reason,
                code: "ADDON_NOT_ENTITLED",
                requiredAddon: entCheck.requiredAddon,
            });
        }
        // Unset other defaults for this user
        await prisma_1.prisma.userEmailAccount.updateMany({
            where: { userId, tenantId },
            data: { isDefault: false },
        });
        const updated = await prisma_1.prisma.userEmailAccount.update({
            where: { id },
            data: { isDefault: true },
        });
        return res.json(sanitizeAccount(updated));
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to set default account" });
    }
});
/**
 * POST /api/user/email-accounts/:id/disconnect
 * Revoke OAuth session (if applicable), disconnect mailbox, and promote next remaining account
 */
exports.userEmailAccountsRouter.post("/:id/disconnect", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        const { id } = req.params;
        const existing = await prisma_1.prisma.userEmailAccount.findFirst({
            where: { id, userId, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Email account not found" });
        }
        const result = await disconnectAndDeleteAccount(userId, tenantId, existing);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to disconnect email account" });
    }
});
/**
 * DELETE /api/user/email-accounts/:id
 * Disconnect, revoke OAuth session (if applicable), and remove saved configuration
 */
exports.userEmailAccountsRouter.delete("/:id", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        const { id } = req.params;
        const existing = await prisma_1.prisma.userEmailAccount.findFirst({
            where: { id, userId, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Email account not found" });
        }
        const result = await disconnectAndDeleteAccount(userId, tenantId, existing);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete email account" });
    }
});
/**
 * POST /api/user/email-accounts/:id/test-incoming
 * Test incoming Graph OAuth, Zoho OAuth, Google/Yahoo XOAUTH2, or manual IMAP/POP3 connectivity
 */
exports.userEmailAccountsRouter.post("/:id/test-incoming", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        const { id } = req.params;
        const acc = await prisma_1.prisma.userEmailAccount.findFirst({
            where: { id, userId, tenantId },
        });
        if (!acc) {
            return res.status(404).json({ error: "Email account not found" });
        }
        const entCheck = await assertAccountAddonEntitled(req, acc);
        if (!entCheck.entitled) {
            return res.status(403).json({
                error: entCheck.reason,
                code: "ADDON_NOT_ENTITLED",
                requiredAddon: entCheck.requiredAddon,
            });
        }
        const { plain: password, oauth } = await (0, mail_oauth_service_1.resolveMailOAuthPayloadForAccount)(acc, acc.incomingPassCipher, acc.incomingPassIv, acc.incomingPassAuthTag);
        const result = oauth
            ? await mail_oauth_service_1.MailOAuthService.testIncomingOAuth(acc, oauth)
            : await user_mail_client_service_1.UserMailClientService.testIncoming({
                protocol: acc.incomingProtocol,
                host: acc.incomingHost,
                port: acc.incomingPort,
                security: acc.incomingSecurity,
                user: acc.username || acc.email,
                pass: password,
            });
        const newStatus = result.success
            ? "CONNECTED"
            : result.status ||
                (/auth/i.test(`${result.message} ${result.error || ""}`) ? "REAUTH_REQUIRED" : "SYNC_FAILED");
        const detailText = result.message + (result.error ? `: ${result.error}` : "");
        await prisma_1.prisma.userEmailAccount.update({
            where: { id },
            data: {
                status: newStatus,
                statusMessage: detailText.slice(0, 1000),
                lastTestedAt: new Date(),
                ...(result.success
                    ? { lastErrorCode: null, lastErrorDetail: null, lastErrorRequestId: null, lastErrorAt: null }
                    : {
                        lastErrorCode: result.errorCode || result.diagnostic?.errorCode || "CONNECTION_TEST_FAILED",
                        lastErrorDetail: detailText,
                        lastErrorRequestId: result.diagnostic?.requestId || result.diagnostic?.clientRequestId || null,
                        lastErrorAt: new Date(),
                    }),
            },
        });
        return res.json({
            success: result.success,
            status: newStatus,
            message: result.message,
            error: result.error,
            errorCode: result.errorCode,
            upstreamStatus: result.upstreamStatus,
            graphError: result.diagnostic,
        });
    }
    catch (err) {
        if (err?.code?.startsWith("MAIL_")) {
            return sendMailAdapterFailure(res, err, "Failed to verify mailbox authentication");
        }
        return res.status(500).json({ error: err.message || "Failed to test incoming connection" });
    }
});
/**
 * POST /api/user/email-accounts/:id/test-outgoing
 * Test outgoing Graph OAuth send permission or SMTP connectivity
 */
exports.userEmailAccountsRouter.post("/:id/test-outgoing", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        const { id } = req.params;
        const acc = await prisma_1.prisma.userEmailAccount.findFirst({
            where: { id, userId, tenantId },
        });
        if (!acc) {
            return res.status(404).json({ error: "Email account not found" });
        }
        const entCheck = await assertAccountAddonEntitled(req, acc);
        if (!entCheck.entitled) {
            return res.status(403).json({
                error: entCheck.reason,
                code: "ADDON_NOT_ENTITLED",
                requiredAddon: entCheck.requiredAddon,
            });
        }
        const { plain: password, oauth } = await (0, mail_oauth_service_1.resolveMailOAuthPayloadForAccount)(acc, acc.smtpPassCipher, acc.smtpPassIv, acc.smtpPassAuthTag);
        const result = oauth
            ? await mail_oauth_service_1.MailOAuthService.testOutgoingOAuth(acc, oauth)
            : await user_mail_client_service_1.UserMailClientService.testSmtp({
                host: acc.smtpHost,
                port: acc.smtpPort,
                security: acc.smtpSecurity,
                user: acc.smtpUser || acc.username || acc.email,
                pass: password,
            });
        const newStatus = result.success
            ? "CONNECTED"
            : result.status ||
                (/auth/i.test(`${result.message} ${result.error || ""}`) ? "REAUTH_REQUIRED" : "SYNC_FAILED");
        const detailText = result.message + (result.error ? `: ${result.error}` : "");
        await prisma_1.prisma.userEmailAccount.update({
            where: { id },
            data: {
                status: newStatus,
                statusMessage: detailText.slice(0, 1000),
                lastTestedAt: new Date(),
                ...(result.success
                    ? { lastErrorCode: null, lastErrorDetail: null, lastErrorRequestId: null, lastErrorAt: null }
                    : {
                        lastErrorCode: result.errorCode || result.diagnostic?.errorCode || "OUTGOING_TEST_FAILED",
                        lastErrorDetail: detailText,
                        lastErrorRequestId: result.diagnostic?.requestId || result.diagnostic?.clientRequestId || null,
                        lastErrorAt: new Date(),
                    }),
            },
        });
        return res.json({
            success: result.success,
            status: newStatus,
            message: result.message,
            error: result.error,
            errorCode: result.errorCode,
            upstreamStatus: result.upstreamStatus,
            graphError: result.diagnostic,
        });
    }
    catch (err) {
        if (err?.code?.startsWith("MAIL_")) {
            return sendMailAdapterFailure(res, err, "Failed to verify outgoing mail permissions");
        }
        return res.status(500).json({ error: err.message || "Failed to test SMTP connection" });
    }
});
/**
 * GET /api/user/email-accounts/:id/folders
 * List mapped mailbox folders (synced via Graph API for Microsoft or standard protocol folders)
 */
exports.userEmailAccountsRouter.get("/:id/folders", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        const { id } = req.params;
        const forceSync = String(req.query.sync || "") === "1";
        const acc = await prisma_1.prisma.userEmailAccount.findFirst({
            where: { id, userId, tenantId },
        });
        if (!acc) {
            return res.status(404).json({ error: "Email account not found" });
        }
        const entCheck = await assertAccountAddonEntitled(req, acc);
        if (!entCheck.entitled) {
            return res.status(403).json({
                error: entCheck.reason,
                code: "ADDON_NOT_ENTITLED",
                requiredAddon: entCheck.requiredAddon,
            });
        }
        const { oauth } = await (0, mail_oauth_service_1.resolveMailOAuthPayloadForAccount)(acc, acc.incomingPassCipher, acc.incomingPassIv, acc.incomingPassAuthTag);
        if (!oauth) {
            return res.json({
                success: true,
                folders: [
                    { id: "INBOX", folderKey: "INBOX", displayName: "Inbox", unreadCount: 0, totalCount: 0 },
                    { id: "Sent", folderKey: "Sent", displayName: "Sent", unreadCount: 0, totalCount: 0 },
                    { id: "Drafts", folderKey: "Drafts", displayName: "Drafts", unreadCount: 0, totalCount: 0 },
                    { id: "Trash", folderKey: "Trash", displayName: "Trash", unreadCount: 0, totalCount: 0 },
                    { id: "Spam", folderKey: "Spam", displayName: "Spam / Junk", unreadCount: 0, totalCount: 0 },
                ],
            });
        }
        const result = await mail_oauth_service_1.MailOAuthService.listFoldersOAuth(acc, oauth, { forceSync });
        if (!result.success) {
            return sendMailAdapterFailure(res, result, "Failed to list mailbox folders");
        }
        return res.json(result);
    }
    catch (err) {
        if (err?.code?.startsWith("MAIL_")) {
            return sendMailAdapterFailure(res, err, "Mailbox authentication expired or requires reconnection");
        }
        return res.status(500).json({ error: err.message || "Failed to retrieve folders" });
    }
});
/**
 * POST /api/user/email-accounts/:id/sync
 * Trigger explicit incremental or full synchronization for a mailbox folder
 */
exports.userEmailAccountsRouter.post("/:id/sync", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        const { id } = req.params;
        const folder = String(req.body?.folder || req.query?.folder || "INBOX");
        const limit = Math.min(50, Math.max(1, parseInt(String(req.body?.limit || "20"), 10) || 20));
        const fullResync = Boolean(req.body?.fullResync);
        const acc = await prisma_1.prisma.userEmailAccount.findFirst({
            where: { id, userId, tenantId },
        });
        if (!acc) {
            return res.status(404).json({ error: "Email account not found" });
        }
        const entCheck = await assertAccountAddonEntitled(req, acc);
        if (!entCheck.entitled) {
            return res.status(403).json({
                error: entCheck.reason,
                code: "ADDON_NOT_ENTITLED",
                requiredAddon: entCheck.requiredAddon,
            });
        }
        const { plain: password, oauth } = await (0, mail_oauth_service_1.resolveMailOAuthPayloadForAccount)(acc, acc.incomingPassCipher, acc.incomingPassIv, acc.incomingPassAuthTag);
        const result = oauth
            ? await mail_oauth_service_1.MailOAuthService.fetchMessagesOAuth(acc, oauth, { folder, limit, fullResync })
            : await user_mail_client_service_1.UserMailClientService.fetchMessages({
                protocol: acc.incomingProtocol,
                host: acc.incomingHost,
                port: acc.incomingPort,
                security: acc.incomingSecurity,
                user: acc.username || acc.email,
                pass: password,
            }, { folder, page: 1, limit });
        if (!result.success) {
            return sendMailAdapterFailure(res, result, "Mailbox synchronization failed");
        }
        return res.json(result);
    }
    catch (err) {
        if (err?.code?.startsWith("MAIL_")) {
            return sendMailAdapterFailure(res, err, "Mailbox authentication expired or requires reconnection");
        }
        return res.status(500).json({ error: err.message || "Failed to synchronize mailbox" });
    }
});
/**
 * POST /api/user/email-accounts/:id/send-test
 * Send a single controlled test email from user's account
 */
exports.userEmailAccountsRouter.post("/:id/send-test", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        const { id } = req.params;
        const { testRecipient } = req.body;
        const targetRecipient = testRecipient || req.user?.email;
        if (!targetRecipient || !targetRecipient.includes("@")) {
            return res.status(400).json({ error: "A valid recipient email address is required for test email." });
        }
        const acc = await prisma_1.prisma.userEmailAccount.findFirst({
            where: { id, userId, tenantId },
        });
        if (!acc) {
            return res.status(404).json({ error: "Email account not found" });
        }
        const entCheck = await assertAccountAddonEntitled(req, acc);
        if (!entCheck.entitled) {
            return res.status(403).json({
                error: entCheck.reason,
                code: "ADDON_NOT_ENTITLED",
                requiredAddon: entCheck.requiredAddon,
            });
        }
        const { plain: password, oauth } = await (0, mail_oauth_service_1.resolveMailOAuthPayloadForAccount)(acc, acc.smtpPassCipher, acc.smtpPassIv, acc.smtpPassAuthTag);
        const testMailBody = {
            to: targetRecipient,
            subject: `[MASTERHRMS Test] Email Account Verification for ${acc.email}`,
            body: `Hello,\n\nThis is a verified test email sent from your configured email account (${acc.email}) on MASTERHRMS.\nTimestamp: ${new Date().toISOString()}`,
        };
        const result = oauth
            ? await mail_oauth_service_1.MailOAuthService.sendOAuthMail(acc, oauth, testMailBody)
            : await user_mail_client_service_1.UserMailClientService.sendSmtp({
                host: acc.smtpHost,
                port: acc.smtpPort,
                security: acc.smtpSecurity,
                user: acc.smtpUser || acc.username || acc.email,
                pass: password,
                fromName: acc.fromName || acc.displayName || acc.email,
                fromEmail: acc.email,
            }, testMailBody);
        if (!result.success) {
            if (oauth) {
                return sendMailAdapterFailure(res, result, "Failed to dispatch test email");
            }
            return res.status(500).json({
                success: false,
                error: result.error || "Failed to dispatch test email",
                code: "TEST_EMAIL_FAILED",
            });
        }
        return res.json({
            success: true,
            message: `Test email dispatched successfully to ${targetRecipient}`,
            messageId: result.messageId,
        });
    }
    catch (err) {
        if (err?.code?.startsWith("MAIL_")) {
            return sendMailAdapterFailure(res, err, "Mailbox authentication expired or requires reconnection");
        }
        return res.status(500).json({ error: err.message || "Failed to send test email" });
    }
});
/**
 * GET /api/user/email-accounts/:id/messages
 * Sync & fetch messages from mailbox
 */
exports.userEmailAccountsRouter.get("/:id/messages", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        const { id } = req.params;
        const folder = req.query.folder || "INBOX";
        const page = parseInt(req.query.page || "1", 10) || 1;
        const limit = parseInt(req.query.limit || "20", 10) || 20;
        const fullResync = String(req.query.fullResync || "") === "1";
        const acc = await prisma_1.prisma.userEmailAccount.findFirst({
            where: { id, userId, tenantId },
        });
        if (!acc) {
            return res.status(404).json({ error: "Email account not found" });
        }
        const entCheck = await assertAccountAddonEntitled(req, acc);
        if (!entCheck.entitled) {
            return res.status(403).json({
                error: entCheck.reason,
                code: "ADDON_NOT_ENTITLED",
                requiredAddon: entCheck.requiredAddon,
            });
        }
        const { plain: password, oauth } = await (0, mail_oauth_service_1.resolveMailOAuthPayloadForAccount)(acc, acc.incomingPassCipher, acc.incomingPassIv, acc.incomingPassAuthTag);
        const result = oauth
            ? await mail_oauth_service_1.MailOAuthService.fetchMessagesOAuth(acc, oauth, { folder, page, limit, fullResync })
            : await user_mail_client_service_1.UserMailClientService.fetchMessages({
                protocol: acc.incomingProtocol,
                host: acc.incomingHost,
                port: acc.incomingPort,
                security: acc.incomingSecurity,
                user: acc.username || acc.email,
                pass: password,
            }, { folder, page, limit });
        if (!result.success) {
            return sendMailAdapterFailure(res, result, "Failed to retrieve messages from mail server");
        }
        return res.json(result);
    }
    catch (err) {
        if (err?.code?.startsWith("MAIL_")) {
            return sendMailAdapterFailure(res, err, "Mailbox authentication expired or requires reconnection");
        }
        return res.status(500).json({ error: err.message || "Failed to fetch mailbox messages" });
    }
});
/**
 * GET /api/user/email-accounts/:id/messages/:uid
 * Fetch message body content
 */
exports.userEmailAccountsRouter.get("/:id/messages/:uid", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        const { id, uid } = req.params;
        const folder = req.query.folder || "INBOX";
        const acc = await prisma_1.prisma.userEmailAccount.findFirst({
            where: { id, userId, tenantId },
        });
        if (!acc) {
            return res.status(404).json({ error: "Email account not found" });
        }
        const entCheck = await assertAccountAddonEntitled(req, acc);
        if (!entCheck.entitled) {
            return res.status(403).json({
                error: entCheck.reason,
                code: "ADDON_NOT_ENTITLED",
                requiredAddon: entCheck.requiredAddon,
            });
        }
        const { plain: password, oauth } = await (0, mail_oauth_service_1.resolveMailOAuthPayloadForAccount)(acc, acc.incomingPassCipher, acc.incomingPassIv, acc.incomingPassAuthTag);
        const result = oauth
            ? await mail_oauth_service_1.MailOAuthService.fetchMessageDetailOAuth(acc, oauth, uid, folder)
            : await user_mail_client_service_1.UserMailClientService.fetchMessageDetail({
                protocol: acc.incomingProtocol,
                host: acc.incomingHost,
                port: acc.incomingPort,
                security: acc.incomingSecurity,
                user: acc.username || acc.email,
                pass: password,
            }, uid, folder);
        if (!result.success) {
            return sendMailAdapterFailure(res, result, "Failed to retrieve message detail");
        }
        return res.json(result.message);
    }
    catch (err) {
        if (err?.code?.startsWith("MAIL_")) {
            return sendMailAdapterFailure(res, err, "Mailbox authentication expired or requires reconnection");
        }
        return res.status(500).json({ error: err.message || "Failed to fetch message detail" });
    }
});
/**
 * POST /api/user/email-accounts/:id/send
 * Compose and send an email using this specific personal account
 */
exports.userEmailAccountsRouter.post("/:id/send", async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.userId;
        const tenantId = req.user?.tenantId;
        const { id } = req.params;
        const { to, recipients, subject, body, content } = req.body;
        const toList = Array.isArray(recipients) && recipients.length > 0
            ? recipients
            : (Array.isArray(to) ? to : (to ? [to] : []));
        if (toList.length === 0) {
            return res.status(400).json({ error: "At least one recipient email is required", code: "RECIPIENT_REQUIRED" });
        }
        const acc = await prisma_1.prisma.userEmailAccount.findFirst({
            where: { id, userId, tenantId },
        });
        if (!acc) {
            return res.status(404).json({ error: "Email account not found" });
        }
        const entCheck = await assertAccountAddonEntitled(req, acc);
        if (!entCheck.entitled) {
            return res.status(403).json({
                error: entCheck.reason,
                code: "ADDON_NOT_ENTITLED",
                requiredAddon: entCheck.requiredAddon,
            });
        }
        const { plain: password, oauth } = await (0, mail_oauth_service_1.resolveMailOAuthPayloadForAccount)(acc, acc.smtpPassCipher, acc.smtpPassIv, acc.smtpPassAuthTag);
        const sendPayload = {
            to: toList,
            subject: subject || "No Subject",
            body: body || content || "",
        };
        const result = oauth
            ? await mail_oauth_service_1.MailOAuthService.sendOAuthMail(acc, oauth, sendPayload)
            : await user_mail_client_service_1.UserMailClientService.sendSmtp({
                host: acc.smtpHost,
                port: acc.smtpPort,
                security: acc.smtpSecurity,
                user: acc.smtpUser || acc.username || acc.email,
                pass: password,
                fromName: acc.fromName || acc.displayName || acc.email,
                fromEmail: acc.email,
            }, sendPayload);
        if (!result.success) {
            if (oauth) {
                return sendMailAdapterFailure(res, result, "Outbound email delivery failed");
            }
            return res.status(500).json({
                success: false,
                error: result.error || "Outbound email delivery failed",
                code: "MAIL_DELIVERY_FAILED",
            });
        }
        return res.json({
            success: true,
            messageId: result.messageId,
            accepted: result.accepted,
            to: toList,
            sender: acc.email,
        });
    }
    catch (err) {
        if (err?.code?.startsWith("MAIL_")) {
            return sendMailAdapterFailure(res, err, "Mailbox authentication expired or requires reconnection");
        }
        return res.status(500).json({ error: err.message || "Failed to dispatch email" });
    }
});
