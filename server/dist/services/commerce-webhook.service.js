"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CommerceWebhookService = exports.PrismaCommerceWebhookStore = exports.InMemoryCommerceWebhookStore = exports.CommerceWebhookError = void 0;
exports.computeBase64HmacSha256 = computeBase64HmacSha256;
exports.verifyBase64HmacSha256 = verifyBase64HmacSha256;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../prisma");
const crypto_config_1 = require("../lib/crypto-config");
const ssrf_guard_service_1 = require("./security/ssrf-guard.service");
function getDb() {
    return prisma_1.rawPrisma || prisma_1.prisma;
}
const COMMERCE_WEBHOOK_SETTING_GROUP = "commerce_webhooks";
const IDEMPOTENCY_LEDGER_KEY = "commerce_webhook_idempotency";
const DELIVERY_LOGS_KEY = "commerce_webhook_delivery_logs";
const MAX_IDEMPOTENCY_KEYS_PER_TENANT = 2000;
const MAX_DELIVERY_LOGS_PER_TENANT = 500;
const MAX_PERSISTED_DELIVERY_LOGS_PER_TENANT = 250;
const RESERVED_SINGLE_LABEL_HOSTS = new Set([
    "localhost",
    "metadata",
    "instance-data",
    "ip6-localhost",
    "ip6-loopback",
]);
class CommerceWebhookError extends Error {
    statusCode;
    status;
    code;
    constructor(message, statusCode = 400, code = "COMMERCE_WEBHOOK_ERROR") {
        super(message);
        this.name = "CommerceWebhookError";
        this.statusCode = statusCode;
        this.status = statusCode;
        this.code = code;
        Object.setPrototypeOf(this, CommerceWebhookError.prototype);
    }
}
exports.CommerceWebhookError = CommerceWebhookError;
// ─── Cryptographic Base64 HMAC-SHA256 Helpers ───────────────────────────────
/**
 * Computes a standard Base64-encoded HMAC-SHA256 digest (used by both
 * Shopify `X-Shopify-Hmac-Sha256` and WooCommerce `X-WC-Webhook-Signature`).
 */
function computeBase64HmacSha256(rawBody, secret) {
    if (typeof rawBody !== "string" && !Buffer.isBuffer(rawBody)) {
        throw new CommerceWebhookError("Webhook rawBody must be a Buffer or string.", 400, "INVALID_RAW_BODY");
    }
    if (typeof secret !== "string" || secret.trim().length === 0) {
        throw new CommerceWebhookError("Webhook signing secret must be a non-empty string.", 401, "WEBHOOK_SECRET_NOT_CONFIGURED");
    }
    return crypto_1.default.createHmac("sha256", secret).update(rawBody).digest("base64");
}
/**
 * Verifies a Base64-encoded HMAC-SHA256 webhook signature in constant time
 * via `timingSafeEqualString` from `server/src/lib/crypto-config.ts`.
 *
 * Strictly fails closed on empty/missing secrets, missing signatures, or invalid body types.
 */
