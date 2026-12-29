import { Router, Request, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { prisma } from "../prisma";
import {
  getShopifyStores,
  saveShopifyStore,
  deleteShopifyStore,
  testShopifyConnection,
  syncShopifyProducts,
  syncShopifyStock,
  syncShopifyOrders,
  syncShopifyCustomers,
  getShopifyLocations,
  getShopifyDashboardData,
  getShopifyLogs,
  clearShopifyLogs,
  addShopifyLog,
} from "../services/shopify-sync.service";
import {
  CommerceWebhookError,
  CommerceWebhookService,
} from "../services/commerce-webhook.service";
import { SsrfGuardError } from "../services/security/ssrf-guard.service";

import { requireEntitlement } from "../middleware/entitlements";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireFinanceOrOpsGuard } from "../middleware/domain-rbac.middleware";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

export const shopifyRouter = Router();

function extractHeader(req: Request, name: string): string {
  const val = req.headers[name.toLowerCase()];
  if (Array.isArray(val)) return String(val[0] || "").trim();
  return typeof val === "string" ? val.trim() : "";
}

function extractRawBody(req: Request): Buffer {
  if (Buffer.isBuffer((req as any).rawBody)) {
    return (req as any).rawBody;
  }
  if (Buffer.isBuffer(req.body)) {
    return req.body;
  }
  return Buffer.from(
    typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {}),
    "utf8"
  );
}

function resolveWebhookTenantId(req: Request): string {
  const candidate = String(
    req.query.tenantId ||
      extractHeader(req, "x-tenant-id") ||
      (req as AuthRequest).user?.tenantId ||
      ""
  ).trim();
  if (!candidate || candidate === "default") {
    return "";
  }
  return candidate;
}

function normalizeDomainForMatch(domain: string): string {
  return (domain || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "");
}

async function resolveShopifyWebhookSecret(
  tenantId: string,
  storeId?: string,
  shopDomain?: string
): Promise<{ secret: string; storeDomain?: string }> {
  const stores = await getShopifyStores(tenantId);
  const extractStoreSecret = (store: any): string =>
    String(store?.shared_secret || store?.webhook_secret || store?.webhookSecret || "").trim();

  if (storeId) {
    const byId = stores.find((s) => s.id === storeId);
    return {
      secret: byId ? extractStoreSecret(byId) : "",
      storeDomain: byId?.shop_domain,
    };
  }

  const normalizedDomain = normalizeDomainForMatch(shopDomain || "");
  if (normalizedDomain) {
    const byDomain = stores.find(
      (s) => normalizeDomainForMatch(s.shop_domain) === normalizedDomain
    );
    if (byDomain) {
      const secret = extractStoreSecret(byDomain);
      if (secret) {
        return { secret, storeDomain: byDomain.shop_domain };
      }
    }
  }

  const configuredStore = stores.find((s) => extractStoreSecret(s).length > 0);
  if (configuredStore) {
    return {
      secret: extractStoreSecret(configuredStore),
      storeDomain: configuredStore.shop_domain,
    };
  }

  return {
    secret: (process.env.SHOPIFY_WEBHOOK_SECRET || "").trim(),
    storeDomain: normalizedDomain || undefined,
  };
}

