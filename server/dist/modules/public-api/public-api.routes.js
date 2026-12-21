"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.publicApiRouter = void 0;
const express_1 = require("express");
const public_api_service_1 = require("./public-api.service");
const auth_1 = require("../../middleware/auth");
const super_audit_1 = require("../../lib/super-audit");
const entitlements_1 = require("../../middleware/entitlements");
const security_hardening_middleware_1 = require("../../middleware/security-hardening.middleware");
const zero_trust_sso_service_1 = require("../../services/zero-trust-sso.service");
exports.publicApiRouter = (0, express_1.Router)();
function handleZeroTrustRouteError(res, err, fallbackMessage) {
    if (err instanceof zero_trust_sso_service_1.SsrfGuardError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
    }
    if (err instanceof zero_trust_sso_service_1.ZeroTrustSsoError) {
        const payload = { error: err.message, code: err.code };
        if (err.retryAfterSeconds !== undefined) {
            res.setHeader("Retry-After", String(err.retryAfterSeconds));
            payload.retryAfterSeconds = err.retryAfterSeconds;
        }
        return res.status(err.statusCode).json(payload);
    }
    const message = err instanceof Error ? err.message : fallbackMessage;
    return res.status(500).json({ error: message || fallbackMessage });
}
// 1. OpenAPI Specification / Documentation Viewer (Publicly accessible with session or key)
exports.publicApiRouter.get("/docs", (_req, res) => {
    res.json(public_api_service_1.PublicApiService.getOpenApiSpec());
});
exports.publicApiRouter.get("/openapi.json", (_req, res) => {
    res.json(public_api_service_1.PublicApiService.getOpenApiSpec());
});
exports.publicApiRouter.get("/specs/openapi.json", (_req, res) => {
    res.json(public_api_service_1.PublicApiService.getOpenApiSpec());
});
// 2. Test / Verify Endpoint using API Key (rate-limited to defend against brute force / DoS)
exports.publicApiRouter.post("/verify", security_hardening_middleware_1.sensitiveEndpointLimiter, async (req, res) => {
    try {
        const { rawKey, requiredScope } = req.body || {};
        if (!rawKey) {
            return res.status(400).json({ error: "rawKey is required" });
        }
        const result = await public_api_service_1.PublicApiService.verifyApiKey(rawKey, requiredScope);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to verify API key" });
    }
});
// --- Management Endpoints (Require User Authentication, Tenant Admin & Public API entitlement) ---
exports.publicApiRouter.use(auth_1.requireAuth, super_audit_1.requireTenantAdmin, (0, entitlements_1.requireEntitlement)("public-api"));
// 3. List tenant API keys
exports.publicApiRouter.get("/keys", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required" });
        }
        const keys = await public_api_service_1.PublicApiService.listApiKeys(tenantId);
        res.json({ keys });
    }
    catch (err) {
        res.status(500).json({ error: err.message || "Failed to list API keys" });
    }
});
// 4. Create a new API key (Shows rawKey ONCE)
exports.publicApiRouter.post("/keys", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const userId = req.user?.userId;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: "Tenant and user context required" });
        }
        const { name, scopes, rateLimit, rateLimitPerMin } = req.body;
        const resolvedRateLimit = rateLimit ?? rateLimitPerMin;
        const result = await public_api_service_1.PublicApiService.createApiKey(tenantId, userId, {
            name,
            scopes,
            rateLimit: resolvedRateLimit ? Number(resolvedRateLimit) : undefined,
        });
        res.status(201).json(result);
    }
    catch (err) {
        res.status(400).json({ error: err.message || "Failed to create API key" });
    }
});
// 5. Revoke an API key
exports.publicApiRouter.post("/keys/:id/revoke", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const userId = req.user?.userId;
        const { id } = req.params;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: "Tenant and user context required" });
        }
        const revoked = await public_api_service_1.PublicApiService.revokeApiKey(tenantId, id, userId);
        res.json({ key: revoked });
    }
    catch (err) {
        res.status(400).json({ error: err.message || "Failed to revoke API key" });
    }
});
// 5b. Rotate an API key (Revokes old key, mints replacement with identical scopes/rateLimit, logs hash-chained audit event)
exports.publicApiRouter.post("/keys/:id/rotate", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const userId = req.user?.userId;
        const { id } = req.params;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: "Tenant and user context required" });
        }
        const existingKeys = await public_api_service_1.PublicApiService.listApiKeys(tenantId);
        const existing = existingKeys.find((k) => k.id === id);
        if (!existing) {
            return res.status(404).json({ error: "API key not found" });
        }
        if (existing.status === "revoked") {
            return res.status(400).json({ error: "Cannot rotate an already revoked API key" });
        }
        const revoked = await public_api_service_1.PublicApiService.revokeApiKey(tenantId, id, userId);
        const replacement = await public_api_service_1.PublicApiService.createApiKey(tenantId, userId, {
            name: existing.name,
            scopes: existing.scopes,
            rateLimit: existing.rateLimit,
        });
        await zero_trust_sso_service_1.ZeroTrustSsoService.appendAuditEvent(tenantId, {
            action: "API_KEY_ROTATED",
            actorId: userId,
            actorEmail: req.user?.email || null,
            resourceType: "ApiKey",
            resourceId: replacement.key.id,
            ipAddress: req.ip || null,
            metadata: {
                previousKeyId: id,
                newKeyId: replacement.key.id,
                name: existing.name,
                scopes: existing.scopes,
                rateLimit: existing.rateLimit,
            },
        });
        return res.status(201).json({
            rawKey: replacement.rawKey,
            key: replacement.key,
            rotatedFromKeyId: id,
            revokedKey: revoked,
        });
    }
    catch (err) {
        return handleZeroTrustRouteError(res, err, "Failed to rotate API key");
    }
});
// 6. Delete an API key
exports.publicApiRouter.delete("/keys/:id", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const userId = req.user?.userId;
        const { id } = req.params;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: "Tenant and user context required" });
        }
        await public_api_service_1.PublicApiService.deleteApiKey(tenantId, id, userId);
        res.json({ success: true, message: "API key deleted successfully" });
    }
    catch (err) {
        res.status(400).json({ error: err.message || "Failed to delete API key" });
    }
});
// --- 7. Zero-Trust SSO Hub (9 WorkDo OAuth Providers + Custom OIDC) ---
exports.publicApiRouter.get("/sso/providers", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required" });
        }
        const providers = await zero_trust_sso_service_1.ZeroTrustSsoService.listSsoProviders(tenantId);
        return res.json({ providers, total: providers.length });
    }
    catch (err) {
        return handleZeroTrustRouteError(res, err, "Failed to list SSO providers");
    }
});
exports.publicApiRouter.put("/sso/providers/:providerKey", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const userId = req.user?.userId;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: "Tenant and user context required" });
        }
        const { clientId, clientSecret, issuerUrl, authorizeUrl, tokenUrl, allowedDomains, autoProvisionRole, enabled, } = req.body || {};
        const provider = await zero_trust_sso_service_1.ZeroTrustSsoService.saveSsoProviderConfig(tenantId, req.params.providerKey, {
            clientId,
            clientSecret,
            issuerUrl,
            authorizeUrl,
            tokenUrl,
            allowedDomains,
            autoProvisionRole,
            enabled,
        }, {
            actorId: userId,
            actorEmail: req.user?.email || null,
            ipAddress: req.ip || null,
        });
        return res.json({ provider });
    }
    catch (err) {
        return handleZeroTrustRouteError(res, err, "Failed to save SSO provider configuration");
    }
});
exports.publicApiRouter.post("/sso/providers/:providerKey/pkce-preview", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required" });
        }
        const { redirectUri, returnPath, scopes, stateTtlSeconds } = req.body || {};
        const pkce = await zero_trust_sso_service_1.ZeroTrustSsoService.createPkceAuthorizationRequest(tenantId, req.params.providerKey, {
            redirectUri,
            returnPath,
            scopes,
            stateTtlSeconds,
        });
        return res.json(pkce);
    }
    catch (err) {
        return handleZeroTrustRouteError(res, err, "Failed to generate PKCE authorization preview");
    }
});
// --- 8. Zero-Trust Security Policy Engine (2FA, Auth Methods, IPv4 CIDR Allowlist) ---
exports.publicApiRouter.get("/security-policy", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required" });
        }
        const policy = await zero_trust_sso_service_1.ZeroTrustSsoService.getSecurityPolicy(tenantId);
        return res.json({ policy });
    }
    catch (err) {
        return handleZeroTrustRouteError(res, err, "Failed to fetch security policy");
    }
});
exports.publicApiRouter.put("/security-policy", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const userId = req.user?.userId;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: "Tenant and user context required" });
        }
        const { enforce2faForAdmins, enforce2faForAllUsers, allowedAuthMethods, sessionTimeoutMinutes, ipAllowlistCidr, requireTurnstileOnPublicForms, } = req.body || {};
        const policy = await zero_trust_sso_service_1.ZeroTrustSsoService.saveSecurityPolicy(tenantId, {
            enforce2faForAdmins,
            enforce2faForAllUsers,
            allowedAuthMethods,
            sessionTimeoutMinutes,
            ipAllowlistCidr,
            requireTurnstileOnPublicForms,
        }, {
            actorId: userId,
            actorEmail: req.user?.email || null,
            ipAddress: req.ip || null,
        });
        return res.json({ policy });
    }
    catch (err) {
        return handleZeroTrustRouteError(res, err, "Failed to update security policy");
    }
});
exports.publicApiRouter.post("/security-policy/evaluate", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required" });
        }
        const body = req.body || {};
        const evaluation = await zero_trust_sso_service_1.ZeroTrustSsoService.evaluateAccessPolicy(tenantId, {
            clientIp: typeof body.clientIp === "string" ? body.clientIp : req.ip || "",
            roles: Array.isArray(body.roles) ? body.roles : req.user?.roles || [],
            hasTotpEnabled: Boolean(body.hasTotpEnabled),
            authMethod: typeof body.authMethod === "string" ? body.authMethod : "password",
        });
        return res.json(evaluation);
    }
    catch (err) {
        return handleZeroTrustRouteError(res, err, "Failed to evaluate security policy");
    }
});
// --- 9. Tamper-Evident Hash-Chained Security Audit Stream ---
exports.publicApiRouter.get("/audit-stream", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required" });
        }
        const rawLimit = req.query?.limit ? Number(req.query.limit) : undefined;
        const [events, integrity] = await Promise.all([
            zero_trust_sso_service_1.ZeroTrustSsoService.listAuditEvents(tenantId, rawLimit),
            zero_trust_sso_service_1.ZeroTrustSsoService.verifyAuditChain(tenantId),
        ]);
        return res.json({ events, total: events.length, integrity });
    }
    catch (err) {
        return handleZeroTrustRouteError(res, err, "Failed to read audit stream");
    }
});
exports.publicApiRouter.post("/audit-stream/verify", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required" });
        }
        const verification = await zero_trust_sso_service_1.ZeroTrustSsoService.verifyAuditChain(tenantId);
        return res.json(verification);
    }
    catch (err) {
        return handleZeroTrustRouteError(res, err, "Failed to verify audit chain");
    }
});
