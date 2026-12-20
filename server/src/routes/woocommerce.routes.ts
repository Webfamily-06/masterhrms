import { Router, Request, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import {
  getWooCommerceSettings,
  saveWooCommerceSettings,
  testWooCommerceConnection,
  syncWooCommerceProducts,
  autoLinkProductsBySku,
  syncWooCommerceStock,
  syncWooCommerceOrders,
  getWooLogs,
  clearWooLogs,
  addWooLog,
  SYNC_OPTIONS_META,
} from "../services/woocommerce-sync.service";
import {
  CommerceWebhookError,
  CommerceWebhookService,
} from "../services/commerce-webhook.service";
import { SsrfGuardError } from "../services/security/ssrf-guard.service";
import { prisma } from "../prisma";
import { requireEntitlement } from "../middleware/entitlements";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireTenantAdmin } from "../lib/super-audit";

export const woocommerceRouter = Router();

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

async function resolveWooCommerceWebhookSecret(
  tenantId: string
): Promise<{ secret: string; storeDomain?: string }> {
  let rawSaved: Record<string, any> | null = null;
  try {
    const pageSlug = "tenant-" + tenantId + "-woocommerce-settings";
    const page = await prisma.cmsPage.findUnique({ where: { slug: pageSlug } });
    if (page && page.content && typeof page.content === "object") {
      rawSaved = page.content as Record<string, any>;
    }
  } catch {
    rawSaved = null;
  }

  let settings: Awaited<ReturnType<typeof getWooCommerceSettings>> | null = null;
  try {
    settings = await getWooCommerceSettings(tenantId);
  } catch {
    settings = null;
  }

  const secret = String(
    rawSaved?.webhook_secret ||
      rawSaved?.webhookSecret ||
      settings?.sync_options?.webhook_secret ||
      settings?.sync_options?.webhookSecret ||
      settings?.consumer_secret ||
      process.env.WOOCOMMERCE_WEBHOOK_SECRET ||
      ""
  ).trim();

  const storeDomain = String(rawSaved?.store_url || settings?.store_url || "").trim() || undefined;
  return { secret, storeDomain };
}

// -------------------------------------------------------------
// INBOUND WOOCOMMERCE WEBHOOK (HMAC-SHA256 verified, unauthenticated ingress)
// Mounted BEFORE requireAuth so external WooCommerce servers can deliver
// cryptographically signed Base64 HMAC-SHA256 webhooks directly.
// -------------------------------------------------------------
woocommerceRouter.post("/webhooks/orders", async (req: Request, res: Response) => {
  try {
    const tenantId = resolveWebhookTenantId(req);
    if (!tenantId) {
      return res.status(400).json({
        ok: false,
        error: "Webhook request is missing tenantId routing context.",
        code: "MISSING_TENANT_ROUTING",
      });
    }

    const signatureHeader = extractHeader(req, "x-wc-webhook-signature");
    const deliveryId =
      extractHeader(req, "x-wc-webhook-delivery-id") ||
      extractHeader(req, "x-wc-webhook-id");
    const topic = extractHeader(req, "x-wc-webhook-topic") || "order.created";
    const sourceHeader = extractHeader(req, "x-wc-webhook-source");

    const rawBody = extractRawBody(req);
    const parsedPayload =
      req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)
        ? (req.body as Record<string, unknown>)
        : undefined;

    const { secret, storeDomain } = await resolveWooCommerceWebhookSecret(tenantId);

    const result = await CommerceWebhookService.ingestWebhookEvent({
      provider: "woocommerce",
      tenantId,
      deliveryId,
      topic,
      rawBody,
      signatureHeader,
      webhookSecret: secret,
      payload: parsedPayload,
      storeDomain: sourceHeader || storeDomain,
    });

    addWooLog(
      tenantId,
      "webhook.orders",
      result.duplicate ? "info" : "success",
      result.duplicate
        ? `Deduplicated replayed WooCommerce webhook (${result.deliveryId})`
        : `Accepted signed WooCommerce webhook ${result.topic} (${result.event.orderNumber || result.event.externalId || result.deliveryId})`,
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
      error: err?.message || "Failed to process WooCommerce webhook",
    });
  }
});

