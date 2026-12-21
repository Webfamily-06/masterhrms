import { Router, Request, Response } from "express";
import { PublicApiService } from "./public-api.service";
import { requireAuth, AuthRequest } from "../../middleware/auth";
import { requireTenantAdmin } from "../../lib/super-audit";
import { requireEntitlement } from "../../middleware/entitlements";
import { sensitiveEndpointLimiter } from "../../middleware/security-hardening.middleware";
import {
  SsrfGuardError,
  ZeroTrustSsoError,
  ZeroTrustSsoService,
} from "../../services/zero-trust-sso.service";

export const publicApiRouter = Router();

function handleZeroTrustRouteError(res: Response, err: unknown, fallbackMessage: string) {
  if (err instanceof SsrfGuardError) {
    return res.status(err.statusCode).json({ error: err.message, code: err.code });
  }
  if (err instanceof ZeroTrustSsoError) {
    const payload: Record<string, unknown> = { error: err.message, code: err.code };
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
publicApiRouter.get("/docs", (_req: Request, res: Response) => {
  res.json(PublicApiService.getOpenApiSpec());
});

publicApiRouter.get("/openapi.json", (_req: Request, res: Response) => {
  res.json(PublicApiService.getOpenApiSpec());
});

publicApiRouter.get("/specs/openapi.json", (_req: Request, res: Response) => {
  res.json(PublicApiService.getOpenApiSpec());
});

// 2. Test / Verify Endpoint using API Key (rate-limited to defend against brute force / DoS)
publicApiRouter.post("/verify", sensitiveEndpointLimiter, async (req: Request, res: Response) => {
  try {
    const { rawKey, requiredScope } = req.body || {};
    if (!rawKey) {
      return res.status(400).json({ error: "rawKey is required" });
    }

    const result = await PublicApiService.verifyApiKey(rawKey, requiredScope);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to verify API key" });
  }
});

// --- Management Endpoints (Require User Authentication, Tenant Admin & Public API entitlement) ---
publicApiRouter.use(requireAuth as any, requireTenantAdmin as any, requireEntitlement("public-api") as any);

// 3. List tenant API keys
publicApiRouter.get("/keys", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required" });
    }

    const keys = await PublicApiService.listApiKeys(tenantId);
    res.json({ keys });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to list API keys" });
  }
});

// 4. Create a new API key (Shows rawKey ONCE)
publicApiRouter.post("/keys", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.user?.userId;
    if (!tenantId || !userId) {
      return res.status(400).json({ error: "Tenant and user context required" });
    }

    const { name, scopes, rateLimit, rateLimitPerMin } = req.body;
    const resolvedRateLimit = rateLimit ?? rateLimitPerMin;
    const result = await PublicApiService.createApiKey(tenantId, userId, {
      name,
      scopes,
      rateLimit: resolvedRateLimit ? Number(resolvedRateLimit) : undefined,
    });

    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to create API key" });
  }
});

// 5. Revoke an API key
publicApiRouter.post("/keys/:id/revoke", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.user?.userId;
    const { id } = req.params;

    if (!tenantId || !userId) {
      return res.status(400).json({ error: "Tenant and user context required" });
    }

    const revoked = await PublicApiService.revokeApiKey(tenantId, id, userId);
    res.json({ key: revoked });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to revoke API key" });
  }
});

// 5b. Rotate an API key (Revokes old key, mints replacement with identical scopes/rateLimit, logs hash-chained audit event)
publicApiRouter.post("/keys/:id/rotate", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.user?.userId;
    const { id } = req.params;

    if (!tenantId || !userId) {
      return res.status(400).json({ error: "Tenant and user context required" });
    }

    const existingKeys = await PublicApiService.listApiKeys(tenantId);
    const existing = existingKeys.find((k) => k.id === id);
    if (!existing) {
      return res.status(404).json({ error: "API key not found" });
    }
    if (existing.status === "revoked") {
      return res.status(400).json({ error: "Cannot rotate an already revoked API key" });
    }

    const revoked = await PublicApiService.revokeApiKey(tenantId, id, userId);
    const replacement = await PublicApiService.createApiKey(tenantId, userId, {
      name: existing.name,
      scopes: existing.scopes,
      rateLimit: existing.rateLimit,
    });

    await ZeroTrustSsoService.appendAuditEvent(tenantId, {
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
  } catch (err: any) {
    return handleZeroTrustRouteError(res, err, "Failed to rotate API key");
  }
});

// 6. Delete an API key
publicApiRouter.delete("/keys/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.user?.userId;
    const { id } = req.params;

    if (!tenantId || !userId) {
      return res.status(400).json({ error: "Tenant and user context required" });
    }

    await PublicApiService.deleteApiKey(tenantId, id, userId);
    res.json({ success: true, message: "API key deleted successfully" });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to delete API key" });
  }
});

// --- 7. Zero-Trust SSO Hub (9 WorkDo OAuth Providers + Custom OIDC) ---

