import { Router, Request, Response, NextFunction } from "express";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireWorkspaceAdminRoleGuard } from "../middleware/domain-rbac.middleware";
import { resolveTenantId } from "../lib/tenant";
import { checkTenantEntitlement } from "../middleware/entitlements";
import {
  IntegrationHubService,
  SUPPORTED_CONNECTORS,
  ConnectorType,
} from "../services/integration-hub.service";

const webhookDb = rawPrisma || proxiedPrisma;
export const integrationRouter = Router();

const requireIntegrationAdmin = requireWorkspaceAdminRoleGuard({
  allowedPermissions: ["tenant.integrations.manage", "integrations.manage", "tenant.settings.manage"],
  deniedMessage: "Forbidden: Workspace Administrator privileges are required to manage tenant integrations.",
});

/**
 * POST /api/integrations/:connector/webhook
 * Inbound webhook receiver mounted BEFORE requireAuth so third-party providers can deliver
 * cryptographically signed callbacks without a user JWT.
 * - Resolves tenant from verified host/header/token context
 * - Fetches REAL decrypted secret via IntegrationHubService.getConnectorWebhookSecret (NEVER masked bullets)
 * - Verifies HMAC-SHA256 over req.rawBody using timingSafeEqual
 * - Fails closed with 401 when tenant/connector is unconfigured or signature mismatches
 */
integrationRouter.post("/:connector/webhook", async (req: Request, res: Response) => {
  try {
    const connector = req.params.connector as ConnectorType;
    if (!SUPPORTED_CONNECTORS[connector]) {
      return res.status(404).json({ error: `Unsupported connector: ${connector}` });
    }

    const hostTenantId = (req as any).resolvedTenant?.id;
    const headerTenantId = typeof req.headers["x-tenant-id"] === "string" ? req.headers["x-tenant-id"].trim() : "";
    const queryTenantId = typeof req.query?.tenantId === "string" ? req.query.tenantId.trim() : "";
    const authUserTenantId = (req as any).user?.tenantId;

    const candidateTenantId = hostTenantId || headerTenantId || queryTenantId || authUserTenantId || "";
    if (!candidateTenantId) {
      return res.status(401).json({
        error: "Unauthorized: Missing tenant context for inbound webhook.",
        code: "WEBHOOK_TENANT_REQUIRED",
      });
    }

    if (hostTenantId && headerTenantId && hostTenantId !== headerTenantId) {
      return res.status(401).json({
        error: "Unauthorized: Tenant header mismatch.",
        code: "WEBHOOK_TENANT_MISMATCH",
      });
    }

    // Verify tenant exists when tenant lookup is available (fail closed if tenant does not exist)
    if (typeof webhookDb?.tenant?.findUnique === "function") {
      const tenantExists = await webhookDb.tenant
        .findUnique({ where: { id: candidateTenantId }, select: { id: true } })
        .catch(() => null);
      if (tenantExists === null) {
        return res.status(401).json({
          error: "Unauthorized: Unknown workspace tenant.",
          code: "WEBHOOK_UNKNOWN_TENANT",
        });
      }
    }

    const signature = String(
      req.headers["x-webhook-signature"] ||
        req.headers["x-hub-signature-256"] ||
        req.headers["x-razorpay-signature"] ||
        req.headers["x-shopify-hmac-sha256"] ||
        ""
    ).trim();
    const timestamp = req.headers["x-webhook-timestamp"] as string | undefined;
    const nonce = req.headers["x-webhook-nonce"] as string | undefined;

    if (!signature) {
      return res.status(401).json({
        error: "Missing webhook cryptographic signature.",
        code: "WEBHOOK_SIGNATURE_MISSING",
      });
    }

    const { connected, secret } = await IntegrationHubService.getConnectorWebhookSecret(
      candidateTenantId,
      connector
    );

    if (!connected || !secret) {
      return res.status(401).json({
        error: "Unauthorized: Connector is not configured for inbound webhook verification.",
        code: "WEBHOOK_UNCONFIGURED",
      });
    }

    const rawPayload: string | Buffer = Buffer.isBuffer((req as any).rawBody)
      ? (req as any).rawBody
      : typeof (req as any).rawBody === "string"
        ? (req as any).rawBody
        : JSON.stringify(req.body ?? {});

    const verification = IntegrationHubService.verifyWebhookSignature({
      rawPayload,
      signature,
      secret,
      timestamp,
      nonce,
    });

    if (!verification.valid) {
      return res.status(401).json({
        error: verification.error || "Invalid webhook signature",
        code: "WEBHOOK_SIGNATURE_INVALID",
      });
    }

    return res.json({ success: true, message: "Webhook accepted and verified." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to process webhook" });
  }
});

// Middleware: all management endpoints require authenticated tenant context & Workspace Admin RBAC.
integrationRouter.use(requireAuth, resolveTenantContext, requireIntegrationAdmin);

/**
 * GET /api/integrations/status
 * Get status of all connectors for the current tenant
 */
integrationRouter.get("/status", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const connectors = Object.keys(SUPPORTED_CONNECTORS) as ConnectorType[];
    const statuses = await Promise.all(
      connectors.map((c) => IntegrationHubService.getConnectorConfig(tenantId, c))
    );
    const detailed = await IntegrationHubService.getConnectorsStatus(tenantId);

    return res.json({
      success: true,
      connectors: statuses,
      detailedStatuses: detailed,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch integrations status" });
  }
});

/**
 * GET /api/integrations/:connector/config
 * Get configuration and connection state for a specific connector
 */
integrationRouter.get("/:connector/config", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const connector = req.params.connector as ConnectorType;
    if (!SUPPORTED_CONNECTORS[connector]) {
      return res.status(404).json({ error: `Unsupported connector: ${connector}` });
    }

    const meta = SUPPORTED_CONNECTORS[connector];
    const isSuper = req.user?.roles?.includes("super_admin") || false;
    const check = await checkTenantEntitlement(tenantId, meta.entitlementKey, isSuper);
    if (!check.entitled) {
      return res.status(403).json({
        error: `Add-on '${meta.entitlementKey}' is not active on this workspace`,
        code: "ADDON_REQUIRED",
        key: meta.entitlementKey,
      });
    }

    const config = await IntegrationHubService.getConnectorConfig(tenantId, connector);
    return res.json({ success: true, ...config });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to fetch connector config" });
  }
});

