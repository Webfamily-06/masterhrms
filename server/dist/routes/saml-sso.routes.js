"use strict";
/**
 * FIX-051 (GAP-040b): Enterprise SAML 2.0 Service Provider & Tenant IdP Configuration Routes
 *
 * Mounted at `/api/v1/saml` and `/api/saml`.
 *
 * SECURITY INVARIANT:
 *   - `GET /metadata/:tenantSlug` emits SP Metadata XML with `WantAssertionsSigned="true"`.
 *   - `POST /acs` is STRICTLY FAIL-CLOSED until `@node-saml/node-saml` cryptographic XMLDSig
 *     signature verification against the tenant's pinned IdP X.509 certificate is installed.
 *     It NEVER creates a session or accepts unsigned assertions.
 *   - Tenant IdP configuration routes require authenticated Tenant Administrator privileges.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.samlSsoRouter = void 0;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const super_audit_1 = require("../lib/super-audit");
const ssrf_guard_service_1 = require("../services/security/ssrf-guard.service");
const saml_sp_service_1 = require("../services/sso/saml-sp.service");
exports.samlSsoRouter = (0, express_1.Router)();
function resolvePublicBaseUrl(req) {
    const configured = String(process.env.APP_URL || process.env.PUBLIC_APP_URL || "").trim();
    if (configured)
        return configured.replace(/\/+$/, "");
    const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "app.masterhrms.com")
        .split(",")[0]
        .trim();
    return `${proto}://${host}`;
}
// =========================================================================
// 1. PUBLIC SP METADATA & FAIL-CLOSED ACS CALLBACK
// =========================================================================
/**
 * GET /api/v1/saml/metadata/:tenantSlug
 * Serve downloadable SAML 2.0 Service Provider Metadata XML for IdP onboarding (Okta / Entra ID).
 */
exports.samlSsoRouter.get("/metadata/:tenantSlug", async (req, res) => {
    try {
        const slugOrId = String(req.params.tenantSlug || "").trim();
        if (!slugOrId || !/^[a-zA-Z0-9_-]{2,80}$/.test(slugOrId)) {
            return res.status(400).json({ error: "Invalid tenant identifier.", code: "INVALID_TENANT_SLUG" });
        }
        const baseUrl = resolvePublicBaseUrl(req);
        const endpoints = (0, saml_sp_service_1.buildTenantSamlEndpoints)(slugOrId, baseUrl);
        const xml = (0, saml_sp_service_1.buildSamlSpMetadataXml)({
            entityId: endpoints.spEntityId,
            acsUrl: endpoints.acsUrl,
            sloUrl: endpoints.sloUrl,
        });
        res.setHeader("Content-Type", "application/samlmetadata+xml; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="masterhrms-sp-metadata-${slugOrId.toLowerCase()}.xml"`);
        res.setHeader("Cache-Control", "no-store");
        return res.send(xml);
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to generate SAML SP metadata." });
    }
});
/**
 * POST /api/v1/saml/acs
 * Strictly fail-closed SAML 2.0 Assertion Consumer Service endpoint.
 * Rejects missing payloads, unconfigured tenant certificates, unsigned assertions,
 * and blocks session minting until `@node-saml/node-saml` XMLDSig verification is installed.
 */
exports.samlSsoRouter.post("/acs", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
        const samlResponse = typeof req.body?.SAMLResponse === "string"
            ? req.body.SAMLResponse
            : typeof req.body?.samlResponse === "string"
                ? req.body.samlResponse
                : "";
        const tenantHint = String(req.query?.tenantId || req.body?.tenantId || "").trim();
        let idpCertificatePem;
        if (tenantHint) {
            const cfg = await (0, saml_sp_service_1.getTenantSamlConfig)(tenantHint, resolvePublicBaseUrl(req));
            idpCertificatePem = cfg.idpCertificatePem || undefined;
        }
        const result = (0, saml_sp_service_1.validateSamlAcsResponseFailClosed)({
            samlResponseBase64: samlResponse,
            idpCertificatePem,
        });
        const statusCode = result.code === "MISSING_SAML_RESPONSE"
            ? 400
            : result.code === "IDP_CERT_UNCONFIGURED"
                ? 503
                : result.code === "UNSIGNED_ASSERTION_REJECTED"
                    ? 401
                    : 501;
        return res.status(statusCode).json({
            ok: false,
            valid: false,
            code: result.code,
            error: result.error,
        });
    }
    catch (err) {
        return res.status(500).json({
            ok: false,
            code: "SAML_ACS_ERROR",
            error: err?.message || "SAML ACS processing failed.",
        });
    }
});
// =========================================================================
// 2. AUTHENTICATED TENANT ADMIN SAML 2.0 CONFIGURATION ROUTES
// =========================================================================
exports.samlSsoRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, super_audit_1.requireTenantAdmin);
async function resolveTenantSlug(tenantId) {
    try {
        const t = await prisma_1.prisma.tenant.findUnique({ where: { id: tenantId }, select: { slug: true } });
        return t?.slug || tenantId;
    }
    catch {
        return tenantId;
    }
}
/**
 * GET /api/v1/saml/config
 * Load tenant-scoped SAML 2.0 IdP configuration, SP endpoints, certificate summary & fail-closed status.
 */
