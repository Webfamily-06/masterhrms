"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.woocommerceRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const woocommerce_sync_service_1 = require("../services/woocommerce-sync.service");
const commerce_webhook_service_1 = require("../services/commerce-webhook.service");
const ssrf_guard_service_1 = require("../services/security/ssrf-guard.service");
const prisma_1 = require("../prisma");
const entitlements_1 = require("../middleware/entitlements");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const super_audit_1 = require("../lib/super-audit");
exports.woocommerceRouter = (0, express_1.Router)();
function extractHeader(req, name) {
    const val = req.headers[name.toLowerCase()];
    if (Array.isArray(val))
        return String(val[0] || "").trim();
    return typeof val === "string" ? val.trim() : "";
}
function extractRawBody(req) {
    if (Buffer.isBuffer(req.rawBody)) {
        return req.rawBody;
    }
    if (Buffer.isBuffer(req.body)) {
        return req.body;
    }
    return Buffer.from(typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {}), "utf8");
}
function resolveWebhookTenantId(req) {
    const candidate = String(req.query.tenantId ||
        extractHeader(req, "x-tenant-id") ||
        req.user?.tenantId ||
        "").trim();
    if (!candidate || candidate === "default") {
        return "";
    }
    return candidate;
}
async function resolveWooCommerceWebhookSecret(tenantId) {
    let rawSaved = null;
    try {
        const pageSlug = "tenant-" + tenantId + "-woocommerce-settings";
        const page = await prisma_1.prisma.cmsPage.findUnique({ where: { slug: pageSlug } });
        if (page && page.content && typeof page.content === "object") {
            rawSaved = page.content;
        }
    }
    catch {
        rawSaved = null;
    }
    let settings = null;
    try {
        settings = await (0, woocommerce_sync_service_1.getWooCommerceSettings)(tenantId);
    }
    catch {
        settings = null;
    }
    const secret = String(rawSaved?.webhook_secret ||
        rawSaved?.webhookSecret ||
        settings?.sync_options?.webhook_secret ||
        settings?.sync_options?.webhookSecret ||
        settings?.consumer_secret ||
        process.env.WOOCOMMERCE_WEBHOOK_SECRET ||
        "").trim();
    const storeDomain = String(rawSaved?.store_url || settings?.store_url || "").trim() || undefined;
    return { secret, storeDomain };
}
// -------------------------------------------------------------
// INBOUND WOOCOMMERCE WEBHOOK (HMAC-SHA256 verified, unauthenticated ingress)
// Mounted BEFORE requireAuth so external WooCommerce servers can deliver
// cryptographically signed Base64 HMAC-SHA256 webhooks directly.
// -------------------------------------------------------------
exports.woocommerceRouter.post("/webhooks/orders", async (req, res) => {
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
        const deliveryId = extractHeader(req, "x-wc-webhook-delivery-id") ||
            extractHeader(req, "x-wc-webhook-id");
        const topic = extractHeader(req, "x-wc-webhook-topic") || "order.created";
        const sourceHeader = extractHeader(req, "x-wc-webhook-source");
        const rawBody = extractRawBody(req);
        const parsedPayload = req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)
            ? req.body
            : undefined;
        const { secret, storeDomain } = await resolveWooCommerceWebhookSecret(tenantId);
        const result = await commerce_webhook_service_1.CommerceWebhookService.ingestWebhookEvent({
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
        (0, woocommerce_sync_service_1.addWooLog)(tenantId, "webhook.orders", result.duplicate ? "info" : "success", result.duplicate
            ? `Deduplicated replayed WooCommerce webhook (${result.deliveryId})`
            : `Accepted signed WooCommerce webhook ${result.topic} (${result.event.orderNumber || result.event.externalId || result.deliveryId})`, {
            deliveryId: result.deliveryId,
            topic: result.topic,
            duplicate: result.duplicate,
            externalId: result.event.externalId,
        });
        return res.status(200).json({ ok: true, ...result });
    }
    catch (err) {
        if (err instanceof commerce_webhook_service_1.CommerceWebhookError) {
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
exports.woocommerceRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireEntitlement)("woocommerce-sync"));
// Helper to get active tenantId
function getTenantId(req, res) {
    const tenantId = req.user?.tenantId;
    if (!tenantId || tenantId === "default") {
        res.status(403).json({ ok: false, error: "Forbidden: Valid workspace context is required." });
        return null;
    }
    return tenantId;
}
// GET /api/woocommerce/settings
exports.woocommerceRouter.get("/settings", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const settings = await (0, woocommerce_sync_service_1.getWooCommerceSettings)(tenantId);
        res.json({
            settings,
            sync_options: settings.sync_options || {},
            sync_options_meta: woocommerce_sync_service_1.SYNC_OPTIONS_META,
            ok: true,
        });
    }
    catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});