/**
 * POST /api/integrations/:connector/config
 * Save configuration for a specific connector with AES-256-GCM encryption
 */
integrationRouter.post("/:connector/config", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const connector = req.params.connector as ConnectorType;
    if (!SUPPORTED_CONNECTORS[connector]) {
      return res.status(404).json({ error: `Unsupported connector: ${connector}` });
    }

    const meta = SUPPORTED_CONNECTORS[connector];
    const isSuper = req.user?.roles?.includes("super_admin") || false;
    const check = await checkTenantEntitlement(tenantId, meta.entitlementKey, isSuper);
    if (!check.entitled) {
      return res.status(403).json({
        error: `Add-on '${meta.entitlementKey}' is not active on this workspace`,
        code: "ADDON_REQUIRED",
        key: meta.entitlementKey,
      });
    }

    const result = await IntegrationHubService.saveConnectorConfig(
      tenantId,
      connector,
      req.body,
      req.user?.userId
    );

    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message || "Failed to save connector config" });
  }
});

/**
 * POST /api/integrations/:connector/test
 * Test connection handshake safely in sandbox mode
 */
integrationRouter.post("/:connector/test", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const connector = req.params.connector as ConnectorType;
    if (!SUPPORTED_CONNECTORS[connector]) {
      return res.status(404).json({ error: `Unsupported connector: ${connector}` });
    }

    const meta = SUPPORTED_CONNECTORS[connector];
    const isSuper = req.user?.roles?.includes("super_admin") || false;
    const check = await checkTenantEntitlement(tenantId, meta.entitlementKey, isSuper);
    if (!check.entitled) {
      return res.status(403).json({
        error: `Add-on '${meta.entitlementKey}' is not active on this workspace`,
        code: "ADDON_REQUIRED",
        key: meta.entitlementKey,
      });
    }

    const customCreds = Object.keys(req.body).length > 0 ? req.body : undefined;
    const result = await IntegrationHubService.testConnection(
      tenantId,
      connector,
      customCreds,
      req.user?.userId
    );

    return res.json({ success: result.ok, ...result });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to test connection" });
  }
});

/**
 * POST /api/integrations/:connector/disconnect
 * Disconnect connector and revoke credentials
 */
integrationRouter.post("/:connector/disconnect", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const connector = req.params.connector as ConnectorType;
    if (!SUPPORTED_CONNECTORS[connector]) {
      return res.status(404).json({ error: `Unsupported connector: ${connector}` });
    }

    const meta = SUPPORTED_CONNECTORS[connector];
    const isSuper = req.user?.roles?.includes("super_admin") || false;
    const check = await checkTenantEntitlement(tenantId, meta.entitlementKey, isSuper);
    if (!check.entitled) {
      return res.status(403).json({
        error: `Add-on '${meta.entitlementKey}' is not active on this workspace`,
        code: "ADDON_REQUIRED",
        key: meta.entitlementKey,
      });
    }

    const result = await IntegrationHubService.disconnectConnector(
      tenantId,
      connector,
      req.user?.userId
    );

    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to disconnect connector" });
  }
});

/**
 * POST /api/integrations/:connector/sync
 * Initiate a bounded, idempotent sync job
 */
integrationRouter.post("/:connector/sync", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const connector = req.params.connector as ConnectorType;
    if (!SUPPORTED_CONNECTORS[connector]) {
      return res.status(404).json({ error: `Unsupported connector: ${connector}` });
    }

    const meta = SUPPORTED_CONNECTORS[connector];
    const isSuper = req.user?.roles?.includes("super_admin") || false;
    const check = await checkTenantEntitlement(tenantId, meta.entitlementKey, isSuper);
    if (!check.entitled) {
      return res.status(403).json({
        error: `Add-on '${meta.entitlementKey}' is not active on this workspace`,
        code: "ADDON_REQUIRED",
        key: meta.entitlementKey,
      });
    }

    const idempotencyKey = (req.headers["x-idempotency-key"] as string) || req.body?.idempotencyKey;
    const job = await IntegrationHubService.initiateSyncJob(tenantId, connector, idempotencyKey);

    return res.json({ success: true, job });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message || "Failed to initiate sync job" });
  }
});

/**
 * GET /api/integrations/:connector/jobs
 * Get sync jobs history
 */
integrationRouter.get("/:connector/jobs", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const connector = req.params.connector as ConnectorType;
    const jobs = IntegrationHubService.getTenantSyncJobs(tenantId, connector);

    return res.json({ success: true, jobs });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch sync jobs" });
  }
});