exports.samlSsoRouter.get("/config", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context required." });
        const slug = await resolveTenantSlug(tenantId);
        const config = await (0, saml_sp_service_1.getTenantSamlConfig)(tenantId, resolvePublicBaseUrl(req), slug);
        return res.json({ config });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load SAML configuration." });
    }
});
/**
 * PUT /api/v1/saml/config
 * Validate and persist tenant-scoped SAML 2.0 IdP metadata & X.509 PEM signing certificate.
 */
exports.samlSsoRouter.put("/config", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const actorId = req.user?.userId || req.user?.id;
        if (!tenantId || !actorId) {
            return res.status(400).json({ error: "Tenant and user context required." });
        }
        const slug = await resolveTenantSlug(tenantId);
        const config = await (0, saml_sp_service_1.saveTenantSamlConfig)(tenantId, req.body || {}, {
            actorId,
            actorEmail: req.user?.email || null,
            ipAddress: req.ip || null,
        }, resolvePublicBaseUrl(req), slug);
        return res.json({ success: true, config });
    }
    catch (err) {
        if (err instanceof ssrf_guard_service_1.SsrfGuardError) {
            return res.status(err.statusCode).json({ error: err.message, code: err.code });
        }
        const status = err?.statusCode || 400;
        return res.status(status).json({
            error: err?.message || "Failed to save SAML configuration.",
            code: err?.code || "SAML_CONFIG_ERROR",
        });
    }
});
/**
 * GET /api/v1/saml/sp-metadata
 * Download SP Metadata XML for the authenticated tenant workspace.
 */
exports.samlSsoRouter.get("/sp-metadata", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context required." });
        const slug = await resolveTenantSlug(tenantId);
        const endpoints = (0, saml_sp_service_1.buildTenantSamlEndpoints)(slug, resolvePublicBaseUrl(req));
        const xml = (0, saml_sp_service_1.buildSamlSpMetadataXml)({
            entityId: endpoints.spEntityId,
            acsUrl: endpoints.acsUrl,
            sloUrl: endpoints.sloUrl,
        });
        res.setHeader("Content-Type", "application/samlmetadata+xml; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="masterhrms-sp-metadata-${slug.toLowerCase()}.xml"`);
        res.setHeader("Cache-Control", "no-store");
        return res.send(xml);
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to export SP metadata XML." });
    }
});
/**
 * POST /api/v1/saml/authn-preview
 * Generate a test SAML 2.0 AuthnRequest redirect URL using the saved tenant IdP config.
 */
exports.samlSsoRouter.post("/authn-preview", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context required." });
        const slug = await resolveTenantSlug(tenantId);
        const config = await (0, saml_sp_service_1.getTenantSamlConfig)(tenantId, resolvePublicBaseUrl(req), slug);
        if (!config.idpSsoUrl) {
            return res.status(400).json({
                error: "Save a valid HTTPS IdP SSO URL before generating an AuthnRequest preview.",
                code: "IDP_SSO_URL_REQUIRED",
            });
        }
        const relayState = typeof req.body?.relayState === "string" ? req.body.relayState.trim() : "/hr/dashboard";
        const preview = (0, saml_sp_service_1.buildSamlAuthnRequestRedirectUrl)({
            idpSsoUrl: config.idpSsoUrl,
            spEntityId: config.spEntityId,
            acsUrl: config.acsUrl,
            relayState,
        });
        return res.json({
            ...preview,
            acsVerifierStatus: config.acsVerifierStatus,
            liveAcsEnabled: config.liveAcsEnabled,
        });
    }
    catch (err) {
        return res.status(400).json({ error: err?.message || "Failed to generate SAML AuthnRequest preview." });
    }
});
