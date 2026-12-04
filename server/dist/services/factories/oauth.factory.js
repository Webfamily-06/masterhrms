"use strict";
/**
 * MASTERHRMS — S-Track Step S2: OAuth Runtime Factory
 *
 * Implements dynamic, hot-reloadable OAuth client management with:
 * 1. Strict PLATFORM scope enforcement (Tenant settings cannot override Platform OAuth credentials).
 * 2. Hot-reloading of provider configurations without server restarts.
 * 3. Safe public configuration endpoints for frontend UI login buttons (zero secret exposure).
 * 4. Secure internal credential resolution for server-side token exchanges.
 * 5. State generation and CSRF protection.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.OAuthFactory = exports.LINKABLE_OAUTH_PROVIDERS = void 0;
const crypto_1 = __importDefault(require("crypto"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const settings_service_1 = require("../settings/settings.service");
const prisma_1 = require("../../prisma");
const workspace_host_1 = require("../../lib/workspace-host");
const crypto_config_1 = require("../../lib/crypto-config");
exports.LINKABLE_OAUTH_PROVIDERS = ["google", "facebook", "linkedin", "apple"];
class OAuthFactory {
    static cachedConfig = null;
    static activeStates = new Map();
    static loggedLoopbackWarnings = new Set();
    /**
     * Compute fingerprint to detect configuration changes
     */
    static computeFingerprint(config) {
        const raw = JSON.stringify({
            google: { id: config.google?.clientId, s: config.google?.clientSecret, e: config.google?.enabled },
            github: { id: config.github?.clientId, s: config.github?.clientSecret, e: config.github?.enabled },
            microsoft: { id: config.microsoft?.clientId, s: config.microsoft?.clientSecret, e: config.microsoft?.enabled },
            apple: { id: config.apple?.clientId, t: config.apple?.teamId, k: config.apple?.keyId, e: config.apple?.enabled },
            linkedin: { id: config.linkedin?.clientId, s: config.linkedin?.clientSecret, e: config.linkedin?.enabled },
            facebook: { id: config.facebook?.appId, s: config.facebook?.appSecret, e: config.facebook?.enabled },
            slack: { id: config.slack?.clientId, s: config.slack?.clientSecret, e: config.slack?.enabled },
        });
        return crypto_1.default.createHash("sha256").update(raw).digest("hex").slice(0, 16);
    }
    /**
     * Resolve platform OAuth configuration from SettingsService with fallback to cmsPage and .env
     */
    static async resolveConfig(req) {
        const isProd = process.env.NODE_ENV === "production";
        const reqHost = req ? `${req.protocol}://${req.get("host")}` : (process.env.API_URL || (isProd ? (0, workspace_host_1.getRootUrl)() : "http://localhost:4000"));
        let oauthBaseUrl = reqHost;
        let frontendBaseUrl = process.env.FRONTEND_URL || process.env.APP_URL;
        if (!frontendBaseUrl) {
            if (req) {
                const hostname = req.hostname.toLowerCase();
                const isLocal = hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".localhost");
                if (isLocal) {
                    frontendBaseUrl = `${req.protocol}://${req.hostname}:${process.env.FRONTEND_PORT || 3000}`;
                }
                else {
                    frontendBaseUrl = `${req.protocol}://${req.hostname}`;
                }
            }
            else {
                frontendBaseUrl = (0, workspace_host_1.getRootUrl)();
            }
        }
        // 1. Defaults / environment fallbacks
        let googleEnabled = true;
        let googleClientId = process.env.GOOGLE_CLIENT_ID || "";
        let googleClientSecret = process.env.GOOGLE_CLIENT_SECRET || "";
        let githubEnabled = false;
        let githubClientId = process.env.GITHUB_CLIENT_ID || "";
        let githubClientSecret = process.env.GITHUB_CLIENT_SECRET || "";
        let microsoftEnabled = false;
        let microsoftClientId = process.env.MICROSOFT_CLIENT_ID || "";
        let microsoftClientSecret = process.env.MICROSOFT_CLIENT_SECRET || "";
        let microsoftTenantId = process.env.MICROSOFT_TENANT_ID || "common";
        let appleEnabled = false;
        let appleClientId = process.env.APPLE_CLIENT_ID || "";
        let appleTeamId = process.env.APPLE_TEAM_ID || "";
        let appleKeyId = process.env.APPLE_KEY_ID || "";
        let applePrivateKey = process.env.APPLE_PRIVATE_KEY || "";
        let linkedinEnabled = false;
        let linkedinClientId = process.env.LINKEDIN_CLIENT_ID || "";
        let linkedinClientSecret = process.env.LINKEDIN_CLIENT_SECRET || "";
        let facebookEnabled = false;
        let facebookAppId = process.env.FACEBOOK_APP_ID || "";
        let facebookAppSecret = process.env.FACEBOOK_APP_SECRET || "";
        let slackEnabled = false;
        let slackClientId = process.env.SLACK_CLIENT_ID || "";
        let slackClientSecret = process.env.SLACK_CLIENT_SECRET || "";
        // 2. Fallback to system-platform-settings CMS page
        try {
            const page = await prisma_1.prisma.cmsPage.findUnique({
                where: { slug: "system-platform-settings" },
            });
            if (page?.content) {
                const c = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
                if (c.oauthBaseUrl) {
                    const clean = String(c.oauthBaseUrl).replace(/\/+$/, "");
                    if (isProd && (clean.includes("localhost") || clean.includes("127.0.0.1"))) {
                        const warnKey = `oauthBaseUrl:${clean}`;
                        if (!this.loggedLoopbackWarnings.has(warnKey)) {
                            this.loggedLoopbackWarnings.add(warnKey);
                            console.warn(`[Security Warning] Configured oauthBaseUrl '${clean}' is a loopback address in production. Keeping: ${oauthBaseUrl}`);
                        }
                    }
                    else {
                        oauthBaseUrl = clean;
                    }
                }
                if (c.frontendBaseUrl) {
                    const clean = String(c.frontendBaseUrl).replace(/\/+$/, "");
                    if (isProd && (clean.includes("localhost") || clean.includes("127.0.0.1"))) {
                        const warnKey = `frontendBaseUrl:${clean}`;
                        if (!this.loggedLoopbackWarnings.has(warnKey)) {
                            this.loggedLoopbackWarnings.add(warnKey);
                            console.warn(`[Security Warning] Configured frontendBaseUrl '${clean}' is a loopback address in production. Keeping: ${frontendBaseUrl}`);
                        }
                    }
                    else {
                        frontendBaseUrl = clean;
                    }
                }
                if (c.googleEnabled !== undefined)
                    googleEnabled = Boolean(c.googleEnabled);
                if (c.googleClientId)
                    googleClientId = String(c.googleClientId);
                if (c.googleClientSecret)
                    googleClientSecret = String(c.googleClientSecret);
                if (c.appleEnabled !== undefined)
                    appleEnabled = Boolean(c.appleEnabled);
                if (c.appleClientId)
                    appleClientId = String(c.appleClientId);
                if (c.appleTeamId)
                    appleTeamId = String(c.appleTeamId);
                if (c.appleKeyId)
                    appleKeyId = String(c.appleKeyId);
                if (c.applePrivateKey)
                    applePrivateKey = String(c.applePrivateKey);
                if (c.linkedinEnabled !== undefined)
                    linkedinEnabled = Boolean(c.linkedinEnabled);
                if (c.linkedinClientId)
                    linkedinClientId = String(c.linkedinClientId);
                if (c.linkedinClientSecret)
                    linkedinClientSecret = String(c.linkedinClientSecret);
                if (c.facebookEnabled !== undefined)
                    facebookEnabled = Boolean(c.facebookEnabled);
                if (c.facebookAppId)
                    facebookAppId = String(c.facebookAppId);
                if (c.facebookAppSecret)
                    facebookAppSecret = String(c.facebookAppSecret);
                if (c.slackEnabled !== undefined)
                    slackEnabled = Boolean(c.slackEnabled);
                if (c.slackClientId)
                    slackClientId = String(c.slackClientId);
                if (c.slackClientSecret)
                    slackClientSecret = String(c.slackClientSecret);
            }
        }
        catch { }
        // 3. Authoritative SettingsService (PLATFORM scope only)
        try {
            const oauthGroup = await settings_service_1.SettingsService.getGroup("PLATFORM", null, "oauth", {
                decryptSecrets: true,
            });
            if (oauthGroup?.values) {
                const v = oauthGroup.values;
                if (v["oauth.google_enabled"] !== undefined)
                    googleEnabled = Boolean(v["oauth.google_enabled"]);
                if (v["oauth.google_client_id"])
                    googleClientId = String(v["oauth.google_client_id"]).trim();
                if (v["oauth.google_client_secret"])
                    googleClientSecret = String(v["oauth.google_client_secret"]).trim();
                if (v["oauth.github_enabled"] !== undefined)
                    githubEnabled = Boolean(v["oauth.github_enabled"]);
                if (v["oauth.github_client_id"])
                    githubClientId = String(v["oauth.github_client_id"]).trim();
                if (v["oauth.github_client_secret"])
                    githubClientSecret = String(v["oauth.github_client_secret"]).trim();
                if (v["oauth.microsoft_enabled"] !== undefined)
                    microsoftEnabled = Boolean(v["oauth.microsoft_enabled"]);
                if (v["oauth.microsoft_client_id"])
                    microsoftClientId = String(v["oauth.microsoft_client_id"]).trim();
                if (v["oauth.microsoft_client_secret"])
                    microsoftClientSecret = String(v["oauth.microsoft_client_secret"]).trim();
                if (v["oauth.microsoft_tenant_id"])
                    microsoftTenantId = String(v["oauth.microsoft_tenant_id"]).trim();
                if (v["oauth.facebook_enabled"] !== undefined)
                    facebookEnabled = Boolean(v["oauth.facebook_enabled"]);
                if (v["oauth.facebook_app_id"])
                    facebookAppId = String(v["oauth.facebook_app_id"]).trim();
                if (v["oauth.facebook_app_secret"])
                    facebookAppSecret = String(v["oauth.facebook_app_secret"]).trim();
                if (v["oauth.linkedin_enabled"] !== undefined)
                    linkedinEnabled = Boolean(v["oauth.linkedin_enabled"]);
                if (v["oauth.linkedin_client_id"])
                    linkedinClientId = String(v["oauth.linkedin_client_id"]).trim();
                if (v["oauth.linkedin_client_secret"])
                    linkedinClientSecret = String(v["oauth.linkedin_client_secret"]).trim();
                if (v["oauth.apple_enabled"] !== undefined)
                    appleEnabled = Boolean(v["oauth.apple_enabled"]);
                if (v["oauth.apple_client_id"])
                    appleClientId = String(v["oauth.apple_client_id"]).trim();
                if (v["oauth.apple_team_id"])
                    appleTeamId = String(v["oauth.apple_team_id"]).trim();
                if (v["oauth.apple_key_id"])
                    appleKeyId = String(v["oauth.apple_key_id"]).trim();
                if (v["oauth.apple_private_key"])
                    applePrivateKey = String(v["oauth.apple_private_key"]).trim();
                if (v["oauth.slack_enabled"] !== undefined)
                    slackEnabled = Boolean(v["oauth.slack_enabled"]);
                if (v["oauth.slack_client_id"])
                    slackClientId = String(v["oauth.slack_client_id"]).trim();
                if (v["oauth.slack_client_secret"])
                    slackClientSecret = String(v["oauth.slack_client_secret"]).trim();
            }
        }
        catch (err) {
            console.warn("[OAuthFactory] Failed to resolve from SettingsService:", err?.message);
        }
        const config = {
            oauthBaseUrl,
            frontendBaseUrl,
            google: {
                enabled: googleEnabled,
                clientId: googleClientId,
                clientSecret: googleClientSecret,
                callbackUrl: `${oauthBaseUrl}/api/auth/oauth/google/callback`,
                scope: "openid email profile",
            },
            github: {
                enabled: githubEnabled,
                clientId: githubClientId,
                clientSecret: githubClientSecret,
                callbackUrl: `${oauthBaseUrl}/api/auth/oauth/github/callback`,
                scope: "read:user user:email",
            },
            microsoft: {
                enabled: microsoftEnabled,
                clientId: microsoftClientId,
                clientSecret: microsoftClientSecret,
                callbackUrl: `${oauthBaseUrl}/api/auth/oauth/microsoft/callback`,
                scope: "openid profile email User.Read",
                tenantId: microsoftTenantId,
            },
            apple: {
                enabled: appleEnabled,
                clientId: appleClientId,
                clientSecret: "",
                teamId: appleTeamId,
                keyId: appleKeyId,
                privateKey: applePrivateKey,
                callbackUrl: `${oauthBaseUrl}/api/auth/oauth/apple/callback`,
                scope: "name email",
            },
            linkedin: {
                enabled: linkedinEnabled,
                clientId: linkedinClientId,
                clientSecret: linkedinClientSecret,
                callbackUrl: `${oauthBaseUrl}/api/auth/oauth/linkedin/callback`,
                scope: "openid profile email",
            },
            facebook: {
                enabled: facebookEnabled,
                clientId: facebookAppId,
                clientSecret: facebookAppSecret,
                appId: facebookAppId,
                appSecret: facebookAppSecret,
                callbackUrl: `${oauthBaseUrl}/api/auth/oauth/facebook/callback`,
                scope: "email,public_profile",
            },
            slack: {
                enabled: slackEnabled,
                clientId: slackClientId,
                clientSecret: slackClientSecret,
                callbackUrl: `${oauthBaseUrl}/api/auth/oauth/slack/callback`,
                scope: "openid profile email",
            },
            version: Date.now(),
            fingerprint: "",
        };
        config.fingerprint = this.computeFingerprint(config);
        this.cachedConfig = config;
        return config;
    }
    /**
     * Return safe public configuration for frontend authentication buttons (zero secret leakage)
     */
    static async getPublicConfig(req) {
        const config = await this.resolveConfig(req);
        return {
            oauthBaseUrl: config.oauthBaseUrl,
            providers: {
                google: {
                    enabled: Boolean(config.google.enabled && config.google.clientId),
                    configured: Boolean(config.google.clientId),
                    clientId: config.google.clientId || undefined,
                },
                github: {
                    enabled: Boolean(config.github.enabled && config.github.clientId),
                    configured: Boolean(config.github.clientId),
                    clientId: config.github.clientId || undefined,
                },
                microsoft: {
                    enabled: Boolean(config.microsoft.enabled && config.microsoft.clientId),
                    configured: Boolean(config.microsoft.clientId),
                    clientId: config.microsoft.clientId || undefined,
                },
                apple: {
                    enabled: Boolean(config.apple.enabled && config.apple.clientId),
                    configured: Boolean(config.apple.clientId),
                    clientId: config.apple.clientId || undefined,
                },
                linkedin: {
                    enabled: Boolean(config.linkedin.enabled && config.linkedin.clientId),
                    configured: Boolean(config.linkedin.clientId),
                    clientId: config.linkedin.clientId || undefined,
                },
                facebook: {
                    enabled: Boolean(config.facebook.enabled && (config.facebook.appId || config.facebook.clientId)),
                    configured: Boolean(config.facebook.appId || config.facebook.clientId),
                    clientId: config.facebook.appId || config.facebook.clientId || undefined,
                },
                slack: {
                    enabled: Boolean(config.slack.enabled && config.slack.clientId),
                    configured: Boolean(config.slack.clientId),
                    clientId: config.slack.clientId || undefined,
                },
            },
        };
    }
    /**
     * Get provider configuration with decrypted secret (internal server use only)
     */
    static async getProviderConfig(provider, req) {
        const config = await this.resolveConfig(req);
        const p = provider.toLowerCase();
        if (p === "google")
            return config.google;
        if (p === "github")
            return config.github;
        if (p === "microsoft")
            return config.microsoft;
        if (p === "apple")
            return config.apple;
        if (p === "linkedin")
            return config.linkedin;
        if (p === "facebook")
            return config.facebook;
        if (p === "slack")
            return config.slack;
        throw new Error(`Unsupported OAuth provider: ${provider}`);
    }
    /**
     * Create a stateless HMAC-SHA256 signed OAuth state token (10-minute TTL).
     * Works reliably across Vercel serverless invocations and multi-instance deployments.
     */
    static createSignedState(payload) {
        const cleanPayload = {
            typ: "oauth_state",
            mode: payload.mode,
            provider: payload.provider.toLowerCase(),
            nonce: payload.nonce || crypto_1.default.randomBytes(12).toString("hex"),
        };
        if (payload.userId)
            cleanPayload.userId = payload.userId;
        if (payload.returnOrigin)
            cleanPayload.returnOrigin = payload.returnOrigin;
        if (payload.returnPath)
            cleanPayload.returnPath = payload.returnPath;
        if (payload.redirect)
            cleanPayload.redirect = payload.redirect;
        return jsonwebtoken_1.default.sign(cleanPayload, (0, crypto_config_1.getJwtSecret)(), {
            algorithm: "HS256",
            expiresIn: "10m",
        });
    }
    /**
     * Verify a stateless signed OAuth state token and validate provider match.
     */
    static verifySignedState(state, expectedProvider) {
        if (!state || typeof state !== "string")
            return null;
        try {
            const decoded = jsonwebtoken_1.default.verify(state, (0, crypto_config_1.getJwtSecret)(), {
                algorithms: ["HS256"],
            });
            if (decoded?.typ !== "oauth_state")
                return null;
            if (String(decoded.provider || "").toLowerCase() !== expectedProvider.toLowerCase())
                return null;
            if (decoded.mode !== "login" && decoded.mode !== "link")
                return null;
            return {
                mode: decoded.mode,
                provider: String(decoded.provider).toLowerCase(),
                userId: typeof decoded.userId === "string" ? decoded.userId : undefined,
                returnOrigin: typeof decoded.returnOrigin === "string" ? decoded.returnOrigin : undefined,
                returnPath: typeof decoded.returnPath === "string" ? decoded.returnPath : undefined,
                redirect: typeof decoded.redirect === "string" ? decoded.redirect : undefined,
                nonce: typeof decoded.nonce === "string" ? decoded.nonce : undefined,
            };
        }
        catch {
            return null;
        }
    }
    /**
     * Sanitize returnPath to prevent open redirects (must be a local path starting with "/").
     */
    static sanitizeReturnPath(rawPath, fallback = "/profile") {
        if (typeof rawPath !== "string")
            return fallback;
        const trimmed = rawPath.trim();
        if (!trimmed.startsWith("/") || trimmed.startsWith("//") || /[\r\n]/.test(trimmed)) {
            return fallback;
        }
        return trimmed;
    }
    /**
     * Sanitize returnOrigin so OAuth callbacks only redirect back to trusted platform/workspace origins.
     */
    static sanitizeReturnOrigin(rawOrigin, fallbackOrigin) {
        if (typeof rawOrigin !== "string" || !rawOrigin.trim())
            return fallbackOrigin;
        try {
            const parsed = new URL(rawOrigin.trim());
            if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
                return fallbackOrigin;
            const host = parsed.hostname.toLowerCase();
            const baseDomain = (0, workspace_host_1.getBaseDomain)().toLowerCase().replace(/^www\./, "");
            const fallbackHost = (() => {
                try {
                    return new URL(fallbackOrigin).hostname.toLowerCase();
                }
                catch {
                    return "";
                }
            })();
            const fallbackApex = fallbackHost.replace(/^www\./, "");
            const isLocal = host === "localhost" || host === "127.0.0.1" || host.endsWith(".localhost");
            const isFallbackLocal = fallbackHost === "localhost" || fallbackHost === "127.0.0.1" || fallbackHost.endsWith(".localhost");
            const matchesBaseDomain = Boolean(baseDomain && (host === baseDomain || host.endsWith(`.${baseDomain}`)));
            const matchesFallbackApex = Boolean(fallbackApex && fallbackApex.includes(".") && (host === fallbackApex || host.endsWith(`.${fallbackApex}`)));
            const prodDomain = (process.env.PRODUCTION_FALLBACK_DOMAIN || "masterhrms.com")
                .trim()
                .toLowerCase()
                .replace(/^www\./, "");
            const matchesProdDomain = Boolean(prodDomain && (host === prodDomain || host.endsWith(`.${prodDomain}`)));
            const isPlatformDomain = matchesBaseDomain || matchesFallbackApex || matchesProdDomain;
            if (host === fallbackHost || isPlatformDomain || (isLocal && (process.env.NODE_ENV !== "production" || isFallbackLocal))) {
                return parsed.origin;
            }
            return fallbackOrigin;
        }
        catch {
            return fallbackOrigin;
        }
    }
    /**
     * Generate a short-lived ES256 client_secret JWT for Apple Sign In token exchange.
     */
    static generateAppleClientSecret(appleConfig) {
        const { clientId, teamId, keyId, privateKey } = appleConfig;
        if (!clientId || !teamId || !keyId || !privateKey)
            return null;
        try {
            const normalizedKey = privateKey.replace(/\\n/g, "\n").trim();
            const now = Math.floor(Date.now() / 1000);
            return jsonwebtoken_1.default.sign({
                iss: teamId.trim(),
                iat: now,
                exp: now + 300,
                aud: "https://appleid.apple.com",
                sub: clientId.trim(),
            }, normalizedKey, {
                algorithm: "ES256",
                keyid: keyId.trim(),
            });
        }
        catch (err) {
            console.warn("[OAuthFactory] Failed to sign Apple client_secret JWT:", err?.message);
            return null;
        }
    }
    /**
     * Generate state parameter and track it for CSRF verification
     */
    static generateState(provider) {
        return this.createSignedState({ mode: "login", provider });
    }
    /**
     * Validate state parameter against CSRF token store or stateless signed state
     */
    static validateState(state, provider) {
        if (!state)
            return false;
        if (this.verifySignedState(state, provider))
            return true;
        const item = this.activeStates.get(state);
        if (!item)
            return false;
        this.activeStates.delete(state);
        const tenMinAgo = Date.now() - 600000;
        if (item.createdAt < tenMinAgo)
            return false;
        return item.provider === provider.toLowerCase();
    }
    /**
     * Build authorization URL for given provider
     */
    static async generateAuthUrl(provider, state, req) {
        const p = provider.toLowerCase();
        const config = await this.getProviderConfig(p, req);
        if (!config.clientId) {
            throw new Error(`${provider} OAuth is not configured yet in Platform Settings.`);
        }
        if (p === "google") {
            const params = new URLSearchParams({
                client_id: config.clientId,
                redirect_uri: config.callbackUrl,
                response_type: "code",
                scope: config.scope,
                access_type: "offline",
                prompt: "select_account",
                state,
            });
            return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
        }
        if (p === "github") {
            const params = new URLSearchParams({
                client_id: config.clientId,
                redirect_uri: config.callbackUrl,
                scope: config.scope,
                state,
            });
            return `https://github.com/login/oauth/authorize?${params.toString()}`;
        }
        if (p === "microsoft") {
            const tenant = config.tenantId || "common";
            const params = new URLSearchParams({
                client_id: config.clientId,
                redirect_uri: config.callbackUrl,
                response_type: "code",
                scope: config.scope,
                response_mode: "query",
                state,
            });
            return `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize?${params.toString()}`;
        }
        if (p === "apple") {
            const params = new URLSearchParams({
                client_id: config.clientId,
                redirect_uri: config.callbackUrl,
                response_type: "code",
                response_mode: "form_post",
                scope: "name email",
                state,
            });
            return `https://appleid.apple.com/auth/authorize?${params.toString()}`;
        }
        if (p === "linkedin") {
            const params = new URLSearchParams({
                response_type: "code",
                client_id: config.clientId,
                redirect_uri: config.callbackUrl,
                scope: config.scope,
                state,
            });
            return `https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`;
        }
        if (p === "facebook") {
            const params = new URLSearchParams({
                client_id: config.clientId,
                redirect_uri: config.callbackUrl,
                scope: config.scope,
                state,
            });
            return `https://www.facebook.com/v19.0/dialog/oauth?${params.toString()}`;
        }
        if (p === "slack") {
            const params = new URLSearchParams({
                client_id: config.clientId,
                redirect_uri: config.callbackUrl,
                response_type: "code",
                scope: config.scope,
                state,
            });
            return `https://slack.com/openid/connect/authorize?${params.toString()}`;
        }
        throw new Error(`Unsupported provider: ${provider}`);
    }
    /**
     * Invalidate cached OAuth configuration upon platform settings update
     */
    static invalidate() {
        this.cachedConfig = null;
    }
}
exports.OAuthFactory = OAuthFactory;