// Enforce authentication, tenant context, and WooCommerce Sync entitlement
woocommerceRouter.use(requireAuth, resolveTenantContext, requireEntitlement("woocommerce-sync"));

// Helper to get active tenantId
function getTenantId(req: AuthRequest, res: Response): string | null {
  const tenantId = req.user?.tenantId;
  if (!tenantId || tenantId === "default") {
    res.status(403).json({ ok: false, error: "Forbidden: Valid workspace context is required." });
    return null;
  }
  return tenantId;
}

// GET /api/woocommerce/settings
woocommerceRouter.get("/settings", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const settings = await getWooCommerceSettings(tenantId);
    res.json({
      settings,
      sync_options: settings.sync_options || {},
      sync_options_meta: SYNC_OPTIONS_META,
      ok: true,
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/woocommerce/settings
woocommerceRouter.post("/settings", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;

    const payload: Record<string, any> = { ...(req.body || {}) };
    const hasStoreUrl =
      payload.store_url !== undefined || payload.storeUrl !== undefined;

    if (hasStoreUrl) {
      const rawStoreUrl =
        payload.store_url !== undefined ? payload.store_url : payload.storeUrl;
      const validated = await CommerceWebhookService.validateStoreUrl(
        String(rawStoreUrl ?? ""),
        { provider: "woocommerce" }
      );
      payload.store_url = validated.normalizedUrl;
      delete payload.storeUrl;
    }

    if (payload.webhookSecret !== undefined && payload.webhook_secret === undefined) {
      payload.webhook_secret = String(payload.webhookSecret).trim();
      delete payload.webhookSecret;
    }

    const updated = await saveWooCommerceSettings(tenantId, payload);
    res.json({
      ok: true,
      message: "WooCommerce settings successfully updated",
      settings: updated,
    });
  } catch (err: any) {
    if (err instanceof SsrfGuardError) {
      return res.status(err.statusCode).json({
        ok: false,
        error: err.message,
        code: err.code,
      });
    }
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/woocommerce/test-connection
woocommerceRouter.post("/test-connection", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;

    const payload: Record<string, any> = { ...(req.body || {}) };
    const hasStoreUrl =
      payload.store_url !== undefined || payload.storeUrl !== undefined;

    if (hasStoreUrl) {
      const rawStoreUrl =
        payload.store_url !== undefined ? payload.store_url : payload.storeUrl;
      const validated = await CommerceWebhookService.validateStoreUrl(
        String(rawStoreUrl ?? ""),
        { provider: "woocommerce" }
      );
      payload.store_url = validated.normalizedUrl;
      delete payload.storeUrl;
    } else {
      const saved = await getWooCommerceSettings(tenantId);
      if (saved.store_url) {
        await CommerceWebhookService.validateStoreUrl(saved.store_url, {
          provider: "woocommerce",
        });
      }
    }

    const result = await testWooCommerceConnection(tenantId, payload);
    res.json(result);
  } catch (err: any) {
    if (err instanceof SsrfGuardError) {
      return res.status(err.statusCode).json({
        ok: false,
        error: err.message,
        code: err.code,
      });
    }
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/woocommerce/status
woocommerceRouter.get("/status", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const settings = await getWooCommerceSettings(tenantId);

    const [totalProducts, wooProducts, totalOrders] = await Promise.all([
      prisma.product.count({ where: { tenantId } }),
      prisma.product.count({
        where: { tenantId, sku: { startsWith: "WC-" } },
      }),
      prisma.sale.count({
        where: { tenantId, invoiceNo: { startsWith: "SO_WOO_" } },
      }),
    ]);

    const unsyncedCount = Math.max(0, totalProducts - wooProducts);

    res.json({
      ok: true,
      connectionOk: settings.last_connection_status === "connected",
      status: settings.last_connection_status,
      totalProducts,
      syncedProducts: wooProducts,
      unsyncedCount,
      totalOrders,
      lastSyncAt: settings.last_sync_at,
      settings: {
        store_url: settings.store_url,
        consumer_key: settings.consumer_key,
        wp_username: settings.wp_username,
      },
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/woocommerce/unsynced-count
woocommerceRouter.get("/unsynced-count", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const total = await prisma.product.count({ where: { tenantId } });
    const synced = await prisma.product.count({
      where: { tenantId, sku: { startsWith: "WC-" } },
    });
    res.json({ total, unsynced: Math.max(0, total - synced) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/woocommerce/sync/products
woocommerceRouter.post("/sync/products", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const mode = req.body?.mode || "pull";
    const result = await syncWooCommerceProducts(tenantId, mode);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/woocommerce/products/auto-link
woocommerceRouter.post("/products/auto-link", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const result = await autoLinkProductsBySku(tenantId);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/woocommerce/sync/stock
woocommerceRouter.post("/sync/stock", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const result = await syncWooCommerceStock(tenantId);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/woocommerce/stock-metrics
woocommerceRouter.get("/stock-metrics", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const settings = await getWooCommerceSettings(tenantId);

    const inStock = await prisma.productWarehouse.count({
      where: { product: { tenantId }, quantity: { gt: 0 } },
    });
    const outStock = await prisma.productWarehouse.count({
      where: { product: { tenantId }, quantity: { lte: 0 } },
    });

    res.json({
      in_stock: inStock,
      out_stock: outStock,
      last_sync: settings.last_sync_at,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/woocommerce/sync/orders
woocommerceRouter.post("/sync/orders", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const result = await syncWooCommerceOrders(tenantId);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/woocommerce/orders
woocommerceRouter.get("/orders", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const sales = await prisma.sale.findMany({
      where: { tenantId, invoiceNo: { startsWith: "SO_WOO_" } },
      include: { customer: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    res.json({
      ok: true,
      orders: sales.map((s) => ({
        id: s.id,
        number: s.invoiceNo.replace("SO_WOO_", ""),
        reference: s.invoiceNo,
        customer_name: s.customerName || s.customer?.name || "WooCommerce Client",
        total: s.total,
        status: s.paymentStatus || "PAID",
        date: s.createdAt,
      })),
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/woocommerce/logs (Tenant Admin only, tenant-scoped)
woocommerceRouter.get("/logs", requireAuth, resolveTenantContext, requireTenantAdmin, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  res.json({ ok: true, logs: getWooLogs(tenantId) });
});

// DELETE /api/woocommerce/logs (Tenant Admin only, tenant-scoped)
woocommerceRouter.delete("/logs", requireAuth, resolveTenantContext, requireTenantAdmin, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;
  clearWooLogs(tenantId);
  res.json({ ok: true, message: "WooCommerce logs cleared" });
});

// POST /api/woocommerce/reset-sync (Tenant Admin only, tenant-scoped)
woocommerceRouter.post("/reset-sync", requireAuth, resolveTenantContext, requireTenantAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    await saveWooCommerceSettings(tenantId, {
      last_sync_at: null,
      last_connection_status: "unknown",
      last_connection_message: null,
    });
    res.json({ ok: true, message: "WooCommerce sync cache and status reset" });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/woocommerce/webhooks/logs
woocommerceRouter.get("/webhooks/logs", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;
    const rawLimit = typeof req.query.limit === "string" ? Number(req.query.limit) : undefined;
    const logs = await CommerceWebhookService.listDeliveryLogs(tenantId, "woocommerce", rawLimit);
    res.json({ ok: true, provider: "woocommerce", count: logs.length, logs });
  } catch (err: any) {
    if (err instanceof CommerceWebhookError) {
      return res.status(err.statusCode).json({ ok: false, error: err.message, code: err.code });
    }
    res.status(500).json({ ok: false, error: err.message || "Failed to load webhook delivery logs" });
  }
});