// -------------------------------------------------------------
// INBOUND SHOPIFY WEBHOOK (HMAC-SHA256 verified, unauthenticated ingress)
// Mounted BEFORE requireAuth so external Shopify servers can deliver
// cryptographically signed Base64 HMAC-SHA256 webhooks directly.
// -------------------------------------------------------------
shopifyRouter.post("/webhooks/orders", async (req: Request, res: Response) => {
  try {
    const tenantId = resolveWebhookTenantId(req);
    if (!tenantId) {
      return res.status(400).json({
        ok: false,
        error: "Webhook request is missing tenantId routing context.",
        code: "MISSING_TENANT_ROUTING",
      });
    }

    const signatureHeader = extractHeader(req, "x-shopify-hmac-sha256");
    const deliveryId =
      extractHeader(req, "x-shopify-webhook-id") ||
      extractHeader(req, "x-shopify-event-id") ||
      extractHeader(req, "x-shopify-triggered-at");
    const topic = extractHeader(req, "x-shopify-topic") || "orders/create";
    const shopDomainHeader = extractHeader(req, "x-shopify-shop-domain");
    const storeId =
      typeof req.query.storeId === "string" && req.query.storeId.trim()
        ? req.query.storeId.trim()
        : undefined;

    const rawBody = extractRawBody(req);
    const parsedPayload =
      req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)
        ? (req.body as Record<string, unknown>)
        : undefined;

    const { secret, storeDomain } = await resolveShopifyWebhookSecret(
      tenantId,
      storeId,
      shopDomainHeader
    );

    const result = await CommerceWebhookService.ingestWebhookEvent({
      provider: "shopify",
      tenantId,
      deliveryId,
      topic,
      rawBody,
      signatureHeader,
      webhookSecret: secret,
      payload: parsedPayload,
      storeDomain: shopDomainHeader || storeDomain,
    });

    addShopifyLog(
      tenantId,
      "webhook.orders",
      result.duplicate ? "info" : "success",
      result.duplicate
        ? `Deduplicated replayed Shopify webhook (${result.deliveryId})`
        : `Accepted signed Shopify webhook ${result.topic} (${result.event.orderNumber || result.event.externalId || result.deliveryId})`,
      {
        deliveryId: result.deliveryId,
        topic: result.topic,
        duplicate: result.duplicate,
        externalId: result.event.externalId,
      }
    );

    return res.status(200).json({ ok: true, ...result });
  } catch (err: any) {
    if (err instanceof CommerceWebhookError) {
      return res.status(err.statusCode).json({
        ok: false,
        error: err.message,
        code: err.code,
      });
    }
    return res.status(500).json({
      ok: false,
      error: err?.message || "Failed to process Shopify webhook",
    });
  }
});

// Enforce authentication, tenant context, role guard, and Shopify Sync entitlement
shopifyRouter.use(requireAuth, resolveTenantContext, requireFinanceOrOpsGuard(), requireEntitlement("shopify-sync"));

function getTenantId(req: AuthRequest, res: Response): string | null {
  const tenantId = req.user?.tenantId;
  if (!tenantId || tenantId === "default") {
    res.status(403).json({ ok: false, error: "Forbidden: Valid workspace context is required." });
    return null;
  }
  return tenantId;
}

// GET /api/shopify/dashboard
shopifyRouter.get("/dashboard", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const data = await getShopifyDashboardData(tenantId);
    res.json({ ok: true, ...data });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message || "Failed to load dashboard data" });
  }
});

// GET /api/shopify/stores
shopifyRouter.get("/stores", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const stores = await getShopifyStores(tenantId);
    const warehouses = await prisma.warehouse.findMany({ where: { tenantId } , take: resolveSafeTake(req), skip: resolveSafeSkip(req, resolveSafeTake(req)) });
    res.json({ ok: true, stores, warehouses });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message || "Failed to load stores" });
  }
});

// POST /api/shopify/stores
shopifyRouter.post("/stores", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;

    const rawDomain =
      req.body?.shop_domain ??
      req.body?.shopDomain ??
      req.body?.store_url ??
      req.body?.storeUrl;

    let normalizedBody: Record<string, any> = { ...(req.body || {}) };
    if (!req.body?.id || rawDomain !== undefined) {
      const validated = await CommerceWebhookService.validateStoreUrl(
        String(rawDomain ?? ""),
        { provider: "shopify" }
      );
      normalizedBody.shop_domain = validated.normalizedDomain;
    }

    if (
      normalizedBody.shared_secret === undefined &&
      (normalizedBody.webhook_secret !== undefined || normalizedBody.webhookSecret !== undefined)
    ) {
      normalizedBody.shared_secret = String(
        normalizedBody.webhook_secret ?? normalizedBody.webhookSecret ?? ""
      ).trim();
    }

    const store = await saveShopifyStore(tenantId, normalizedBody);
    res.json({ ok: true, store, message: "Shopify store saved successfully" });
  } catch (err: any) {
    if (err instanceof SsrfGuardError) {
      return res.status(err.statusCode).json({
        ok: false,
        error: err.message,
        code: err.code,
      });
    }
    res.status(500).json({ ok: false, error: err.message || "Failed to save store" });
  }
});

// DELETE /api/shopify/stores/:id
shopifyRouter.delete("/stores/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    await deleteShopifyStore(tenantId, req.params.id);
    res.json({ ok: true, message: "Store disconnected successfully" });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message || "Failed to delete store" });
  }
});