function verifyBase64HmacSha256(rawBody, signatureHeader, secret) {
    if ((typeof rawBody !== "string" && !Buffer.isBuffer(rawBody)) ||
        typeof signatureHeader !== "string" ||
        typeof secret !== "string" ||
        secret.trim().length === 0) {
        return false;
    }
    const trimmedSignature = signatureHeader.trim();
    if (!trimmedSignature) {
        return false;
    }
    const expectedDigest = crypto_1.default.createHmac("sha256", secret).update(rawBody).digest("base64");
    return (0, crypto_config_1.timingSafeEqualString)(trimmedSignature, expectedDigest);
}
// ─── Payload Parsing & Sanitization Helpers ─────────────────────────────────
function assertValidTenantId(tenantId) {
    const normalized = typeof tenantId === "string" ? tenantId.trim() : "";
    if (!normalized || normalized === "default") {
        throw new CommerceWebhookError("Valid workspace tenantId is required.", 400, "TENANT_REQUIRED");
    }
    return normalized;
}
function assertValidProvider(provider) {
    if (provider === "shopify" || provider === "woocommerce") {
        return provider;
    }
    throw new CommerceWebhookError(`Unsupported commerce webhook provider '${String(provider)}'.`, 400, "UNSUPPORTED_PROVIDER");
}
function parseNumericOrNull(value) {
    if (typeof value === "number" && Number.isFinite(value)) {
        return Math.round(value * 100) / 100;
    }
    if (typeof value === "string" && value.trim().length > 0) {
        const parsed = Number.parseFloat(value.trim());
        if (Number.isFinite(parsed)) {
            return Math.round(parsed * 100) / 100;
        }
    }
    return null;
}
function toSafeStringOrNull(value, maxLen = 128) {
    if (value === null || value === undefined)
        return null;
    const str = String(value).trim();
    if (!str)
        return null;
    return str.length > maxLen ? str.slice(0, maxLen) : str;
}
function sanitizeStoreDomain(storeDomain) {
    if (typeof storeDomain !== "string")
        return null;
    const trimmed = storeDomain.trim().toLowerCase();
    if (!trimmed)
        return null;
    return trimmed
        .replace(/^https?:\/\//i, "")
        .replace(/\/.*$/, "")
        .slice(0, 253) || null;
}
function parsePayloadObject(rawBody, payload) {
    if (payload && typeof payload === "object" && !Array.isArray(payload) && !Buffer.isBuffer(payload)) {
        return payload;
    }
    try {
        const text = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : rawBody;
        const parsed = text.trim() ? JSON.parse(text) : {};
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            return parsed;
        }
    }
    catch {
        // Non-JSON payloads degrade cleanly to empty object while preserving verified signature metadata
    }
    return {};
}
function detectEntityType(topic, data) {
    const lowered = topic.toLowerCase();
    if (lowered.includes("product")) {
        return "product";
    }
    if (lowered.includes("order") ||
        lowered.includes("refund") ||
        lowered.includes("checkout")) {
        return "order";
    }
    if (Array.isArray(data.line_items) ||
        data.order_number !== undefined ||
        data.total_price !== undefined ||
        data.total !== undefined) {
        return "order";
    }
    if (Array.isArray(data.variants) || data.sku !== undefined) {
        return "product";
    }
    return "other";
}
function extractSanitizedLineItems(data) {
    if (!Array.isArray(data.line_items)) {
        return [];
    }
    return data.line_items.slice(0, 100).map((rawItem) => {
        const quantityRaw = Number(rawItem?.quantity ?? 1);
        const quantity = Number.isFinite(quantityRaw) && quantityRaw > 0 ? Math.floor(quantityRaw) : 1;
        const unitPrice = parseNumericOrNull(rawItem?.price ?? rawItem?.subtotal) ?? 0;
        return {
            sku: toSafeStringOrNull(rawItem?.sku, 96),
            title: toSafeStringOrNull(rawItem?.title ?? rawItem?.name, 160) || "Commerce Line Item",
            quantity,
            unitPrice,
        };
    });
}
/**
 * Builds a strictly allowlisted, sanitized event envelope from Shopify or WooCommerce
 * webhook payloads. Never retains secrets, auth tokens, raw credit card numbers, CVVs,
 * or raw payment gateway payloads.
 */
