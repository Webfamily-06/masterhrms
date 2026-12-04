"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WhatsAppEmbeddedSignupService = void 0;
exports.getCanonicalPublicOrigin = getCanonicalPublicOrigin;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../prisma");
const settings_service_1 = require("./settings/settings.service");
const audit_service_1 = require("./audit.service");
const whatsapp_platform_service_1 = require("./whatsapp-platform.service");
const META_GRAPH_VERSION = "v20.0";
const META_GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_VERSION}`;
/**
 * Resolves the canonical zero-redirect HTTPS production origin from .env.
 * Meta strictly disallows localhost and rejects 308 redirects on webhook validation,
 * so this ALWAYS returns a valid public HTTPS origin (e.g. https://www.masterhrms.com).
 */
function getCanonicalPublicOrigin() {
    const candidates = [
        process.env.PUBLIC_APP_URL,
        process.env.NEXT_PUBLIC_APP_URL,
        process.env.PRODUCTION_APP_URL,
        process.env.APP_URL,
        process.env.FRONTEND_URL,
    ];
    for (const raw of candidates) {
        const cleaned = String(raw || "").trim().replace(/\/+$/, "");
        if (!cleaned)
            continue;
        try {
            const parsed = new URL(cleaned.startsWith("http") ? cleaned : `https://${cleaned}`);
            const host = parsed.hostname.toLowerCase();
            if (host === "localhost" ||
                host === "127.0.0.1" ||
                host === "0.0.0.0" ||
                host.endsWith(".localhost") ||
                host.startsWith("api.")) {
                continue;
            }
            // Apex masterhrms.com 308-redirects to www.masterhrms.com on Vercel; Meta requires direct 200 OK
            const canonicalHost = host === "masterhrms.com" ? "www.masterhrms.com" : host;
            return `https://${canonicalHost}`;
        }
        catch {
            continue;
        }
    }
    const fallbackDomain = String(process.env.PRODUCTION_FALLBACK_DOMAIN || "masterhrms.com")
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/\/.*$/, "");
    const canonicalHost = fallbackDomain === "masterhrms.com" ? "www.masterhrms.com" : fallbackDomain;
    return `https://${canonicalHost}`;
}
async function metaFetchJson(url, init, timeoutMs = 10000) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, { ...init, signal: controller.signal });
        clearTimeout(timeout);
        const data = await res.json().catch(() => ({}));
        return { ok: res.ok, status: res.status, data };
    }
    catch (err) {
        clearTimeout(timeout);
        return {
            ok: false,
            status: 0,
            data: { error: { message: err?.message || "Could not connect to Meta Graph API." } },
        };
    }
}
class WhatsAppEmbeddedSignupService {
    /**
     * Read platform-level Embedded Signup configuration (never exposes appSecret to client).
     */
    static async getPlatformConfig() {
        const platformGroup = await settings_service_1.SettingsService.getGroup("PLATFORM", null, "messaging", {
            decryptSecrets: true,
        }).catch(() => null);
        const pv = platformGroup?.values || {};
        const embeddedSignupEnabled = pv["messaging.whatsapp_embedded_signup_enabled"] !== false;
        const appId = String(pv["messaging.whatsapp_meta_app_id"] || process.env.META_APP_ID || "").trim();
        const configId = String(pv["messaging.whatsapp_embedded_signup_config_id"] || process.env.WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID || "").trim();
        const appSecret = (0, whatsapp_platform_service_1.extractSecretString)(pv["messaging.whatsapp_app_secret"]) || (0, whatsapp_platform_service_1.extractSecretString)(process.env.WHATSAPP_APP_SECRET);
        const verifyToken = String(pv["messaging.whatsapp_verify_token"] || process.env.WHATSAPP_VERIFY_TOKEN || "masterhrms-wa-verify").trim();
        const defaultTemplate = String(pv["messaging.whatsapp_default_template"] || "hello_world").trim();
        const templateLanguage = String(pv["messaging.whatsapp_template_language"] || "en_US").trim();
        const missingFields = [];
        if (!appId)
            missingFields.push("Meta App ID");
        if (!appSecret)
            missingFields.push("Meta App Secret");
        if (!configId)
            missingFields.push("Embedded Signup Configuration ID");
        const publicOrigin = getCanonicalPublicOrigin();
        const webhookPath = "/api/public/whatsapp-ess/webhook";
        const oauthCallbackPath = "/api/public/whatsapp-ess/embedded-signup-callback";
        return {
            embeddedSignupEnabled,
            ready: embeddedSignupEnabled && missingFields.length === 0,
            missingFields,
            appId,
            configId,
            hasAppSecret: Boolean(appSecret),
            graphVersion: META_GRAPH_VERSION,
            publicOrigin,
            webhookPath,
            oauthCallbackPath,
            webhookUrl: `${publicOrigin}${webhookPath}`,
            oauthCallbackUrl: `${publicOrigin}${oauthCallbackPath}`,
            verifyToken,
            defaultTemplate,
            templateLanguage,
        };
    }
    static async getPlatformSecrets() {
        const platformGroup = await settings_service_1.SettingsService.getGroup("PLATFORM", null, "messaging", {
            decryptSecrets: true,
        }).catch(() => null);
        const pv = platformGroup?.values || {};
        return {
            appId: String(pv["messaging.whatsapp_meta_app_id"] || process.env.META_APP_ID || "").trim(),
            appSecret: (0, whatsapp_platform_service_1.extractSecretString)(pv["messaging.whatsapp_app_secret"]) || (0, whatsapp_platform_service_1.extractSecretString)(process.env.WHATSAPP_APP_SECRET),
            configId: String(pv["messaging.whatsapp_embedded_signup_config_id"] || process.env.WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID || "").trim(),
            verifyToken: String(pv["messaging.whatsapp_verify_token"] || process.env.WHATSAPP_VERIFY_TOKEN || "masterhrms-wa-verify").trim(),
        };
    }
    /**
     * Read the connection status for either PLATFORM (Super Admin personal/platform use) or TENANT scope.
     * STRICT ISOLATION: TENANT scope reads ONLY that organization's own settings (noFallback: true),
     * never inheriting Super Admin's personal PLATFORM WhatsApp Business Gateway or any other tenant's config.
     */
    static async getConnection(scope, tenantId) {
        const scopeId = scope === "TENANT" ? tenantId || null : null;
        if (scope === "TENANT" && !scopeId) {
            return {
                scope,
                connected: false,
                status: "not_connected",
                mode: "sandbox",
                phoneNumberId: "",
                wabaId: "",
                displayPhone: "",
                verifiedName: "",
                qualityRating: "",
                codeVerificationStatus: "",
                subscribedAppsOk: false,
                registeredOk: false,
                hasAccessToken: false,
                connectedAt: null,
                connectedBy: null,
                lastSyncedAt: null,
                templates: [],
            };
        }
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const [groupRes, botConfig] = await Promise.all([
            settings_service_1.SettingsService.getGroup(scope, scopeId, "messaging", {
                decryptSecrets: true,
                noFallback: scope === "TENANT",
            }).catch(() => null),
            scope === "TENANT" && scopeId
                ? db.whatsAppBotConfig.findUnique({ where: { tenantId: scopeId } }).catch(() => null)
                : Promise.resolve(null),
        ]);
        const vals = groupRes?.values || {};
        const meta = (vals["messaging.whatsapp_embedded_signup_meta"] || {});
        const phoneNumberId = String(vals["messaging.whatsapp_phone_number_id"] || botConfig?.phoneNumberId || "").trim();
        const wabaId = String(vals["messaging.whatsapp_business_account_id"] || botConfig?.businessAccountId || "").trim();
        const hasAccessToken = Boolean((0, whatsapp_platform_service_1.extractSecretString)(vals["messaging.whatsapp_access_token"]));
        const enabled = Boolean(vals["messaging.whatsapp_enabled"]) && Boolean(phoneNumberId) && hasAccessToken;
        return {
            scope,
            connected: enabled,
            status: enabled ? "connected" : "not_connected",
            mode: enabled ? (meta.mode === "manual_token" ? "manual_token" : "embedded_signup") : "sandbox",
            phoneNumberId,
            wabaId,
            displayPhone: String(meta.displayPhone || botConfig?.displayPhone || ""),
            verifiedName: String(meta.verifiedName || ""),
            qualityRating: String(meta.qualityRating || ""),
            codeVerificationStatus: String(meta.codeVerificationStatus || ""),
            subscribedAppsOk: Boolean(meta.subscribedAppsOk),
            registeredOk: Boolean(meta.registeredOk),
            hasAccessToken,
            connectedAt: meta.connectedAt || null,
            connectedBy: meta.connectedBy || null,
            lastSyncedAt: meta.lastSyncedAt || null,
            templates: Array.isArray(meta.templates) ? meta.templates : [],
        };
    }
    static async getTenantConnection(tenantId) {
        return this.getConnection("TENANT", tenantId);
    }
    static async persistConnection(params) {
        const scopeId = params.scope === "TENANT" ? params.tenantId || null : null;
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const nowIso = new Date().toISOString();
        const metaPayload = {
            mode: params.mode,
            wabaId: params.wabaId,
            phoneNumberId: params.phoneNumberId,
            displayPhone: params.displayPhone,
            verifiedName: params.verifiedName,
            qualityRating: params.qualityRating,
            codeVerificationStatus: params.codeVerificationStatus,
            subscribedAppsOk: params.subscribedAppsOk,
            registeredOk: params.registeredOk,
            connectedAt: nowIso,
            connectedBy: params.actorId,
            lastSyncedAt: nowIso,
            templates: params.templates,
        };
        // 1. Save encrypted credentials in SettingsService under PLATFORM or TENANT scope
        await settings_service_1.SettingsService.setGroup(params.scope, scopeId, "messaging", {
            "messaging.whatsapp_enabled": true,
            "messaging.whatsapp_phone_number_id": params.phoneNumberId,
            "messaging.whatsapp_business_account_id": params.wabaId,
            "messaging.whatsapp_access_token": params.accessToken,
            "messaging.whatsapp_verify_token": params.verifyToken,
            "messaging.whatsapp_embedded_signup_meta": metaPayload,
        }, { userId: params.actorId });
        // 2. For Tenant scope, also sync WhatsAppBotConfig for inbound ESS webhook routing
        if (params.scope === "TENANT" && scopeId) {
            await db.whatsAppBotConfig.upsert({
                where: { tenantId: scopeId },
                create: {
                    id: crypto_1.default.randomUUID(),
                    tenantId: scopeId,
                    provider: "meta_cloud_api",
                    phoneNumberId: params.phoneNumberId,
                    businessAccountId: params.wabaId || null,
                    verifyToken: params.verifyToken || "masterhrms-wa-verify",
                    displayPhone: params.displayPhone || null,
                    isActive: true,
                },
                update: {
                    provider: "meta_cloud_api",
                    phoneNumberId: params.phoneNumberId,
                    businessAccountId: params.wabaId || null,
                    verifyToken: params.verifyToken || "masterhrms-wa-verify",
                    displayPhone: params.displayPhone || null,
                    isActive: true,
                },
            });
        }
        // 3. Audit trail (never logs raw accessToken)
        if (scopeId) {
            await audit_service_1.AuditService.log({
                tenantId: scopeId,
                userId: params.actorId,
                action: params.mode === "embedded_signup"
                    ? "WHATSAPP_EMBEDDED_SIGNUP_COMPLETED"
                    : "WHATSAPP_MANUAL_CONNECT_COMPLETED",
                entityType: "WhatsAppBusinessAccount",
                entityId: params.wabaId || params.phoneNumberId,
                changes: {
                    scope: params.scope,
                    wabaId: params.wabaId,
                    phoneNumberId: params.phoneNumberId,
                    displayPhone: params.displayPhone,
                    verifiedName: params.verifiedName,
                    subscribedAppsOk: params.subscribedAppsOk,
                    registeredOk: params.registeredOk,
                },
            }).catch(() => { });
        }
        return metaPayload;
    }
    static async fetchWabaTemplates(wabaId, accessToken) {
        if (!wabaId || !accessToken)
            return [];
        const res = await metaFetchJson(`${META_GRAPH_BASE}/${encodeURIComponent(wabaId)}/message_templates?limit=50&fields=name,status,category,language`, { headers: { Authorization: `Bearer ${accessToken}` } });
        if (!res.ok || !Array.isArray(res.data?.data))
            return [];
        return res.data.data.map((t) => ({
            name: String(t.name || ""),
            status: String(t.status || "UNKNOWN"),
            category: String(t.category || "UTILITY"),
            language: String(t.language || "en_US"),
        }));
    }
    /**
     * Complete Official Meta Embedded Signup for either PLATFORM (Super Admin) or TENANT scope.
     * Supports BOTH:
     *   - Production HTTPS JS SDK (`FB.login` -> no redirect_uri needed)
     *   - Localhost HTTP / OAuth Dialog Popup (`/v20.0/dialog/oauth` -> passes matching `redirect_uri`)
     */
    static async completeEmbeddedSignup(params) {
        const steps = [];
        const secrets = await this.getPlatformSecrets();
        if (!secrets.appId || !secrets.appSecret) {
            throw new Error("Configure Meta App ID, Meta App Secret, and Embedded Signup Config ID first inside Super Admin -> Platform Integrations -> Meta Embedded Signup.");
        }
        const code = String(params.code || "").trim();
        if (!code) {
            throw new Error("Missing Meta authorization code from Embedded Signup popup.");
        }
        // Step 1: Exchange authorization code -> Business Access Token
        const tokenBody = new URLSearchParams({
            client_id: secrets.appId,
            client_secret: secrets.appSecret,
            code,
        });
        // Meta requires redirect_uri ONLY when the code came from /dialog/oauth (never localhost; always canonical production HTTPS URL)
        if (params.flowMode !== "js_sdk") {
            const canonicalCallback = `${getCanonicalPublicOrigin()}/api/public/whatsapp-ess/embedded-signup-callback`;
            let resolvedRedirect = canonicalCallback;
            if (params.redirectUri) {
                try {
                    const parsed = new URL(String(params.redirectUri).trim());
                    const host = parsed.hostname.toLowerCase();
                    if (parsed.protocol === "https:" &&
                        host !== "localhost" &&
                        host !== "127.0.0.1" &&
                        !host.endsWith(".localhost") &&
                        !host.startsWith("api.")) {
                        resolvedRedirect = parsed.toString();
                    }
                }
                catch {
                    resolvedRedirect = canonicalCallback;
                }
            }
            tokenBody.set("redirect_uri", resolvedRedirect);
        }
        const tokenRes = await metaFetchJson(`${META_GRAPH_BASE}/oauth/access_token`, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: tokenBody.toString(),
        });
        const accessToken = String(tokenRes.data?.access_token || "").trim();
        if (!tokenRes.ok || !accessToken) {
            const errMsg = tokenRes.data?.error?.message || `Meta token exchange failed (HTTP ${tokenRes.status}).`;
            throw new Error(errMsg);
        }
        steps.push({
            key: "token_exchange",
            label: "Meta OAuth Token Exchange",
            ok: true,
            detail: `Business access token issued and encrypted for ${params.scope === "PLATFORM" ? "Platform" : "Tenant"} storage.`,
        });
        // Step 2: Discover WABA ID (from WA_EMBEDDED_SIGNUP sessionInfo OR debug_token granular_scopes)
        let wabaId = String(params.wabaId || "").trim();
        if (!wabaId) {
            const appAccessToken = `${secrets.appId}|${secrets.appSecret}`;
            const debugRes = await metaFetchJson(`${META_GRAPH_BASE}/debug_token?input_token=${encodeURIComponent(accessToken)}&access_token=${encodeURIComponent(appAccessToken)}`);
            const granularScopes = debugRes.data?.data?.granular_scopes || [];
            const waScope = granularScopes.find((s) => (s.scope === "whatsapp_business_management" || s.scope === "whatsapp_business_messaging") &&
                Array.isArray(s.target_ids) &&
                s.target_ids.length > 0);
            if (waScope?.target_ids?.[0]) {
                wabaId = String(waScope.target_ids[0]).trim();
            }
        }
        steps.push({
            key: "waba_discovery",
            label: "WhatsApp Business Account (WABA)",
            ok: Boolean(wabaId),
            detail: wabaId ? `Connected WABA ID: ${wabaId}` : "WABA ID was not returned by Meta; checking phone number directly.",
        });
        // Step 3: Resolve Phone Number ID & Verified Business Profile
        let phoneNumberId = String(params.phoneNumberId || "").trim();
        let displayPhone = "";
        let verifiedName = "";
        let qualityRating = "";
        let codeVerificationStatus = "";
        if (wabaId) {
            const phonesRes = await metaFetchJson(`${META_GRAPH_BASE}/${encodeURIComponent(wabaId)}/phone_numbers?fields=id,display_phone_number,verified_name,quality_rating,code_verification_status`, { headers: { Authorization: `Bearer ${accessToken}` } });
            const list = Array.isArray(phonesRes.data?.data) ? phonesRes.data.data : [];
            const matched = (phoneNumberId ? list.find((p) => String(p.id) === phoneNumberId) : null) || list[0] || null;
            if (matched) {
                phoneNumberId = String(matched.id || phoneNumberId);
                displayPhone = String(matched.display_phone_number || "");
                verifiedName = String(matched.verified_name || "");
                qualityRating = String(matched.quality_rating || "");
                codeVerificationStatus = String(matched.code_verification_status || "");
            }
        }
        if (phoneNumberId && (!displayPhone || !verifiedName)) {
            const singleRes = await metaFetchJson(`${META_GRAPH_BASE}/${encodeURIComponent(phoneNumberId)}?fields=id,display_phone_number,verified_name,quality_rating,code_verification_status`, { headers: { Authorization: `Bearer ${accessToken}` } });
            if (singleRes.ok) {
                displayPhone = String(singleRes.data?.display_phone_number || displayPhone);
                verifiedName = String(singleRes.data?.verified_name || verifiedName);
                qualityRating = String(singleRes.data?.quality_rating || qualityRating);
                codeVerificationStatus = String(singleRes.data?.code_verification_status || codeVerificationStatus);
            }
        }
        if (!phoneNumberId) {
            throw new Error("Meta Embedded Signup finished, but no WhatsApp Phone Number ID was found on the selected WABA. Add or verify a phone number in Meta WhatsApp Manager and retry.");
        }
        steps.push({
            key: "phone_verification",
            label: "Phone Number Metadata",
            ok: true,
            detail: `${verifiedName || "WhatsApp Business"} (${displayPhone || phoneNumberId})`,
        });
        // Step 4: Subscribe Meta App Webhook to WABA
        let subscribedAppsOk = false;
        if (wabaId) {
            const subRes = await metaFetchJson(`${META_GRAPH_BASE}/${encodeURIComponent(wabaId)}/subscribed_apps`, {
                method: "POST",
                headers: { Authorization: `Bearer ${accessToken}` },
            });
            subscribedAppsOk = Boolean(subRes.ok && (subRes.data?.success === true || subRes.status === 200));
            steps.push({
                key: "webhook_subscribe",
                label: "Webhook App Subscription",
                ok: subscribedAppsOk,
                detail: subscribedAppsOk
                    ? "Subscribed WABA events to /api/public/whatsapp-ess/webhook."
                    : subRes.data?.error?.message || "Webhook subscription needs manual check in Meta App Dashboard.",
            });
        }
        // Step 5: Register Phone Number on Cloud API (when 6-digit PIN provided)
        let registeredOk = false;
        const cleanPin = String(params.pin || "").replace(/\D/g, "");
        if (cleanPin.length === 6) {
            const regRes = await metaFetchJson(`${META_GRAPH_BASE}/${encodeURIComponent(phoneNumberId)}/register`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${accessToken}`,
                },
                body: JSON.stringify({
                    messaging_product: "whatsapp",
                    pin: cleanPin,
                }),
            });
            registeredOk = Boolean(regRes.ok && regRes.data?.success === true);
            steps.push({
                key: "phone_register",
                label: "Cloud API Phone Registration",
                ok: registeredOk,
                detail: registeredOk
                    ? "Phone number registered on WhatsApp Cloud API."
                    : regRes.data?.error?.message || "Phone already registered or PIN mismatch.",
            });
        }
        else {
            registeredOk = codeVerificationStatus === "VERIFIED";
        }
        // Step 6: Fetch Meta-approved templates
        const templates = await this.fetchWabaTemplates(wabaId, accessToken);
        steps.push({
            key: "templates_sync",
            label: "Approved Templates Sync",
            ok: true,
            detail: `Synced ${templates.length} Meta message template(s) from WABA.`,
        });
        // Step 7: Persist under PLATFORM or TENANT scope
        await this.persistConnection({
            scope: params.scope,
            tenantId: params.tenantId,
            actorId: params.actorId,
            accessToken,
            wabaId,
            phoneNumberId,
            verifyToken: secrets.verifyToken,
            displayPhone,
            verifiedName,
            qualityRating,
            codeVerificationStatus,
            subscribedAppsOk,
            registeredOk,
            mode: "embedded_signup",
            templates,
        });
        const connection = await this.getConnection(params.scope, params.tenantId);
        return {
            success: true,
            scope: params.scope,
            message: `Connected ${verifiedName || displayPhone || phoneNumberId} via Meta Embedded Signup (${params.scope === "PLATFORM" ? "Platform" : "Tenant"}).`,
            connection,
            tenant: connection,
            steps,
        };
    }
    /**
     * Manual Integration flow: verify Phone Number ID + Permanent Access Token,
     * subscribe webhooks to WABA, sync templates, and save in PLATFORM or TENANT scope.
     */
    static async connectWithManualCredentials(params) {
        const phoneNumberId = String(params.phoneNumberId || "").trim();
        const wabaId = String(params.wabaId || "").trim();
        const accessToken = String(params.accessToken || "").trim();
        if (!phoneNumberId || !accessToken) {
            throw new Error("Both Phone Number ID and Permanent Access Token are required.");
        }
        const phoneRes = await metaFetchJson(`${META_GRAPH_BASE}/${encodeURIComponent(phoneNumberId)}?fields=id,display_phone_number,verified_name,quality_rating,code_verification_status`, { headers: { Authorization: `Bearer ${accessToken}` } });
        if (!phoneRes.ok) {
            throw new Error(phoneRes.data?.error?.message || `Meta rejected credentials (HTTP ${phoneRes.status}).`);
        }
        let subscribedAppsOk = false;
        if (wabaId) {
            const subRes = await metaFetchJson(`${META_GRAPH_BASE}/${encodeURIComponent(wabaId)}/subscribed_apps`, {
                method: "POST",
                headers: { Authorization: `Bearer ${accessToken}` },
            });
            subscribedAppsOk = Boolean(subRes.ok && (subRes.data?.success === true || subRes.status === 200));
        }
        const secrets = await this.getPlatformSecrets();
        const templates = await this.fetchWabaTemplates(wabaId, accessToken);
        await this.persistConnection({
            scope: params.scope,
            tenantId: params.tenantId,
            actorId: params.actorId,
            accessToken,
            wabaId,
            phoneNumberId,
            verifyToken: secrets.verifyToken,
            displayPhone: String(phoneRes.data?.display_phone_number || ""),
            verifiedName: String(phoneRes.data?.verified_name || ""),
            qualityRating: String(phoneRes.data?.quality_rating || ""),
            codeVerificationStatus: String(phoneRes.data?.code_verification_status || ""),
            subscribedAppsOk,
            registeredOk: true,
            mode: "manual_token",
            templates,
        });
        const connection = await this.getConnection(params.scope, params.tenantId);
        return {
            success: true,
            scope: params.scope,
            message: `Verified and connected ${connection.verifiedName || connection.displayPhone || phoneNumberId}.`,
            connection,
            tenant: connection,
        };
    }
    /**
     * Refresh live phone metadata, webhook subscription, and Meta-approved templates for PLATFORM or TENANT scope.
     */
    static async syncConnection(scope, tenantId, actorId, resubscribe = true) {
        const scopeId = scope === "TENANT" ? tenantId || null : null;
        if (scope === "TENANT" && !scopeId) {
            throw new Error("Tenant context is required to sync workspace WhatsApp credentials.");
        }
        const groupRes = await settings_service_1.SettingsService.getGroup(scope, scopeId, "messaging", {
            decryptSecrets: true,
            noFallback: scope === "TENANT",
        }).catch(() => null);
        const vals = groupRes?.values || {};
        const phoneNumberId = String(vals["messaging.whatsapp_phone_number_id"] || "").trim();
        const wabaId = String(vals["messaging.whatsapp_business_account_id"] || "").trim();
        const accessToken = (0, whatsapp_platform_service_1.extractSecretString)(vals["messaging.whatsapp_access_token"]);
        if (!phoneNumberId || !accessToken) {
            throw new Error(`No WhatsApp Business Account is connected for this ${scope === "PLATFORM" ? "platform" : "workspace"} yet.`);
        }
        const phoneRes = await metaFetchJson(`${META_GRAPH_BASE}/${encodeURIComponent(phoneNumberId)}?fields=id,display_phone_number,verified_name,quality_rating,code_verification_status`, { headers: { Authorization: `Bearer ${accessToken}` } });
        if (!phoneRes.ok) {
            throw new Error(phoneRes.data?.error?.message || `Meta Graph API sync failed (HTTP ${phoneRes.status}).`);
        }
        let subscribedAppsOk = false;
        if (wabaId) {
            if (resubscribe) {
                const subRes = await metaFetchJson(`${META_GRAPH_BASE}/${encodeURIComponent(wabaId)}/subscribed_apps`, { method: "POST", headers: { Authorization: `Bearer ${accessToken}` } });
                subscribedAppsOk = Boolean(subRes.ok && (subRes.data?.success === true || subRes.status === 200));
            }
            else {
                const subRes = await metaFetchJson(`${META_GRAPH_BASE}/${encodeURIComponent(wabaId)}/subscribed_apps`, { headers: { Authorization: `Bearer ${accessToken}` } });
                subscribedAppsOk = Boolean(subRes.ok && Array.isArray(subRes.data?.data) && subRes.data.data.length > 0);
            }
        }
        const templates = await this.fetchWabaTemplates(wabaId, accessToken);
        const existing = await this.getConnection(scope, tenantId);
        const updatedMeta = {
            mode: existing.mode === "manual_token" ? "manual_token" : "embedded_signup",
            wabaId,
            phoneNumberId,
            displayPhone: String(phoneRes.data?.display_phone_number || existing.displayPhone),
            verifiedName: String(phoneRes.data?.verified_name || existing.verifiedName),
            qualityRating: String(phoneRes.data?.quality_rating || existing.qualityRating),
            codeVerificationStatus: String(phoneRes.data?.code_verification_status || existing.codeVerificationStatus),
            subscribedAppsOk,
            registeredOk: existing.registeredOk || phoneRes.data?.code_verification_status === "VERIFIED",
            connectedAt: existing.connectedAt || new Date().toISOString(),
            connectedBy: existing.connectedBy || actorId,
            lastSyncedAt: new Date().toISOString(),
            templates,
        };
        await settings_service_1.SettingsService.set(scope, scopeId, "messaging.whatsapp_embedded_signup_meta", updatedMeta, actorId);
        if (scope === "TENANT" && scopeId) {
            const db = prisma_1.rawPrisma || prisma_1.prisma;
            await db.whatsAppBotConfig
                .update({
                where: { tenantId: scopeId },
                data: {
                    displayPhone: updatedMeta.displayPhone || null,
                    businessAccountId: wabaId || null,
                },
            })
                .catch(() => { });
        }
        const connection = await this.getConnection(scope, tenantId);
        return {
            success: true,
            scope,
            message: `Synced ${updatedMeta.verifiedName || updatedMeta.displayPhone || phoneNumberId} and ${templates.length} Meta template(s).`,
            connection,
            tenant: connection,
        };
    }
    /**
     * Send a live test Meta template message for PLATFORM or TENANT scope.
     */
    static async sendTestMessage(params) {
        const gateway = await (0, whatsapp_platform_service_1.resolveWhatsAppGatewayConfig)({
            tenantId: params.scope === "TENANT" ? params.tenantId || undefined : undefined,
        });
        if (!gateway.phoneNumberId || !gateway.accessToken) {
            throw new Error("Connect a WhatsApp Business Account first before sending a test message.");
        }
        const templateName = String(params.templateName || gateway.defaultTemplate || "hello_world").trim();
        const languageCode = String(params.languageCode || gateway.templateLanguage || "en_US").trim();
        const sendRes = await (0, whatsapp_platform_service_1.sendMetaWhatsAppTemplate)({
            phoneNumberId: gateway.phoneNumberId,
            accessToken: gateway.accessToken,
            to: params.testPhone,
            templateName,
            languageCode,
        });
        if (!sendRes.ok) {
            throw new Error(sendRes.error || "Meta Cloud API rejected the test template message.");
        }
        return {
            success: true,
            messageId: sendRes.messageId,
            source: gateway.source,
            message: `Test template "${templateName}" sent to ${params.testPhone} (ID: ${sendRes.messageId || "accepted"}).`,
        };
    }
    /**
     * Disconnect PLATFORM or TENANT WABA cleanly.
     */
    static async disconnectConnection(scope, tenantId, actorId) {
        const scopeId = scope === "TENANT" ? tenantId || null : null;
        if (scope === "TENANT" && !scopeId) {
            throw new Error("Tenant context is required to disconnect workspace WhatsApp credentials.");
        }
        const groupRes = await settings_service_1.SettingsService.getGroup(scope, scopeId, "messaging", {
            decryptSecrets: true,
            noFallback: scope === "TENANT",
        }).catch(() => null);
        const vals = groupRes?.values || {};
        const wabaId = String(vals["messaging.whatsapp_business_account_id"] || "").trim();
        const accessToken = (0, whatsapp_platform_service_1.extractSecretString)(vals["messaging.whatsapp_access_token"]);
        if (wabaId && accessToken) {
            await metaFetchJson(`${META_GRAPH_BASE}/${encodeURIComponent(wabaId)}/subscribed_apps`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${accessToken}` },
            }).catch(() => { });
        }
        await settings_service_1.SettingsService.setGroup(scope, scopeId, "messaging", {
            "messaging.whatsapp_enabled": false,
            "messaging.whatsapp_phone_number_id": "",
            "messaging.whatsapp_business_account_id": "",
            "messaging.whatsapp_access_token": "",
            "messaging.whatsapp_embedded_signup_meta": null,
        }, { userId: actorId });
        if (scope === "TENANT" && scopeId) {
            const db = prisma_1.rawPrisma || prisma_1.prisma;
            await db.whatsAppBotConfig
                .updateMany({
                where: { tenantId: scopeId },
                data: {
                    provider: "sandbox_whatsapp_v1",
                    phoneNumberId: null,
                    businessAccountId: null,
                    displayPhone: null,
                },
            })
                .catch(() => { });
            await audit_service_1.AuditService.log({
                tenantId: scopeId,
                userId: actorId,
                action: "WHATSAPP_EMBEDDED_SIGNUP_DISCONNECTED",
                entityType: "WhatsAppBusinessAccount",
                entityId: wabaId || scopeId,
                changes: { disconnectedAt: new Date().toISOString() },
            }).catch(() => { });
        }
        const connection = await this.getConnection(scope, tenantId);
        return {
            success: true,
            scope,
            message: `WhatsApp Business Account disconnected from ${scope === "PLATFORM" ? "Platform" : "this workspace"}.`,
            connection,
            tenant: connection,
        };
    }
}
exports.WhatsAppEmbeddedSignupService = WhatsAppEmbeddedSignupService;
