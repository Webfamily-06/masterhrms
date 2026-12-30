"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shopifyRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const prisma_1 = require("../prisma");
const shopify_sync_service_1 = require("../services/shopify-sync.service");
const commerce_webhook_service_1 = require("../services/commerce-webhook.service");
const ssrf_guard_service_1 = require("../services/security/ssrf-guard.service");
const entitlements_1 = require("../middleware/entitlements");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const domain_rbac_middleware_1 = require("../middleware/domain-rbac.middleware");
const pagination_1 = require("../lib/pagination");
exports.shopifyRouter = (0, express_1.Router)();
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
function normalizeDomainForMatch(domain) {
    return (domain || "")
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//i, "")
        .replace(/\/.*$/, "");
}
async function resolveShopifyWebhookSecret(tenantId, storeId, shopDomain) {
    const stores = await (0, shopify_sync_service_1.getShopifyStores)(tenantId);
    const extractStoreSecret = (store) => String(store?.shared_secret || store?.webhook_secret || store?.webhookSecret || "").trim();
    if (storeId) {
        const byId = stores.find((s) => s.id === storeId);
        return {
            secret: byId ? extractStoreSecret(byId) : "",
            storeDomain: byId?.shop_domain,
        };
    }
    const normalizedDomain = normalizeDomainForMatch(shopDomain || "");
    if (normalizedDomain) {
        const byDomain = stores.find((s) => normalizeDomainForMatch(s.shop_domain) === normalizedDomain);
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
exports.shopifyRouter.post("/webhooks/orders", async (req, res) => {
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
        const deliveryId = extractHeader(req, "x-shopify-webhook-id") ||
            extractHeader(req, "x-shopify-event-id") ||
            extractHeader(req, "x-shopify-triggered-at");
        const topic = extractHeader(req, "x-shopify-topic") || "orders/create";
        const shopDomainHeader = extractHeader(req, "x-shopify-shop-domain");
        const storeId = typeof req.query.storeId === "string" && req.query.storeId.trim()
            ? req.query.storeId.trim()
            : undefined;
        const rawBody = extractRawBody(req);
        const parsedPayload = req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)
            ? req.body
            : undefined;
        const { secret, storeDomain } = await resolveShopifyWebhookSecret(tenantId, storeId, shopDomainHeader);
        const result = await commerce_webhook_service_1.CommerceWebhookService.ingestWebhookEvent({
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
        (0, shopify_sync_service_1.addShopifyLog)(tenantId, "webhook.orders", result.duplicate ? "info" : "success", result.duplicate
            ? `Deduplicated replayed Shopify webhook (${result.deliveryId})`
            : `Accepted signed Shopify webhook ${result.topic} (${result.event.orderNumber || result.event.externalId || result.deliveryId})`, {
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
            error: err?.message || "Failed to process Shopify webhook",
        });
    }
});
// Enforce authentication, tenant context, role guard, and Shopify Sync entitlement
exports.shopifyRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, domain_rbac_middleware_1.requireFinanceOrOpsGuard)(), (0, entitlements_1.requireEntitlement)("shopify-sync"));
function getTenantId(req, res) {
    const tenantId = req.user?.tenantId;
    if (!tenantId || tenantId === "default") {
        res.status(403).json({ ok: false, error: "Forbidden: Valid workspace context is required." });
        return null;
    }
    return tenantId;
}
// GET /api/shopify/dashboard
exports.shopifyRouter.get("/dashboard", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const data = await (0, shopify_sync_service_1.getShopifyDashboardData)(tenantId);
        res.json({ ok: true, ...data });
    }
    catch (err) {
        res.status(500).json({ ok: false, error: err.message || "Failed to load dashboard data" });
    }
});
// GET /api/shopify/stores
exports.shopifyRouter.get("/stores", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const stores = await (0, shopify_sync_service_1.getShopifyStores)(tenantId);
        const warehouses = await prisma_1.prisma.warehouse.findMany({ where: { tenantId }, take: (0, pagination_1.resolveSafeTake)(req), skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)) });
        res.json({ ok: true, stores, warehouses });
    }
    catch (err) {
        res.status(500).json({ ok: false, error: err.message || "Failed to load stores" });
    }
});
// POST /api/shopify/stores
exports.shopifyRouter.post("/stores", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const rawDomain = req.body?.shop_domain ??
            req.body?.shopDomain ??
            req.body?.store_url ??
            req.body?.storeUrl;
        let normalizedBody = { ...(req.body || {}) };
        if (!req.body?.id || rawDomain !== undefined) {
            const validated = await commerce_webhook_service_1.CommerceWebhookService.validateStoreUrl(String(rawDomain ?? ""), { provider: "shopify" });
            normalizedBody.shop_domain = validated.normalizedDomain;
        }
        if (normalizedBody.shared_secret === undefined &&
            (normalizedBody.webhook_secret !== undefined || normalizedBody.webhookSecret !== undefined)) {
            normalizedBody.shared_secret = String(normalizedBody.webhook_secret ?? normalizedBody.webhookSecret ?? "").trim();
        }
        const store = await (0, shopify_sync_service_1.saveShopifyStore)(tenantId, normalizedBody);
        res.json({ ok: true, store, message: "Shopify store saved successfully" });
    }
    catch (err) {
        if (err instanceof ssrf_guard_service_1.SsrfGuardError) {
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
exports.shopifyRouter.delete("/stores/:id", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        await (0, shopify_sync_service_1.deleteShopifyStore)(tenantId, req.params.id);
        res.json({ ok: true, message: "Store disconnected successfully" });
    }
    catch (err) {
        res.status(500).json({ ok: false, error: err.message || "Failed to delete store" });
    }
});
// POST /api/shopify/test-connection
exports.shopifyRouter.post("/test-connection", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const rawDomain = req.body?.shop_domain ??
            req.body?.shopDomain ??
            req.body?.store_url ??
            req.body?.storeUrl;
        let payload = req.body;
        if (rawDomain !== undefined) {
            const validated = await commerce_webhook_service_1.CommerceWebhookService.validateStoreUrl(String(rawDomain ?? ""), {
                provider: "shopify",
            });
            payload = { ...(req.body || {}), shop_domain: validated.normalizedDomain };
        }
        const result = await (0, shopify_sync_service_1.testShopifyConnection)(tenantId, payload);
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
        res.status(500).json({ ok: false, error: err.message || "Connection test failed" });
    }
});
// POST /api/shopify/sync/products
exports.shopifyRouter.post("/sync/products", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const storeId = req.body?.store_id;
        const mode = req.body?.mode || "pull";
        const result = await (0, shopify_sync_service_1.syncShopifyProducts)(tenantId, storeId, mode);
        res.json(result);
    }
    catch (err) {
        if (err instanceof ssrf_guard_service_1.SsrfGuardError) {
            return res.status(err.statusCode).json({ ok: false, error: err.message, code: err.code });
        }
        res.status(500).json({ ok: false, error: err.message || "Product sync failed" });
    }
});
// POST /api/shopify/sync/stock
exports.shopifyRouter.post("/sync/stock", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const storeId = req.body?.store_id;
        const result = await (0, shopify_sync_service_1.syncShopifyStock)(tenantId, storeId);
        res.json(result);
    }
    catch (err) {
        if (err instanceof ssrf_guard_service_1.SsrfGuardError) {
            return res.status(err.statusCode).json({ ok: false, error: err.message, code: err.code });
        }
        res.status(500).json({ ok: false, error: err.message || "Stock sync failed" });
    }
});
// POST /api/shopify/sync/orders
exports.shopifyRouter.post("/sync/orders", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const storeId = req.body?.store_id;
        const result = await (0, shopify_sync_service_1.syncShopifyOrders)(tenantId, storeId);
        res.json(result);
    }
    catch (err) {
        if (err instanceof ssrf_guard_service_1.SsrfGuardError) {
            return res.status(err.statusCode).json({ ok: false, error: err.message, code: err.code });
        }
        res.status(500).json({ ok: false, error: err.message || "Order sync failed" });
    }
});
// POST /api/shopify/sync/customers
exports.shopifyRouter.post("/sync/customers", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const storeId = req.body?.store_id;
        const result = await (0, shopify_sync_service_1.syncShopifyCustomers)(tenantId, storeId);
        res.json(result);
    }
    catch (err) {
        if (err instanceof ssrf_guard_service_1.SsrfGuardError) {
            return res.status(err.statusCode).json({ ok: false, error: err.message, code: err.code });
        }
        res.status(500).json({ ok: false, error: err.message || "Customer sync failed" });
    }
});
// GET /api/shopify/locations
exports.shopifyRouter.get("/locations", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const storeId = req.query.store_id;
        const result = await (0, shopify_sync_service_1.getShopifyLocations)(tenantId, storeId);
        res.json(result);
    }
    catch (err) {
        if (err instanceof ssrf_guard_service_1.SsrfGuardError) {
            return res.status(err.statusCode).json({ ok: false, error: err.message, code: err.code });
        }
        res.status(500).json({ ok: false, error: err.message || "Failed to load locations" });
    }
});
// GET /api/shopify/logs
exports.shopifyRouter.get("/logs", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const logs = (0, shopify_sync_service_1.getShopifyLogs)(tenantId);
        res.json({ ok: true, logs });
    }
    catch (err) {
        res.status(500).json({ ok: false, error: err.message || "Failed to load logs" });
    }
});
// POST /api/shopify/logs/clear
exports.shopifyRouter.post("/logs/clear", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        (0, shopify_sync_service_1.clearShopifyLogs)(tenantId);
        res.json({ ok: true, message: "Logs cleared" });
    }
    catch (err) {
        res.status(500).json({ ok: false, error: err.message || "Failed to clear logs" });
    }
});
// GET /api/shopify/webhooks/logs
exports.shopifyRouter.get("/webhooks/logs", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = getTenantId(req, res);
        if (!tenantId)
            return;
        const rawLimit = typeof req.query.limit === "string" ? Number(req.query.limit) : undefined;
        const logs = await commerce_webhook_service_1.CommerceWebhookService.listDeliveryLogs(tenantId, "shopify", rawLimit);
        res.json({ ok: true, provider: "shopify", count: logs.length, logs });
    }
    catch (err) {
        if (err instanceof commerce_webhook_service_1.CommerceWebhookError) {
            return res.status(err.statusCode).json({ ok: false, error: err.message, code: err.code });
        }
        res.status(500).json({ ok: false, error: err.message || "Failed to load webhook delivery logs" });
    }
});