// POST /api/shopify/test-connection
shopifyRouter.post("/test-connection", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const rawDomain =
      req.body?.shop_domain ??
      req.body?.shopDomain ??
      req.body?.store_url ??
      req.body?.storeUrl;
    let payload = req.body;
    if (rawDomain !== undefined) {
      const validated = await CommerceWebhookService.validateStoreUrl(String(rawDomain ?? ""), {
        provider: "shopify",
      });
      payload = { ...(req.body || {}), shop_domain: validated.normalizedDomain };
    }
    const result = await testShopifyConnection(tenantId, payload);
    res.json(result);
  } catch (err: any) {
    if (err instanceof SsrfGuardError) {
      return res.status(err.statusCode).json({
        ok: false,
        error: err.message,
        code: err.code,
      });
    }
    res.status(500).json({ ok: false, error: err.message || "Connection test failed" });
  }
});

// POST /api/shopify/sync/products
shopifyRouter.post("/sync/products", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const storeId = req.body?.store_id;
    const mode = req.body?.mode || "pull";
    const result = await syncShopifyProducts(tenantId, storeId, mode);
    res.json(result);
  } catch (err: any) {
    if (err instanceof SsrfGuardError) {
      return res.status(err.statusCode).json({ ok: false, error: err.message, code: err.code });
    }
    res.status(500).json({ ok: false, error: err.message || "Product sync failed" });
  }
});

// POST /api/shopify/sync/stock
shopifyRouter.post("/sync/stock", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const storeId = req.body?.store_id;
    const result = await syncShopifyStock(tenantId, storeId);
    res.json(result);
  } catch (err: any) {
    if (err instanceof SsrfGuardError) {
      return res.status(err.statusCode).json({ ok: false, error: err.message, code: err.code });
    }
    res.status(500).json({ ok: false, error: err.message || "Stock sync failed" });
  }
});

// POST /api/shopify/sync/orders
shopifyRouter.post("/sync/orders", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const storeId = req.body?.store_id;
    const result = await syncShopifyOrders(tenantId, storeId);
    res.json(result);
  } catch (err: any) {
    if (err instanceof SsrfGuardError) {
      return res.status(err.statusCode).json({ ok: false, error: err.message, code: err.code });
    }
    res.status(500).json({ ok: false, error: err.message || "Order sync failed" });
  }
});

// POST /api/shopify/sync/customers
shopifyRouter.post("/sync/customers", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const storeId = req.body?.store_id;
    const result = await syncShopifyCustomers(tenantId, storeId);
    res.json(result);
  } catch (err: any) {
    if (err instanceof SsrfGuardError) {
      return res.status(err.statusCode).json({ ok: false, error: err.message, code: err.code });
    }
    res.status(500).json({ ok: false, error: err.message || "Customer sync failed" });
  }
});

// GET /api/shopify/locations
shopifyRouter.get("/locations", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const storeId = req.query.store_id as string;
    const result = await getShopifyLocations(tenantId, storeId);
    res.json(result);
  } catch (err: any) {
    if (err instanceof SsrfGuardError) {
      return res.status(err.statusCode).json({ ok: false, error: err.message, code: err.code });
    }
    res.status(500).json({ ok: false, error: err.message || "Failed to load locations" });
  }
});

// GET /api/shopify/logs
shopifyRouter.get("/logs", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const logs = getShopifyLogs(tenantId);
    res.json({ ok: true, logs });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message || "Failed to load logs" });
  }
});

// POST /api/shopify/logs/clear
shopifyRouter.post("/logs/clear", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    clearShopifyLogs(tenantId);
    res.json({ ok: true, message: "Logs cleared" });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message || "Failed to clear logs" });
  }
});

// GET /api/shopify/webhooks/logs
shopifyRouter.get("/webhooks/logs", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const rawLimit = typeof req.query.limit === "string" ? Number(req.query.limit) : undefined;
    const logs = await CommerceWebhookService.listDeliveryLogs(tenantId, "shopify", rawLimit);
    res.json({ ok: true, provider: "shopify", count: logs.length, logs });
  } catch (err: any) {
    if (err instanceof CommerceWebhookError) {
      return res.status(err.statusCode).json({ ok: false, error: err.message, code: err.code });
    }
    res.status(500).json({ ok: false, error: err.message || "Failed to load webhook delivery logs" });
  }
});