// POST /api/woocommerce/settings
exports.woocommerceRouter.post("/settings", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const payload = { ...(req.body || {}) };
        const hasStoreUrl = payload.store_url !== undefined || payload.storeUrl !== undefined;
        if (hasStoreUrl) {
            const rawStoreUrl = payload.store_url !== undefined ? payload.store_url : payload.storeUrl;
            const validated = await commerce_webhook_service_1.CommerceWebhookService.validateStoreUrl(String(rawStoreUrl ?? ""), { provider: "woocommerce" });
            payload.store_url = validated.normalizedUrl;
            delete payload.storeUrl;
        }
        if (payload.webhookSecret !== undefined && payload.webhook_secret === undefined) {
            payload.webhook_secret = String(payload.webhookSecret).trim();
            delete payload.webhookSecret;
        }
        const updated = await (0, woocommerce_sync_service_1.saveWooCommerceSettings)(tenantId, payload);
        res.json({
            ok: true,
            message: "WooCommerce settings successfully updated",
            settings: updated,
        });
    }
    catch (err) {
        if (err instanceof ssrf_guard_service_1.SsrfGuardError) {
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
exports.woocommerceRouter.post("/test-connection", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const payload = { ...(req.body || {}) };
        const hasStoreUrl = payload.store_url !== undefined || payload.storeUrl !== undefined;
        if (hasStoreUrl) {
            const rawStoreUrl = payload.store_url !== undefined ? payload.store_url : payload.storeUrl;
            const validated = await commerce_webhook_service_1.CommerceWebhookService.validateStoreUrl(String(rawStoreUrl ?? ""), { provider: "woocommerce" });
            payload.store_url = validated.normalizedUrl;
            delete payload.storeUrl;
        }
        else {
            const saved = await (0, woocommerce_sync_service_1.getWooCommerceSettings)(tenantId);
            if (saved.store_url) {
                await commerce_webhook_service_1.CommerceWebhookService.validateStoreUrl(saved.store_url, {
                    provider: "woocommerce",
                });
            }
        }
        const result = await (0, woocommerce_sync_service_1.testWooCommerceConnection)(tenantId, payload);
        res.json(result);
    }
    catch (err) {
        if (err instanceof ssrf_guard_service_1.SsrfGuardError) {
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
exports.woocommerceRouter.get("/status", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const settings = await (0, woocommerce_sync_service_1.getWooCommerceSettings)(tenantId);
        const [totalProducts, wooProducts, totalOrders] = await Promise.all([
            prisma_1.prisma.product.count({ where: { tenantId } }),
            prisma_1.prisma.product.count({
                where: { tenantId, sku: { startsWith: "WC-" } },
            }),
            prisma_1.prisma.sale.count({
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
    }
    catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});
// GET /api/woocommerce/unsynced-count
exports.woocommerceRouter.get("/unsynced-count", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const total = await prisma_1.prisma.product.count({ where: { tenantId } });
        const synced = await prisma_1.prisma.product.count({
            where: { tenantId, sku: { startsWith: "WC-" } },
        });
        res.json({ total, unsynced: Math.max(0, total - synced) });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// POST /api/woocommerce/sync/products
exports.woocommerceRouter.post("/sync/products", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const mode = req.body?.mode || "pull";
        const result = await (0, woocommerce_sync_service_1.syncWooCommerceProducts)(tenantId, mode);
        res.json(result);
    }
    catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});
// POST /api/woocommerce/products/auto-link
exports.woocommerceRouter.post("/products/auto-link", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const result = await (0, woocommerce_sync_service_1.autoLinkProductsBySku)(tenantId);
        res.json(result);
    }
    catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});
// POST /api/woocommerce/sync/stock
exports.woocommerceRouter.post("/sync/stock", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const result = await (0, woocommerce_sync_service_1.syncWooCommerceStock)(tenantId);
        res.json(result);
    }
    catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});
// GET /api/woocommerce/stock-metrics
exports.woocommerceRouter.get("/stock-metrics", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const settings = await (0, woocommerce_sync_service_1.getWooCommerceSettings)(tenantId);
        const inStock = await prisma_1.prisma.productWarehouse.count({
            where: { product: { tenantId }, quantity: { gt: 0 } },
        });
        const outStock = await prisma_1.prisma.productWarehouse.count({
            where: { product: { tenantId }, quantity: { lte: 0 } },
        });
        res.json({
            in_stock: inStock,
            out_stock: outStock,
            last_sync: settings.last_sync_at,
        });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// POST /api/woocommerce/sync/orders
exports.woocommerceRouter.post("/sync/orders", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const result = await (0, woocommerce_sync_service_1.syncWooCommerceOrders)(tenantId);
        res.json(result);
    }
    catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});
// GET /api/woocommerce/orders
exports.woocommerceRouter.get("/orders", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const sales = await prisma_1.prisma.sale.findMany({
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
    }
    catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});
// GET /api/woocommerce/logs (Tenant Admin only, tenant-scoped)
exports.woocommerceRouter.get("/logs", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, super_audit_1.requireTenantAdmin, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    res.json({ ok: true, logs: (0, woocommerce_sync_service_1.getWooLogs)(tenantId) });
});
// DELETE /api/woocommerce/logs (Tenant Admin only, tenant-scoped)
exports.woocommerceRouter.delete("/logs", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, super_audit_1.requireTenantAdmin, async (req, res) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId)
        return;
    (0, woocommerce_sync_service_1.clearWooLogs)(tenantId);
    res.json({ ok: true, message: "WooCommerce logs cleared" });
});
// POST /api/woocommerce/reset-sync (Tenant Admin only, tenant-scoped)
exports.woocommerceRouter.post("/reset-sync", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        await (0, woocommerce_sync_service_1.saveWooCommerceSettings)(tenantId, {
            last_sync_at: null,
            last_connection_status: "unknown",
            last_connection_message: null,
        });
        res.json({ ok: true, message: "WooCommerce sync cache and status reset" });
    }
    catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});
// GET /api/woocommerce/webhooks/logs
exports.woocommerceRouter.get("/webhooks/logs", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const rawLimit = typeof req.query.limit === "string" ? Number(req.query.limit) : undefined;
        const logs = await commerce_webhook_service_1.CommerceWebhookService.listDeliveryLogs(tenantId, "woocommerce", rawLimit);
        res.json({ ok: true, provider: "woocommerce", count: logs.length, logs });
    }
    catch (err) {
        if (err instanceof commerce_webhook_service_1.CommerceWebhookError) {
            return res.status(err.statusCode).json({ ok: false, error: err.message, code: err.code });
        }
        res.status(500).json({ ok: false, error: err.message || "Failed to load webhook delivery logs" });
    }
});