publicApiRouter.get("/sso/providers", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required" });
    }

    const providers = await ZeroTrustSsoService.listSsoProviders(tenantId);
    return res.json({ providers, total: providers.length });
  } catch (err: unknown) {
    return handleZeroTrustRouteError(res, err, "Failed to list SSO providers");
  }
});

publicApiRouter.put("/sso/providers/:providerKey", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.user?.userId;
    if (!tenantId || !userId) {
      return res.status(400).json({ error: "Tenant and user context required" });
    }

    const {
      clientId,
      clientSecret,
      issuerUrl,
      authorizeUrl,
      tokenUrl,
      allowedDomains,
      autoProvisionRole,
      enabled,
    } = req.body || {};

    const provider = await ZeroTrustSsoService.saveSsoProviderConfig(
      tenantId,
      req.params.providerKey,
      {
        clientId,
        clientSecret,
        issuerUrl,
        authorizeUrl,
        tokenUrl,
        allowedDomains,
        autoProvisionRole,
        enabled,
      },
      {
        actorId: userId,
        actorEmail: req.user?.email || null,
        ipAddress: req.ip || null,
      }
    );

    return res.json({ provider });
  } catch (err: unknown) {
    return handleZeroTrustRouteError(res, err, "Failed to save SSO provider configuration");
  }
});

publicApiRouter.post(
  "/sso/providers/:providerKey/pkce-preview",
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.tenantId || req.user?.tenantId;
      if (!tenantId) {
        return res.status(400).json({ error: "Tenant context required" });
      }

      const { redirectUri, returnPath, scopes, stateTtlSeconds } = req.body || {};
      const pkce = await ZeroTrustSsoService.createPkceAuthorizationRequest(
        tenantId,
        req.params.providerKey,
        {
          redirectUri,
          returnPath,
          scopes,
          stateTtlSeconds,
        }
      );

      return res.json(pkce);
    } catch (err: unknown) {
      return handleZeroTrustRouteError(res, err, "Failed to generate PKCE authorization preview");
    }
  }
);

// --- 8. Zero-Trust Security Policy Engine (2FA, Auth Methods, IPv4 CIDR Allowlist) ---

publicApiRouter.get("/security-policy", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required" });
    }

    const policy = await ZeroTrustSsoService.getSecurityPolicy(tenantId);
    return res.json({ policy });
  } catch (err: unknown) {
    return handleZeroTrustRouteError(res, err, "Failed to fetch security policy");
  }
});

publicApiRouter.put("/security-policy", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.user?.userId;
    if (!tenantId || !userId) {
      return res.status(400).json({ error: "Tenant and user context required" });
    }

    const {
      enforce2faForAdmins,
      enforce2faForAllUsers,
      allowedAuthMethods,
      sessionTimeoutMinutes,
      ipAllowlistCidr,
      requireTurnstileOnPublicForms,
    } = req.body || {};

    const policy = await ZeroTrustSsoService.saveSecurityPolicy(
      tenantId,
      {
        enforce2faForAdmins,
        enforce2faForAllUsers,
        allowedAuthMethods,
        sessionTimeoutMinutes,
        ipAllowlistCidr,
        requireTurnstileOnPublicForms,
      },
      {
        actorId: userId,
        actorEmail: req.user?.email || null,
        ipAddress: req.ip || null,
      }
    );

    return res.json({ policy });
  } catch (err: unknown) {
    return handleZeroTrustRouteError(res, err, "Failed to update security policy");
  }
});

publicApiRouter.post("/security-policy/evaluate", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required" });
    }

    const body = req.body || {};
    const evaluation = await ZeroTrustSsoService.evaluateAccessPolicy(tenantId, {
      clientIp: typeof body.clientIp === "string" ? body.clientIp : req.ip || "",
      roles: Array.isArray(body.roles) ? body.roles : req.user?.roles || [],
      hasTotpEnabled: Boolean(body.hasTotpEnabled),
      authMethod: typeof body.authMethod === "string" ? body.authMethod : "password",
    });

    return res.json(evaluation);
  } catch (err: unknown) {
    return handleZeroTrustRouteError(res, err, "Failed to evaluate security policy");
  }
});

// --- 9. Tamper-Evident Hash-Chained Security Audit Stream ---

publicApiRouter.get("/audit-stream", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required" });
    }

    const rawLimit = req.query?.limit ? Number(req.query.limit) : undefined;
    const [events, integrity] = await Promise.all([
      ZeroTrustSsoService.listAuditEvents(tenantId, rawLimit),
      ZeroTrustSsoService.verifyAuditChain(tenantId),
    ]);

    return res.json({ events, total: events.length, integrity });
  } catch (err: unknown) {
    return handleZeroTrustRouteError(res, err, "Failed to read audit stream");
  }
});

publicApiRouter.post("/audit-stream/verify", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required" });
    }

    const verification = await ZeroTrustSsoService.verifyAuditChain(tenantId);
    return res.json(verification);
  } catch (err: unknown) {
    return handleZeroTrustRouteError(res, err, "Failed to verify audit chain");
  }
});