function normalizeCommerceEvent(provider, topic, data, receivedAt) {
    const entityType = detectEntityType(topic, data);
    const externalId = toSafeStringOrNull(data.id ?? data.order_id ?? data.product_id, 64);
    const lineItems = entityType === "order" ? extractSanitizedLineItems(data) : [];
    if (provider === "shopify") {
        const rawOrderNumber = data.name ?? (data.order_number !== undefined ? `#${data.order_number}` : null);
        const orderNumber = entityType === "order" ? toSafeStringOrNull(rawOrderNumber, 64) : null;
        const invoiceKey = toSafeStringOrNull(data.order_number ?? data.id, 64);
        const invoiceRef = entityType === "order" && invoiceKey ? `SO_SHOPIFY_${invoiceKey}` : null;
        const firstVariant = Array.isArray(data.variants) ? data.variants[0] : undefined;
        return {
            provider,
            topic,
            entityType,
            externalId,
            orderNumber,
            invoiceRef,
            currency: toSafeStringOrNull(data.currency ?? data.presentment_currency, 16),
            totalAmount: entityType === "order"
                ? parseNumericOrNull(data.total_price ?? data.current_total_price ?? data.subtotal_price)
                : null,
            financialStatus: toSafeStringOrNull(data.financial_status, 40),
            fulfillmentStatus: toSafeStringOrNull(data.fulfillment_status, 40),
            lineItemCount: lineItems.length,
            lineItems,
            productTitle: entityType === "product" ? toSafeStringOrNull(data.title, 160) : null,
            sku: entityType === "product"
                ? toSafeStringOrNull(data.sku ?? firstVariant?.sku, 96)
                : null,
            price: entityType === "product"
                ? parseNumericOrNull(data.price ?? firstVariant?.price)
                : null,
            occurredAt: toSafeStringOrNull(data.updated_at ?? data.created_at, 64) || receivedAt,
        };
    }
    // WooCommerce
    const rawOrderNumber = data.number !== undefined ? `#${data.number}` : externalId ? `#${externalId}` : null;
    const orderNumber = entityType === "order" ? toSafeStringOrNull(rawOrderNumber, 64) : null;
    const invoiceKey = toSafeStringOrNull(data.id ?? data.number, 64);
    const invoiceRef = entityType === "order" && invoiceKey ? `SO_WOO_${invoiceKey}` : null;
    return {
        provider,
        topic,
        entityType,
        externalId,
        orderNumber,
        invoiceRef,
        currency: toSafeStringOrNull(data.currency, 16),
        totalAmount: entityType === "order" ? parseNumericOrNull(data.total) : null,
        financialStatus: toSafeStringOrNull(data.status, 40),
        fulfillmentStatus: null,
        lineItemCount: lineItems.length,
        lineItems,
        productTitle: entityType === "product" ? toSafeStringOrNull(data.name ?? data.title, 160) : null,
        sku: entityType === "product" ? toSafeStringOrNull(data.sku, 96) : null,
        price: entityType === "product"
            ? parseNumericOrNull(data.price ?? data.regular_price)
            : null,
        occurredAt: toSafeStringOrNull(data.date_modified_gmt ?? data.date_created_gmt ?? data.date_created, 64) ||
            receivedAt,
    };
}
function cloneDeliveryLog(log) {
    return { ...log };
}
function cloneProcessedDelivery(record) {
    return {
        ...record,
        event: {
            ...record.event,
            lineItems: record.event.lineItems.map((item) => ({ ...item })),
        },
    };
}
function clampLimit(limit) {
    if (typeof limit !== "number" || !Number.isFinite(limit)) {
        return 50;
    }
    return Math.max(1, Math.min(200, Math.floor(limit)));
}
// ─── Storage Implementations (InMemory & Prisma-Backed) ─────────────────────
class InMemoryCommerceWebhookStore {
    processedByTenant = new Map();
    logsByTenant = new Map();
    async getProcessedDelivery(tenantId, idempotencyKey) {
        const tenantMap = this.processedByTenant.get(tenantId);
        const existing = tenantMap?.get(idempotencyKey);
        return existing ? cloneProcessedDelivery(existing) : null;
    }
    async recordProcessedDelivery(tenantId, record) {
        let tenantMap = this.processedByTenant.get(tenantId);
        if (!tenantMap) {
            tenantMap = new Map();
            this.processedByTenant.set(tenantId, tenantMap);
        }
        tenantMap.set(record.idempotencyKey, cloneProcessedDelivery(record));
        while (tenantMap.size > MAX_IDEMPOTENCY_KEYS_PER_TENANT) {
            const oldestKey = tenantMap.keys().next().value;
            if (oldestKey === undefined)
                break;
            tenantMap.delete(oldestKey);
        }
    }
    async appendDeliveryLog(tenantId, log) {
        const list = this.logsByTenant.get(tenantId) || [];
        list.unshift(cloneDeliveryLog(log));
        if (list.length > MAX_DELIVERY_LOGS_PER_TENANT) {
            list.length = MAX_DELIVERY_LOGS_PER_TENANT;
        }
        this.logsByTenant.set(tenantId, list);
    }
    async listDeliveryLogs(tenantId, provider, limit) {
        const capped = clampLimit(limit);
        const list = this.logsByTenant.get(tenantId) || [];
        const filtered = provider
            ? list.filter((entry) => entry.tenantId === tenantId && entry.provider === provider)
            : list.filter((entry) => entry.tenantId === tenantId);
        return filtered.slice(0, capped).map(cloneDeliveryLog);
    }
    clear() {
        this.processedByTenant.clear();
        this.logsByTenant.clear();
    }
}
exports.InMemoryCommerceWebhookStore = InMemoryCommerceWebhookStore;
class PrismaCommerceWebhookStore {
    memory = new InMemoryCommerceWebhookStore();
    hydratedTenants = new Set();
    async hydrateLedger(tenantId) {
        if (this.hydratedTenants.has(tenantId)) {
            return;
        }
        this.hydratedTenants.add(tenantId);
        try {
            const db = getDb();
            const setting = await db.setting?.findFirst?.({
                where: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: COMMERCE_WEBHOOK_SETTING_GROUP,
                    key: IDEMPOTENCY_LEDGER_KEY,
                },
            });
            const raw = setting?.valueJson;
            const entries = Array.isArray(raw?.entries) ? raw.entries : [];
            for (const entry of entries) {
                if (entry && entry.tenantId === tenantId && typeof entry.idempotencyKey === "string") {
                    await this.memory.recordProcessedDelivery(tenantId, entry);
                }
            }
        }
        catch {
            // Fall back gracefully to in-memory cache when DB is unavailable
        }
    }
    async getProcessedDelivery(tenantId, idempotencyKey) {
        const memHit = await this.memory.getProcessedDelivery(tenantId, idempotencyKey);
        if (memHit)
            return memHit;
        await this.hydrateLedger(tenantId);
        return this.memory.getProcessedDelivery(tenantId, idempotencyKey);
    }
    async recordProcessedDelivery(tenantId, record) {
        await this.hydrateLedger(tenantId);
        await this.memory.recordProcessedDelivery(tenantId, record);
        try {
            const db = getDb();
            if (!db.setting?.findFirst || !db.setting?.upsert)
                return;
            const existingSetting = await db.setting.findFirst({
                where: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: COMMERCE_WEBHOOK_SETTING_GROUP,
                    key: IDEMPOTENCY_LEDGER_KEY,
                },
            });
            const raw = existingSetting?.valueJson;
            const prevEntries = Array.isArray(raw?.entries)
                ? raw.entries.filter((e) => e && e.idempotencyKey !== record.idempotencyKey)
                : [];
            const nextEntries = [...prevEntries, cloneProcessedDelivery(record)].slice(-MAX_IDEMPOTENCY_KEYS_PER_TENANT);
            await db.setting.upsert({
                where: {
                    scope_scopeId_key: {
                        scope: "TENANT",
                        scopeId: tenantId,
                        key: IDEMPOTENCY_LEDGER_KEY,
                    },
                },
                create: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: COMMERCE_WEBHOOK_SETTING_GROUP,
                    key: IDEMPOTENCY_LEDGER_KEY,
                    valueType: "json",
                    valueJson: { schemaVersion: 1, entries: nextEntries },
                    isSecret: false,
                },
                update: {
                    group: COMMERCE_WEBHOOK_SETTING_GROUP,
                    valueJson: { schemaVersion: 1, entries: nextEntries },
                },
            });
        }
        catch {
            // Write-through persistence is best-effort; in-memory store guarantees runtime deduplication
        }
    }
    async appendDeliveryLog(tenantId, log) {
        await this.memory.appendDeliveryLog(tenantId, log);
        try {
            const db = getDb();
            if (!db.setting?.findFirst || !db.setting?.upsert)
                return;
            const existingSetting = await db.setting.findFirst({
                where: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: COMMERCE_WEBHOOK_SETTING_GROUP,
                    key: DELIVERY_LOGS_KEY,
                },
            });
            const raw = existingSetting?.valueJson;
            const prevLogs = Array.isArray(raw?.logs) ? raw.logs : [];
            const nextLogs = [cloneDeliveryLog(log), ...prevLogs].slice(0, MAX_PERSISTED_DELIVERY_LOGS_PER_TENANT);
            await db.setting.upsert({
                where: {
                    scope_scopeId_key: {
                        scope: "TENANT",
                        scopeId: tenantId,
                        key: DELIVERY_LOGS_KEY,
                    },
                },
                create: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: COMMERCE_WEBHOOK_SETTING_GROUP,
                    key: DELIVERY_LOGS_KEY,
                    valueType: "json",
                    valueJson: { schemaVersion: 1, logs: nextLogs },
                    isSecret: false,
                },
                update: {
                    group: COMMERCE_WEBHOOK_SETTING_GROUP,
                    valueJson: { schemaVersion: 1, logs: nextLogs },
                },
            });
        }
        catch {
            // Best-effort DB write; in-memory telemetry stays intact
        }
    }
    async listDeliveryLogs(tenantId, provider, limit) {
        const capped = clampLimit(limit);
        const memLogs = await this.memory.listDeliveryLogs(tenantId, provider, MAX_DELIVERY_LOGS_PER_TENANT);
        const mergedById = new Map();
        for (const log of memLogs) {
            mergedById.set(log.id, log);
        }
        try {
            const db = getDb();
            const setting = await db.setting?.findFirst?.({
                where: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: COMMERCE_WEBHOOK_SETTING_GROUP,
                    key: DELIVERY_LOGS_KEY,
                },
            });
            const raw = setting?.valueJson;
            const dbLogs = Array.isArray(raw?.logs) ? raw.logs : [];
            for (const entry of dbLogs) {
                if (entry &&
                    entry.tenantId === tenantId &&
                    (!provider || entry.provider === provider) &&
                    !mergedById.has(entry.id)) {
                    mergedById.set(entry.id, cloneDeliveryLog(entry));
                }
            }
        }
        catch {
            // Return in-memory logs on DB read error
        }
        return Array.from(mergedById.values())
            .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
            .slice(0, capped);
    }
}
exports.PrismaCommerceWebhookStore = PrismaCommerceWebhookStore;
// ─── CommerceWebhookService ─────────────────────────────────────────────────
class CommerceWebhookService {
    static store = new PrismaCommerceWebhookStore();
    static dnsLookupOverride = undefined;
    static setStore(store) {
        this.store = store;
    }
    static resetStore() {
        this.store = new PrismaCommerceWebhookStore();
    }
    static setDnsLookup(dnsLookup) {
        this.dnsLookupOverride = dnsLookup;
    }
    static resetDnsLookup() {
        this.dnsLookupOverride = undefined;
    }
    static computeBase64HmacSha256 = computeBase64HmacSha256;
    static verifyBase64HmacSha256 = verifyBase64HmacSha256;
    /**
     * Validates a tenant-supplied Shopify or WooCommerce store URL through
     * `assertSafeOutboundUrl` from `SsrfGuardService`.
     *
     * - Normalizes `https://` prefix for schemeless Shopify `*.myshopify.com` domains
     *   (and valid Shopify store handles when `provider === "shopify"`).
     * - Strictly rejects loopback (`127.0.0.0/8`, `::1`), RFC-1918 private networks,
     *   link-local/IMDS (`169.254.169.254`, `fd00:ec2::254`), invalid schemes (`http:`,
     *   `ftp:`, `file:`), embedded credentials, internal hostnames, and DNS rebinding.
     */
    static async validateStoreUrl(rawUrl, options = {}) {
        if (typeof rawUrl !== "string") {
            throw new ssrf_guard_service_1.SsrfGuardError("INVALID_URL", "Store URL must be a string.");
        }
        const trimmed = rawUrl.trim();
        if (!trimmed) {
            throw new ssrf_guard_service_1.SsrfGuardError("INVALID_URL", "Store URL cannot be empty.");
        }
        if (trimmed.startsWith("//")) {
            throw new ssrf_guard_service_1.SsrfGuardError("INVALID_URL", "Protocol-relative store URLs are not permitted; specify an explicit https:// URL.");
        }
        const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
        let candidate = trimmed;
        if (!hasScheme) {
            if (/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.myshopify\.com(?:\/.*)?$/i.test(trimmed)) {
                candidate = `https://${trimmed}`;
            }
            else if (options.provider === "shopify" &&
                /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(trimmed)) {
                const lowered = trimmed.toLowerCase();
                const isNumericOrReserved = RESERVED_SINGLE_LABEL_HOSTS.has(lowered) ||
                    /^(0x[0-9a-f]+|0[0-7]+|[0-9]+)$/i.test(lowered);
                candidate = isNumericOrReserved
                    ? `https://${lowered}`
                    : `https://${lowered}.myshopify.com`;
            }
        }
        const { provider: _provider, ...ssrfOpts } = options;
        const effectiveOptions = {
            ...ssrfOpts,
            allowHttpInDev: false,
            dnsLookup: ssrfOpts.dnsLookup ?? this.dnsLookupOverride,
        };
        const safeResult = await (0, ssrf_guard_service_1.assertSafeOutboundUrl)(candidate, effectiveOptions);
        return {
            ...safeResult,
            normalizedUrl: safeResult.url.replace(/\/+$/, ""),
            normalizedDomain: safeResult.hostname,
        };
    }
    /**
     * Verifies, deduplicates, logs, and normalizes an inbound Shopify or WooCommerce webhook event.
     *
     * Security invariants:
     * 1. Constant-time Base64 HMAC-SHA256 verification executes FIRST before touching the idempotency ledger
     *    so forged requests cannot poison legitimate delivery IDs.
     * 2. Missing/empty webhook secrets or mismatched signatures fail closed with HTTP 401.
     * 3. Idempotency key `${provider}:${tenantId}:${deliveryId}` prevents duplicate order creation on replays.
     * 4. Audit logs store strictly sanitized telemetry (zero secrets, zero raw payment/card data).
     */
    static async ingestWebhookEvent(input) {
        const provider = assertValidProvider(input.provider);
        const tenantId = assertValidTenantId(input.tenantId);
        if (typeof input.rawBody !== "string" && !Buffer.isBuffer(input.rawBody)) {
            throw new CommerceWebhookError("Webhook rawBody is required.", 400, "INVALID_RAW_BODY");
        }
        const receivedAt = new Date().toISOString();
        const defaultTopic = provider === "shopify" ? "orders/create" : "order.created";
        const topic = toSafeStringOrNull(input.topic, 80) || defaultTopic;
        const rawDeliveryId = toSafeStringOrNull(input.deliveryId, 128);
        const deliveryId = rawDeliveryId ||
            `sha256-${crypto_1.default.createHash("sha256").update(input.rawBody).digest("hex").slice(0, 32)}`;
        const idempotencyKey = `${provider}:${tenantId}:${deliveryId}`;
        const storeDomain = sanitizeStoreDomain(input.storeDomain);
        const hasSecret = typeof input.webhookSecret === "string" && input.webhookSecret.trim().length > 0;
        const signatureValid = hasSecret && verifyBase64HmacSha256(input.rawBody, input.signatureHeader, input.webhookSecret);
        if (!signatureValid) {
            const errorCode = hasSecret ? "INVALID_WEBHOOK_SIGNATURE" : "WEBHOOK_SECRET_NOT_CONFIGURED";
            const errorMsg = hasSecret
                ? `Invalid ${provider} webhook Base64 HMAC-SHA256 signature.`
                : `Webhook signing secret is not configured for ${provider} in this workspace.`;
            await this.store.appendDeliveryLog(tenantId, {
                id: `cwh_${crypto_1.default.randomUUID()}`,
                tenantId,
                provider,
                deliveryId,
                idempotencyKey,
                topic,
                status: "rejected",
                signatureVerified: false,
                duplicate: false,
                entityType: detectEntityType(topic, {}),
                externalId: null,
                orderNumber: null,
                currency: null,
                totalAmount: null,
                lineItemCount: 0,
                storeDomain,
                errorCode,
                receivedAt,
            });
            throw new CommerceWebhookError(errorMsg, 401, errorCode);
        }
        // Check idempotency ledger strictly AFTER signature verification passes
        const existing = await this.store.getProcessedDelivery(tenantId, idempotencyKey);
        if (existing) {
            await this.store.appendDeliveryLog(tenantId, {
                id: `cwh_${crypto_1.default.randomUUID()}`,
                tenantId,
                provider,
                deliveryId,
                idempotencyKey,
                topic,
                status: "duplicate",
                signatureVerified: true,
                duplicate: true,
                entityType: existing.event.entityType,
                externalId: existing.event.externalId,
                orderNumber: existing.event.orderNumber,
                currency: existing.event.currency,
                totalAmount: existing.event.totalAmount,
                lineItemCount: existing.event.lineItemCount,
                storeDomain,
                errorCode: null,
                receivedAt,
            });
            return {
                accepted: true,
                duplicate: true,
                provider,
                tenantId,
                deliveryId,
                idempotencyKey,
                topic,
                signatureVerified: true,
                receivedAt,
                event: existing.event,
            };
        }
        const payloadObj = parsePayloadObject(input.rawBody, input.payload);
        const normalizedEvent = normalizeCommerceEvent(provider, topic, payloadObj, receivedAt);
        await this.store.recordProcessedDelivery(tenantId, {
            idempotencyKey,
            provider,
            tenantId,
            deliveryId,
            topic,
            processedAt: receivedAt,
            event: normalizedEvent,
        });
        await this.store.appendDeliveryLog(tenantId, {
            id: `cwh_${crypto_1.default.randomUUID()}`,
            tenantId,
            provider,
            deliveryId,
            idempotencyKey,
            topic,
            status: "processed",
            signatureVerified: true,
            duplicate: false,
            entityType: normalizedEvent.entityType,
            externalId: normalizedEvent.externalId,
            orderNumber: normalizedEvent.orderNumber,
            currency: normalizedEvent.currency,
            totalAmount: normalizedEvent.totalAmount,
            lineItemCount: normalizedEvent.lineItemCount,
            storeDomain,
            errorCode: null,
            receivedAt,
        });
        return {
            accepted: true,
            duplicate: false,
            provider,
            tenantId,
            deliveryId,
            idempotencyKey,
            topic,
            signatureVerified: true,
            receivedAt,
            event: normalizedEvent,
        };
    }
    /**
     * Lists tenant-scoped sanitized webhook delivery telemetry logs.
     */
    static async listDeliveryLogs(tenantId, provider, limit = 50) {
        const validTenantId = assertValidTenantId(tenantId);
        if (provider !== undefined) {
            assertValidProvider(provider);
        }
        return this.store.listDeliveryLogs(validTenantId, provider, limit);
    }
}
exports.CommerceWebhookService = CommerceWebhookService;
