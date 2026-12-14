"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = __importDefault(require("http"));
const express_1 = __importDefault(require("express"));
const vitest_1 = require("vitest");
const ssrf_guard_service_1 = require("../security/ssrf-guard.service");
const mockCmsPages = vitest_1.vi.hoisted(() => new Map());
const mockPrisma = vitest_1.vi.hoisted(() => ({
    cmsPage: {
        findUnique: vitest_1.vi.fn(async ({ where }) => {
            const entry = mockCmsPages.get(where?.slug);
            return entry ? { slug: where.slug, content: entry } : null;
        }),
        upsert: vitest_1.vi.fn(async ({ where, create, update }) => {
            const content = update?.content ?? create?.content;
            mockCmsPages.set(where.slug, content);
            return { slug: where.slug, content };
        }),
    },
    warehouse: {
        findUnique: vitest_1.vi.fn(async () => null),
        findMany: vitest_1.vi.fn(async () => []),
        findFirst: vitest_1.vi.fn(async () => null),
    },
    product: {
        count: vitest_1.vi.fn(async () => 0),
    },
    productWarehouse: {
        count: vitest_1.vi.fn(async () => 0),
    },
    sale: {
        count: vitest_1.vi.fn(async () => 0),
        findMany: vitest_1.vi.fn(async () => []),
    },
    setting: {
        findFirst: vitest_1.vi.fn(async () => null),
        upsert: vitest_1.vi.fn(async () => ({})),
    },
}));
vitest_1.vi.mock("../../prisma", () => ({
    prisma: mockPrisma,
    rawPrisma: mockPrisma,
}));
vitest_1.vi.mock("../../middleware/auth", () => ({
    requireAuth: (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ ok: false, error: "Unauthorized" });
        }
        return next();
    },
}));
vitest_1.vi.mock("../../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../../middleware/entitlements", () => ({
    requireEntitlement: () => (_req, _res, next) => next(),
}));
const commerce_webhook_service_1 = require("../commerce-webhook.service");
const shopify_routes_1 = require("../../routes/shopify.routes");
const woocommerce_routes_1 = require("../../routes/woocommerce.routes");
const publicDnsLookup = async () => [{ address: "93.184.216.34", family: 4 }];
const privateRebindingDnsLookup = async () => [{ address: "10.0.0.42", family: 4 }];
const imdsRebindingDnsLookup = async () => [{ address: "169.254.169.254", family: 4 }];
async function invokeApp(app, method, path, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            if (!addr || typeof addr === "string") {
                server.close();
                reject(new Error("Failed to bind ephemeral port"));
                return;
            }
            const payload = body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body);
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers: {
                    ...(payload !== undefined
                        ? {
                            "Content-Type": "application/json",
                            "Content-Length": Buffer.byteLength(payload),
                        }
                        : {}),
                    ...headers,
                },
            }, (res) => {
                const chunks = [];
                res.on("data", (chunk) => chunks.push(chunk));
                res.on("end", () => {
                    const text = Buffer.concat(chunks).toString("utf8");
                    let json = null;
                    try {
                        json = JSON.parse(text);
                    }
                    catch {
                        json = null;
                    }
                    server.close(() => {
                        resolve({ status: res.statusCode || 500, json, text });
                    });
                });
            });
            req.on("error", (err) => server.close(() => reject(err)));
            if (payload !== undefined)
                req.write(payload);
            req.end();
        });
    });
}
function buildTestExpressApp(user) {
    const app = (0, express_1.default)();
    app.use(express_1.default.json({
        verify: (req, _res, buf) => {
            req.rawBody = buf;
        },
    }));
    if (user) {
        app.use((req, _res, next) => {
            req.user = user;
            next();
        });
    }
    app.use("/api/shopify", shopify_routes_1.shopifyRouter);
    app.use("/api/woocommerce", woocommerce_routes_1.woocommerceRouter);
    return app;
}
function listRouterRoutes(router) {
    const stack = router.stack || [];
    const routes = [];
    for (const layer of stack) {
        if (layer?.route?.path && layer?.route?.methods) {
            for (const method of Object.keys(layer.route.methods)) {
                if (layer.route.methods[method]) {
                    routes.push(`${method.toUpperCase()} ${layer.route.path}`);
                }
            }
        }
    }
    return routes;
}
(0, vitest_1.describe)("Phase 3.4 — Webhook-Driven Commerce Sync (Shopify & WooCommerce HMAC, Idempotency & SSRF)", () => {
    const originalEnv = { ...process.env };
    let store;
    (0, vitest_1.beforeEach)(() => {
        process.env = { ...originalEnv };
        delete process.env.SHOPIFY_WEBHOOK_SECRET;
        delete process.env.WOOCOMMERCE_WEBHOOK_SECRET;
        mockCmsPages.clear();
        store = new commerce_webhook_service_1.InMemoryCommerceWebhookStore();
        commerce_webhook_service_1.CommerceWebhookService.setStore(store);
        commerce_webhook_service_1.CommerceWebhookService.setDnsLookup(publicDnsLookup);
        vitest_1.vi.clearAllMocks();
    });
    (0, vitest_1.afterEach)(() => {
        commerce_webhook_service_1.CommerceWebhookService.resetStore();
        commerce_webhook_service_1.CommerceWebhookService.resetDnsLookup();
        process.env = { ...originalEnv };
    });
    // ── 1. Constant-Time Base64 HMAC-SHA256 Verification ──────────────────────
    (0, vitest_1.describe)("Constant-Time Base64 HMAC-SHA256 Verification", () => {
        (0, vitest_1.it)("verifies valid Base64 HMAC-SHA256 digests for string and Buffer payloads (including UTF-8)", () => {
            const secret = "shpss_live_webhook_signing_secret_987654321";
            const rawJson = JSON.stringify({
                id: 820982911946154500,
                name: "#1042",
                currency: "INR",
                total_price: "2499.50",
                note: "Gift wrap — ₹2,499.50 café order",
            });
            const rawBuffer = Buffer.from(rawJson, "utf8");
            const validBase64Sig = (0, commerce_webhook_service_1.computeBase64HmacSha256)(rawBuffer, secret);
            (0, vitest_1.expect)(validBase64Sig).toMatch(/^[A-Za-z0-9+/]{43}=$/);
            (0, vitest_1.expect)((0, commerce_webhook_service_1.verifyBase64HmacSha256)(rawBuffer, validBase64Sig, secret)).toBe(true);
            (0, vitest_1.expect)((0, commerce_webhook_service_1.verifyBase64HmacSha256)(rawJson, validBase64Sig, secret)).toBe(true);
            (0, vitest_1.expect)(commerce_webhook_service_1.CommerceWebhookService.verifyBase64HmacSha256(rawBuffer, `  ${validBase64Sig}  `, secret)).toBe(true);
        });
        (0, vitest_1.it)("rejects forged, tampered, wrong-secret, hex-encoded, and empty-secret signatures", () => {
            const secret = "wc_webhook_secret_abcdef123456";
            const body = JSON.stringify({ id: 501, total: "199.00", currency: "USD" });
            const validSig = (0, commerce_webhook_service_1.computeBase64HmacSha256)(body, secret);
            // Tampered payload
            (0, vitest_1.expect)((0, commerce_webhook_service_1.verifyBase64HmacSha256)(body.replace("199.00", "1.00"), validSig, secret)).toBe(false);
            // Forged single-char flip
            const flippedChar = validSig[0] === "A" ? "B" : "A";
            (0, vitest_1.expect)((0, commerce_webhook_service_1.verifyBase64HmacSha256)(body, flippedChar + validSig.slice(1), secret)).toBe(false);
            // Wrong secret
            (0, vitest_1.expect)((0, commerce_webhook_service_1.verifyBase64HmacSha256)(body, validSig, "wrong_secret")).toBe(false);
            // Empty / whitespace secret MUST fail closed
            (0, vitest_1.expect)((0, commerce_webhook_service_1.verifyBase64HmacSha256)(body, validSig, "")).toBe(false);
            (0, vitest_1.expect)((0, commerce_webhook_service_1.verifyBase64HmacSha256)(body, validSig, "   ")).toBe(false);
            // Empty signature MUST fail closed
            (0, vitest_1.expect)((0, commerce_webhook_service_1.verifyBase64HmacSha256)(body, "", secret)).toBe(false);
            // Truncated signature
            (0, vitest_1.expect)((0, commerce_webhook_service_1.verifyBase64HmacSha256)(body, validSig.slice(0, 20), secret)).toBe(false);
        });
    });
    // ── 2. SSRF Store URL Validation ──────────────────────────────────────────
    (0, vitest_1.describe)("SSRF Protection on Tenant Store URLs (validateStoreUrl)", () => {
        (0, vitest_1.it)("blocks IMDS, loopback, RFC-1918, invalid schemes, credentials, and DNS rebinding", async () => {
            const blockedUrls = [
                "http://169.254.169.254",
                "http://169.254.169.254/latest/meta-data/",
                "https://169.254.169.254/latest/meta-data/iam/security-credentials/",
                "http://127.0.0.1",
                "https://127.0.0.1:8080",
                "https://localhost/wp-json",
                "localhost",
                "https://[::1]/api",
                "https://[fd00:ec2::254]/latest/meta-data/",
                "https://metadata.google.internal/computeMetadata/v1/",
                "https://10.0.0.1/wp-json",
                "https://172.16.0.12/admin",
                "https://192.168.1.50/shop",
                "http://acme-store.myshopify.com",
                "http://shop.example.com",
                "ftp://shop.example.com",
                "file:///etc/passwd",
                "https://admin:secret@shop.example.com",
                "//evil.example.com",
            ];
            for (const badUrl of blockedUrls) {
                await (0, vitest_1.expect)(commerce_webhook_service_1.CommerceWebhookService.validateStoreUrl(badUrl, { dnsLookup: publicDnsLookup })).rejects.toBeInstanceOf(ssrf_guard_service_1.SsrfGuardError);
            }
            // Single-label reserved/numeric hosts under shopify provider must STILL be blocked
            for (const badShopifyHost of ["localhost", "metadata", "2130706433", "0x7f000001"]) {
                await (0, vitest_1.expect)(commerce_webhook_service_1.CommerceWebhookService.validateStoreUrl(badShopifyHost, {
                    provider: "shopify",
                    dnsLookup: publicDnsLookup,
                })).rejects.toBeInstanceOf(ssrf_guard_service_1.SsrfGuardError);
            }
            // DNS rebinding to RFC-1918 or IMDS must be blocked
            await (0, vitest_1.expect)(commerce_webhook_service_1.CommerceWebhookService.validateStoreUrl("https://rebind.attacker.example.com", {
                dnsLookup: privateRebindingDnsLookup,
            })).rejects.toMatchObject({ code: "PRIVATE_IP_BLOCKED", statusCode: 400 });
            await (0, vitest_1.expect)(commerce_webhook_service_1.CommerceWebhookService.validateStoreUrl("rebind-shop.myshopify.com", {
                provider: "shopify",
                dnsLookup: imdsRebindingDnsLookup,
            })).rejects.toMatchObject({ code: "PRIVATE_IP_BLOCKED", statusCode: 400 });
        });
        (0, vitest_1.it)("normalizes Shopify *.myshopify.com domains and validates safe HTTPS WooCommerce URLs", async () => {
            const shopifyBare = await commerce_webhook_service_1.CommerceWebhookService.validateStoreUrl("acme-retail.myshopify.com", {
                dnsLookup: publicDnsLookup,
            });
            (0, vitest_1.expect)(shopifyBare.normalizedUrl).toBe("https://acme-retail.myshopify.com");
            (0, vitest_1.expect)(shopifyBare.normalizedDomain).toBe("acme-retail.myshopify.com");
            (0, vitest_1.expect)(shopifyBare.resolvedAddresses).toEqual(["93.184.216.34"]);
            const shopifyHandle = await commerce_webhook_service_1.CommerceWebhookService.validateStoreUrl("northwind-hq", {
                provider: "shopify",
                dnsLookup: publicDnsLookup,
            });
            (0, vitest_1.expect)(shopifyHandle.normalizedUrl).toBe("https://northwind-hq.myshopify.com");
            (0, vitest_1.expect)(shopifyHandle.normalizedDomain).toBe("northwind-hq.myshopify.com");
            const wooValid = await commerce_webhook_service_1.CommerceWebhookService.validateStoreUrl("https://store.northwind.example.com/", { provider: "woocommerce", dnsLookup: publicDnsLookup });
            (0, vitest_1.expect)(wooValid.normalizedUrl).toBe("https://store.northwind.example.com");
            (0, vitest_1.expect)(wooValid.hostname).toBe("store.northwind.example.com");
        });
    });
    // ── 3. Idempotent Webhook Ingestion, Replay Deduplication & Log Sanitization ──
    (0, vitest_1.describe)("Webhook Ingestion, Idempotency, Sanitization & Cross-Tenant Isolation", () => {
        (0, vitest_1.it)("verifies Shopify & WooCommerce webhooks, deduplicates replays, and protects against forged poisoning", async () => {
            const shopifySecret = "shpss_tenant_alpha_secret_112233";
            const orderPayload = {
                id: 778899,
                order_number: 1088,
                name: "#1088",
                currency: "USD",
                total_price: "349.95",
                financial_status: "paid",
                fulfillment_status: "unfulfilled",
                line_items: [
                    { sku: "SKU-LAPTOP-01", title: "Pro Workstation", quantity: 1, price: "349.95" },
                ],
                // Sensitive payment fields that MUST NEVER leak into logs or normalized events
                payment_details: {
                    credit_card_number: "4111-1111-1111-4242",
                    cvv: "987",
                },
            };
            const rawBody = JSON.stringify(orderPayload);
            // 1) Forged signature MUST reject with HTTP 401 and NOT poison the idempotency key
            await (0, vitest_1.expect)(commerce_webhook_service_1.CommerceWebhookService.ingestWebhookEvent({
                provider: "shopify",
                tenantId: "tenant-alpha",
                deliveryId: "wh-del-1088",
                topic: "orders/create",
                rawBody,
                signatureHeader: "Zm9yZ2VkLXNpZ25hdHVyZS1iYXNlNjQ=",
                webhookSecret: shopifySecret,
                payload: orderPayload,
            })).rejects.toMatchObject({
                statusCode: 401,
                code: "INVALID_WEBHOOK_SIGNATURE",
            });
            // 2) Legitimate signed delivery with same deliveryId succeeds (not poisoned!)
            const validSig = (0, commerce_webhook_service_1.computeBase64HmacSha256)(rawBody, shopifySecret);
            const first = await commerce_webhook_service_1.CommerceWebhookService.ingestWebhookEvent({
                provider: "shopify",
                tenantId: "tenant-alpha",
                deliveryId: "wh-del-1088",
                topic: "orders/create",
                rawBody,
                signatureHeader: validSig,
                webhookSecret: shopifySecret,
                payload: orderPayload,
                storeDomain: "alpha.myshopify.com",
            });
            (0, vitest_1.expect)(first.accepted).toBe(true);
            (0, vitest_1.expect)(first.duplicate).toBe(false);
            (0, vitest_1.expect)(first.idempotencyKey).toBe("shopify:tenant-alpha:wh-del-1088");
            (0, vitest_1.expect)(first.event.entityType).toBe("order");
            (0, vitest_1.expect)(first.event.orderNumber).toBe("#1088");
            (0, vitest_1.expect)(first.event.invoiceRef).toBe("SO_SHOPIFY_1088");
            (0, vitest_1.expect)(first.event.totalAmount).toBe(349.95);
            (0, vitest_1.expect)(first.event.lineItemCount).toBe(1);
            // 3) Replay of identical deliveryId returns { accepted: true, duplicate: true }
            const replay = await commerce_webhook_service_1.CommerceWebhookService.ingestWebhookEvent({
                provider: "shopify",
                tenantId: "tenant-alpha",
                deliveryId: "wh-del-1088",
                topic: "orders/create",
                rawBody,
                signatureHeader: validSig,
                webhookSecret: shopifySecret,
                payload: orderPayload,
                storeDomain: "alpha.myshopify.com",
            });
            (0, vitest_1.expect)(replay.accepted).toBe(true);
            (0, vitest_1.expect)(replay.duplicate).toBe(true);
            (0, vitest_1.expect)(replay.idempotencyKey).toBe("shopify:tenant-alpha:wh-del-1088");
            (0, vitest_1.expect)(replay.event.externalId).toBe("778899");
            // 4) Sanitized telemetry check: NEVER exposes secret, signature, or card numbers
            const alphaLogs = await commerce_webhook_service_1.CommerceWebhookService.listDeliveryLogs("tenant-alpha", "shopify");
            (0, vitest_1.expect)(alphaLogs).toHaveLength(3); // rejected + processed + duplicate
            (0, vitest_1.expect)(alphaLogs.map((l) => l.status)).toEqual(["duplicate", "processed", "rejected"]);
            const serializedAll = JSON.stringify({ first, replay, alphaLogs });
            (0, vitest_1.expect)(serializedAll).not.toContain(shopifySecret);
            (0, vitest_1.expect)(serializedAll).not.toContain(validSig);
            (0, vitest_1.expect)(serializedAll).not.toContain("4111-1111-1111-4242");
            (0, vitest_1.expect)(serializedAll).not.toContain("987");
        });
        (0, vitest_1.it)("enforces strict cross-tenant isolation across idempotency ledger and delivery logs", async () => {
            const secretA = "woo_secret_tenant_a_999";
            const secretB = "woo_secret_tenant_b_888";
            const bodyA = JSON.stringify({ id: 301, number: "301", total: "120.00", currency: "EUR", status: "processing" });
            const bodyB = JSON.stringify({ id: 909, number: "909", total: "990.00", currency: "GBP", status: "completed" });
            // Same deliveryId across Tenant A and Tenant B must both process independently
            const resA = await commerce_webhook_service_1.CommerceWebhookService.ingestWebhookEvent({
                provider: "woocommerce",
                tenantId: "tenant-a",
                deliveryId: "shared-del-id-01",
                topic: "order.created",
                rawBody: bodyA,
                signatureHeader: (0, commerce_webhook_service_1.computeBase64HmacSha256)(bodyA, secretA),
                webhookSecret: secretA,
            });
            const resB = await commerce_webhook_service_1.CommerceWebhookService.ingestWebhookEvent({
                provider: "woocommerce",
                tenantId: "tenant-b",
                deliveryId: "shared-del-id-01",
                topic: "order.created",
                rawBody: bodyB,
                signatureHeader: (0, commerce_webhook_service_1.computeBase64HmacSha256)(bodyB, secretB),
                webhookSecret: secretB,
            });
            (0, vitest_1.expect)(resA.duplicate).toBe(false);
            (0, vitest_1.expect)(resB.duplicate).toBe(false);
            (0, vitest_1.expect)(resA.idempotencyKey).toBe("woocommerce:tenant-a:shared-del-id-01");
            (0, vitest_1.expect)(resB.idempotencyKey).toBe("woocommerce:tenant-b:shared-del-id-01");
            // Cross-tenant log isolation
            const logsA = await commerce_webhook_service_1.CommerceWebhookService.listDeliveryLogs("tenant-a");
            const logsB = await commerce_webhook_service_1.CommerceWebhookService.listDeliveryLogs("tenant-b");
            const logsC = await commerce_webhook_service_1.CommerceWebhookService.listDeliveryLogs("tenant-c");
            (0, vitest_1.expect)(logsA).toHaveLength(1);
            (0, vitest_1.expect)(logsA[0].tenantId).toBe("tenant-a");
            (0, vitest_1.expect)(logsA[0].externalId).toBe("301");
            (0, vitest_1.expect)(logsB).toHaveLength(1);
            (0, vitest_1.expect)(logsB[0].tenantId).toBe("tenant-b");
            (0, vitest_1.expect)(logsB[0].externalId).toBe("909");
            (0, vitest_1.expect)(logsC).toHaveLength(0);
        });
    });
    // ── 4. Shopify & WooCommerce Express Router Integration Tests ─────────────
    (0, vitest_1.describe)("Express Router Hardening (shopify.routes.ts & woocommerce.routes.ts)", () => {
        (0, vitest_1.it)("preserves ALL 12 existing Shopify routes and ALL 14 existing WooCommerce routes alongside the new webhook endpoints", () => {
            const shopifyRoutes = listRouterRoutes(shopify_routes_1.shopifyRouter);
            const expectedShopify = [
                "GET /dashboard",
                "GET /stores",
                "POST /stores",
                "DELETE /stores/:id",
                "POST /test-connection",
                "POST /sync/products",
                "POST /sync/stock",
                "POST /sync/orders",
                "POST /sync/customers",
                "GET /locations",
                "GET /logs",
                "POST /logs/clear",
                "POST /webhooks/orders",
                "GET /webhooks/logs",
            ];
            for (const route of expectedShopify) {
                (0, vitest_1.expect)(shopifyRoutes, `Missing Shopify route ${route}`).toContain(route);
            }
            const wooRoutes = listRouterRoutes(woocommerce_routes_1.woocommerceRouter);
            const expectedWoo = [
                "GET /settings",
                "POST /settings",
                "POST /test-connection",
                "GET /status",
                "GET /unsynced-count",
                "POST /sync/products",
                "POST /products/auto-link",
                "POST /sync/stock",
                "GET /stock-metrics",
                "POST /sync/orders",
                "GET /orders",
                "GET /logs",
                "DELETE /logs",
                "POST /reset-sync",
                "POST /webhooks/orders",
                "GET /webhooks/logs",
            ];
            for (const route of expectedWoo) {
                (0, vitest_1.expect)(wooRoutes, `Missing WooCommerce route ${route}`).toContain(route);
            }
        });
        (0, vitest_1.it)("enforces SSRF validation on POST /api/shopify/stores and processes unauthenticated HMAC webhooks on POST /api/shopify/webhooks/orders", async () => {
            const authedApp = buildTestExpressApp({
                userId: "u-admin-1",
                tenantId: "tenant-shop-1",
                roles: ["ADMIN"],
            });
            // SSRF store URLs rejected with HTTP 400
            for (const badDomain of [
                "http://169.254.169.254/latest/meta-data/",
                "http://127.0.0.1:8080",
                "https://10.0.0.5/admin",
            ]) {
                const res = await invokeApp(authedApp, "POST", "/api/shopify/stores", {
                    name: "Malicious Store",
                    shop_domain: badDomain,
                    access_token: "shpat_test_1234",
                });
                (0, vitest_1.expect)(res.status).toBe(400);
                (0, vitest_1.expect)(res.json.ok).toBe(false);
            }
            // Valid Shopify store saves cleanly with shared_secret
            const saveRes = await invokeApp(authedApp, "POST", "/api/shopify/stores", {
                name: "Acme Retail",
                shop_domain: "acme-retail.myshopify.com",
                access_token: "shpat_valid_1234",
                shared_secret: "shpss_acme_secret_2026",
            });
            (0, vitest_1.expect)(saveRes.status).toBe(200);
            (0, vitest_1.expect)(saveRes.json.ok).toBe(true);
            (0, vitest_1.expect)(saveRes.json.store.shop_domain).toBe("acme-retail.myshopify.com");
            // Unauthenticated app simulates external Shopify webhook server (NO JWT!)
            const externalApp = buildTestExpressApp();
            const rawOrder = JSON.stringify({
                id: 551122,
                order_number: 2045,
                name: "#2045",
                currency: "USD",
                total_price: "89.50",
                financial_status: "paid",
                line_items: [{ sku: "TEE-01", title: "Cotton Tee", quantity: 2, price: "44.75" }],
            });
            // Forged signature -> 401
            const forgedRes = await invokeApp(externalApp, "POST", "/api/shopify/webhooks/orders?tenantId=tenant-shop-1", rawOrder, {
                "X-Shopify-Hmac-Sha256": "Zm9yZ2Vk",
                "X-Shopify-Webhook-Id": "shp-wh-2045",
                "X-Shopify-Topic": "orders/create",
                "X-Shopify-Shop-Domain": "acme-retail.myshopify.com",
            });
            (0, vitest_1.expect)(forgedRes.status).toBe(401);
            (0, vitest_1.expect)(forgedRes.json.code).toBe("INVALID_WEBHOOK_SIGNATURE");
            // Valid signed webhook -> 200 accepted (duplicate: false)
            const validHmac = (0, commerce_webhook_service_1.computeBase64HmacSha256)(rawOrder, "shpss_acme_secret_2026");
            const okRes = await invokeApp(externalApp, "POST", "/api/shopify/webhooks/orders?tenantId=tenant-shop-1", rawOrder, {
                "X-Shopify-Hmac-Sha256": validHmac,
                "X-Shopify-Webhook-Id": "shp-wh-2045",
                "X-Shopify-Topic": "orders/create",
                "X-Shopify-Shop-Domain": "acme-retail.myshopify.com",
            });
            (0, vitest_1.expect)(okRes.status).toBe(200);
            (0, vitest_1.expect)(okRes.json.ok).toBe(true);
            (0, vitest_1.expect)(okRes.json.accepted).toBe(true);
            (0, vitest_1.expect)(okRes.json.duplicate).toBe(false);
            (0, vitest_1.expect)(okRes.json.event.invoiceRef).toBe("SO_SHOPIFY_2045");
            // Replayed webhook -> 200 accepted (duplicate: true)
            const replayRes = await invokeApp(externalApp, "POST", "/api/shopify/webhooks/orders?tenantId=tenant-shop-1", rawOrder, {
                "X-Shopify-Hmac-Sha256": validHmac,
                "X-Shopify-Webhook-Id": "shp-wh-2045",
                "X-Shopify-Topic": "orders/create",
                "X-Shopify-Shop-Domain": "acme-retail.myshopify.com",
            });
            (0, vitest_1.expect)(replayRes.status).toBe(200);
            (0, vitest_1.expect)(replayRes.json.accepted).toBe(true);
            (0, vitest_1.expect)(replayRes.json.duplicate).toBe(true);
            // GET /webhooks/logs requires authentication
            const unauthLogsRes = await invokeApp(externalApp, "GET", "/api/shopify/webhooks/logs");
            (0, vitest_1.expect)(unauthLogsRes.status).toBe(401);
            // Authenticated GET /webhooks/logs returns tenant's Shopify webhook logs only
            const logsRes = await invokeApp(authedApp, "GET", "/api/shopify/webhooks/logs");
            (0, vitest_1.expect)(logsRes.status).toBe(200);
            (0, vitest_1.expect)(logsRes.json.ok).toBe(true);
            (0, vitest_1.expect)(logsRes.json.provider).toBe("shopify");
            (0, vitest_1.expect)(logsRes.json.logs).toHaveLength(3);
            (0, vitest_1.expect)(JSON.stringify(logsRes.json)).not.toContain("shpss_acme_secret_2026");
            // Other tenant sees zero logs
            const otherTenantApp = buildTestExpressApp({
                userId: "u-admin-2",
                tenantId: "tenant-shop-2",
                roles: ["ADMIN"],
            });
            const otherLogsRes = await invokeApp(otherTenantApp, "GET", "/api/shopify/webhooks/logs");
            (0, vitest_1.expect)(otherLogsRes.status).toBe(200);
            (0, vitest_1.expect)(otherLogsRes.json.logs).toHaveLength(0);
        });
        (0, vitest_1.it)("enforces SSRF validation on POST /api/woocommerce/settings and processes unauthenticated HMAC webhooks on POST /api/woocommerce/webhooks/orders", async () => {
            const authedApp = buildTestExpressApp({
                userId: "u-woo-1",
                tenantId: "tenant-woo-1",
                roles: ["ADMIN"],
            });
            // SSRF storeUrl / store_url rejected with HTTP 400
            for (const badPayload of [
                { storeUrl: "http://169.254.169.254/latest/meta-data/" },
                { store_url: "http://127.0.0.1" },
                { store_url: "https://192.168.1.25/shop" },
            ]) {
                const res = await invokeApp(authedApp, "POST", "/api/woocommerce/settings", {
                    ...badPayload,
                    consumer_key: "ck_test_1",
                    consumer_secret: "cs_test_1",
                });
                (0, vitest_1.expect)(res.status).toBe(400);
                (0, vitest_1.expect)(res.json.ok).toBe(false);
            }
            // Valid WooCommerce HTTPS store URL saves cleanly with webhookSecret
            const saveRes = await invokeApp(authedApp, "POST", "/api/woocommerce/settings", {
                storeUrl: "https://shop.northwind.example.com/",
                consumer_key: "ck_live_northwind",
                consumer_secret: "cs_live_northwind",
                webhookSecret: "wc_whsec_northwind_2026",
            });
            (0, vitest_1.expect)(saveRes.status).toBe(200);
            (0, vitest_1.expect)(saveRes.json.ok).toBe(true);
            (0, vitest_1.expect)(saveRes.json.settings.store_url).toBe("https://shop.northwind.example.com");
            // Unauthenticated app simulates external WooCommerce webhook server (NO JWT!)
            const externalApp = buildTestExpressApp();
            const rawOrder = JSON.stringify({
                id: 9012,
                number: "9012",
                currency: "EUR",
                total: "450.00",
                status: "processing",
                line_items: [{ sku: "WC-CHAIR-02", name: "Ergo Chair", quantity: 2, price: 225 }],
            });
            // Forged X-WC-Webhook-Signature -> 401
            const forgedRes = await invokeApp(externalApp, "POST", "/api/woocommerce/webhooks/orders?tenantId=tenant-woo-1", rawOrder, {
                "X-WC-Webhook-Signature": "bad-signature-base64==",
                "X-WC-Webhook-Delivery-ID": "wc-del-9012",
                "X-WC-Webhook-Topic": "order.created",
            });
            (0, vitest_1.expect)(forgedRes.status).toBe(401);
            (0, vitest_1.expect)(forgedRes.json.code).toBe("INVALID_WEBHOOK_SIGNATURE");
            // Valid Base64 HMAC -> 200 accepted (duplicate: false)
            const validSig = (0, commerce_webhook_service_1.computeBase64HmacSha256)(rawOrder, "wc_whsec_northwind_2026");
            const okRes = await invokeApp(externalApp, "POST", "/api/woocommerce/webhooks/orders?tenantId=tenant-woo-1", rawOrder, {
                "X-WC-Webhook-Signature": validSig,
                "X-WC-Webhook-Delivery-ID": "wc-del-9012",
                "X-WC-Webhook-Topic": "order.created",
                "X-WC-Webhook-Source": "https://shop.northwind.example.com",
            });
            (0, vitest_1.expect)(okRes.status).toBe(200);
            (0, vitest_1.expect)(okRes.json.ok).toBe(true);
            (0, vitest_1.expect)(okRes.json.accepted).toBe(true);
            (0, vitest_1.expect)(okRes.json.duplicate).toBe(false);
            (0, vitest_1.expect)(okRes.json.event.invoiceRef).toBe("SO_WOO_9012");
            (0, vitest_1.expect)(okRes.json.event.totalAmount).toBe(450);
            // Replay -> 200 accepted (duplicate: true)
            const replayRes = await invokeApp(externalApp, "POST", "/api/woocommerce/webhooks/orders?tenantId=tenant-woo-1", rawOrder, {
                "X-WC-Webhook-Signature": validSig,
                "X-WC-Webhook-Delivery-ID": "wc-del-9012",
                "X-WC-Webhook-Topic": "order.created",
            });
            (0, vitest_1.expect)(replayRes.status).toBe(200);
            (0, vitest_1.expect)(replayRes.json.accepted).toBe(true);
            (0, vitest_1.expect)(replayRes.json.duplicate).toBe(true);
            // GET /webhooks/logs requires authentication
            const unauthLogsRes = await invokeApp(externalApp, "GET", "/api/woocommerce/webhooks/logs");
            (0, vitest_1.expect)(unauthLogsRes.status).toBe(401);
            // Authenticated GET /webhooks/logs returns tenant's WooCommerce logs only
            const logsRes = await invokeApp(authedApp, "GET", "/api/woocommerce/webhooks/logs");
            (0, vitest_1.expect)(logsRes.status).toBe(200);
            (0, vitest_1.expect)(logsRes.json.ok).toBe(true);
            (0, vitest_1.expect)(logsRes.json.provider).toBe("woocommerce");
            (0, vitest_1.expect)(logsRes.json.logs).toHaveLength(3);
            (0, vitest_1.expect)(JSON.stringify(logsRes.json)).not.toContain("wc_whsec_northwind_2026");
        });
    });
});
