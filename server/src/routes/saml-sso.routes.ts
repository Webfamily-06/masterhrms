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

import { Router, Request, Response } from "express";
import { prisma, rawPrisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireTenantAdmin } from "../lib/super-audit";
import { SsrfGuardError } from "../services/security/ssrf-guard.service";
import { getCanonicalPublicOrigin } from "../services/whatsapp-embedded-signup.service";
import {
  buildSamlAuthnRequestRedirectUrl,
  buildSamlSpMetadataXml,
  buildTenantSamlEndpoints,
  getTenantSamlConfig,
  saveTenantSamlConfig,
} from "../services/sso/saml-sp.service";

export const samlSsoRouter = Router();

function resolvePublicBaseUrl(): string {
  const configured = String(process.env.APP_URL || process.env.PUBLIC_APP_URL || "").trim();
  if (configured) return configured.replace(/\/+$/, "");
  return getCanonicalPublicOrigin().replace(/\/+$/, "");
}

// =========================================================================
// 1. PUBLIC SP METADATA & FAIL-CLOSED ACS CALLBACK
// =========================================================================

/**
 * GET /api/v1/saml/metadata/:tenantSlug
 * Serve downloadable SAML 2.0 Service Provider Metadata XML for IdP onboarding (Okta / Entra ID).
 * Validates tenant existence and always uses the configured canonical origin (never reflecting Host/X-Forwarded-Host).
 */
samlSsoRouter.get("/metadata/:tenantSlug", async (req: Request, res: Response) => {
  try {
    const slugOrId = String(req.params.tenantSlug || "").trim();
    if (!slugOrId || !/^[a-zA-Z0-9_-]{2,80}$/.test(slugOrId)) {
      return res.status(400).json({ error: "Invalid tenant identifier.", code: "INVALID_TENANT_SLUG" });
    }
    const db = rawPrisma || prisma;
    const tenant = await db.tenant.findFirst({
      where: {
        OR: [{ slug: slugOrId.toLowerCase() }, { id: slugOrId }],
      },
      select: { id: true, slug: true },
    });
    if (!tenant) {
      return res.status(404).json({ error: "Tenant workspace not found.", code: "TENANT_NOT_FOUND" });
    }

    const baseUrl = resolvePublicBaseUrl();
    const endpoints = buildTenantSamlEndpoints(tenant.slug, baseUrl);
    const xml = buildSamlSpMetadataXml({
      entityId: endpoints.spEntityId,
      acsUrl: endpoints.acsUrl,
      sloUrl: endpoints.sloUrl,
    });

    res.setHeader("Content-Type", "application/samlmetadata+xml; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="masterhrms-sp-metadata-${tenant.slug.toLowerCase()}.xml"`
    );
    res.setHeader("Cache-Control", "no-store");
    return res.send(xml);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to generate SAML SP metadata." });
  }
});

/**
 * POST /api/v1/saml/acs
 * Strictly fail-closed SAML 2.0 Assertion Consumer Service endpoint.
 * Eliminates any unauthenticated tenant certificate existence oracle by returning
 * uniform fail-closed responses without querying or leaking whether a tenant configured an IdP cert.
 */
samlSsoRouter.post("/acs", async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    const samlResponse =
      typeof req.body?.SAMLResponse === "string"
        ? req.body.SAMLResponse
        : typeof req.body?.samlResponse === "string"
          ? req.body.samlResponse
          : "";

    if (!samlResponse.trim()) {
      return res.status(400).json({
        ok: false,
        valid: false,
        code: "MISSING_SAML_RESPONSE",
        error: "SAMLResponse payload is required.",
      });
    }

    let xml = "";
    try {
      xml = Buffer.from(samlResponse.trim(), "base64").toString("utf8");
    } catch {
      return res.status(401).json({
        ok: false,
        valid: false,
        code: "UNSIGNED_ASSERTION_REJECTED",
        error: "SAML assertion rejected.",
      });
    }

    if (!/<(?:[a-z0-9]+:)?Signature\b/i.test(xml)) {
      return res.status(401).json({
        ok: false,
        valid: false,
        code: "UNSIGNED_ASSERTION_REJECTED",
        error: "Rejected unsigned SAML assertion (WantAssertionsSigned=true).",
      });
    }

    return res.status(501).json({
      ok: false,
      valid: false,
      code: "XMLDSIG_VERIFIER_REQUIRED",
      error: "Cryptographic XMLDSig verification requires installing @node-saml/node-saml before enabling production SAML SSO.",
    });
  } catch (err: any) {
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
samlSsoRouter.use(requireAuth as any, resolveTenantContext as any, requireTenantAdmin as any);

async function resolveTenantSlug(tenantId: string): Promise<string> {
  try {
    const t = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { slug: true } });
    return t?.slug || tenantId;
  } catch {
    return tenantId;
  }
}

/**
 * GET /api/v1/saml/config
 * Load tenant-scoped SAML 2.0 IdP configuration, SP endpoints, certificate summary & fail-closed status.
 */
samlSsoRouter.get("/config", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });
    const slug = await resolveTenantSlug(tenantId);
    const config = await getTenantSamlConfig(tenantId, resolvePublicBaseUrl(), slug);
    return res.json({ config });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load SAML configuration." });
  }
});

/**
 * PUT /api/v1/saml/config
 * Validate and persist tenant-scoped SAML 2.0 IdP metadata & X.509 PEM signing certificate.
 */
samlSsoRouter.put("/config", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const actorId = req.user?.userId || req.user?.id;
    if (!tenantId || !actorId) {
      return res.status(400).json({ error: "Tenant and user context required." });
    }

    const slug = await resolveTenantSlug(tenantId);
    const config = await saveTenantSamlConfig(
      tenantId,
      req.body || {},
      {
        actorId,
        actorEmail: req.user?.email || null,
        ipAddress: req.ip || null,
      },
      resolvePublicBaseUrl(),
      slug
    );
    return res.json({ success: true, config });
  } catch (err: any) {
    if (err instanceof SsrfGuardError) {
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
samlSsoRouter.get("/sp-metadata", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });
    const slug = await resolveTenantSlug(tenantId);
    const endpoints = buildTenantSamlEndpoints(slug, resolvePublicBaseUrl());
    const xml = buildSamlSpMetadataXml({
      entityId: endpoints.spEntityId,
      acsUrl: endpoints.acsUrl,
      sloUrl: endpoints.sloUrl,
    });
    res.setHeader("Content-Type", "application/samlmetadata+xml; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="masterhrms-sp-metadata-${slug.toLowerCase()}.xml"`
    );
    res.setHeader("Cache-Control", "no-store");
    return res.send(xml);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to export SP metadata XML." });
  }
});

/**
 * POST /api/v1/saml/authn-preview
 * Generate a test SAML 2.0 AuthnRequest redirect URL using the saved tenant IdP config.
 */
samlSsoRouter.post("/authn-preview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });
    const slug = await resolveTenantSlug(tenantId);
    const config = await getTenantSamlConfig(tenantId, resolvePublicBaseUrl(), slug);
    if (!config.idpSsoUrl) {
      return res.status(400).json({
        error: "Save a valid HTTPS IdP SSO URL before generating an AuthnRequest preview.",
        code: "IDP_SSO_URL_REQUIRED",
      });
    }
    const relayState = typeof req.body?.relayState === "string" ? req.body.relayState.trim() : "/hr/dashboard";
    const preview = buildSamlAuthnRequestRedirectUrl({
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
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to generate SAML AuthnRequest preview." });
  }
});
