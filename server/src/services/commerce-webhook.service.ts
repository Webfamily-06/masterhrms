import crypto from "crypto";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import { timingSafeEqualString } from "../lib/crypto-config";
import {
  assertSafeOutboundUrl,
  SsrfGuardError,
  type DnsLookupFn,
  type SafeOutboundUrlResult,
  type SsrfGuardOptions,
} from "./security/ssrf-guard.service";

function getDb() {
  return rawPrisma || proxiedPrisma;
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

export type CommerceProvider = "shopify" | "woocommerce";

export type CommerceDeliveryStatus = "processed" | "duplicate" | "rejected";

export type CommerceEntityType = "order" | "product" | "other";

export class CommerceWebhookError extends Error {
  public readonly statusCode: number;
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, statusCode = 400, code = "COMMERCE_WEBHOOK_ERROR") {
    super(message);
    this.name = "CommerceWebhookError";
    this.statusCode = statusCode;
    this.status = statusCode;
    this.code = code;
    Object.setPrototypeOf(this, CommerceWebhookError.prototype);
  }
}

export interface CommerceStoreUrlOptions extends SsrfGuardOptions {
  provider?: CommerceProvider;
}

export interface ValidatedStoreUrlResult extends SafeOutboundUrlResult {
  normalizedUrl: string;
  normalizedDomain: string;
}

export interface NormalizedCommerceLineItem {
  sku: string | null;
  title: string;
  quantity: number;
  unitPrice: number;
}

export interface NormalizedCommerceEvent {
  provider: CommerceProvider;
  topic: string;
  entityType: CommerceEntityType;
  externalId: string | null;
  orderNumber: string | null;
  invoiceRef: string | null;
  currency: string | null;
  totalAmount: number | null;
  financialStatus: string | null;
  fulfillmentStatus: string | null;
  lineItemCount: number;
  lineItems: NormalizedCommerceLineItem[];
  productTitle: string | null;
  sku: string | null;
  price: number | null;
  occurredAt: string;
}

export interface CommerceWebhookDeliveryLog {
  id: string;
  tenantId: string;
  provider: CommerceProvider;
  deliveryId: string;
  idempotencyKey: string;
  topic: string;
  status: CommerceDeliveryStatus;
  signatureVerified: boolean;
  duplicate: boolean;
  entityType: CommerceEntityType;
  externalId: string | null;
  orderNumber: string | null;
  currency: string | null;
  totalAmount: number | null;
  lineItemCount: number;
  storeDomain: string | null;
  errorCode: string | null;
  receivedAt: string;
}

export interface ProcessedCommerceDelivery {
  idempotencyKey: string;
  provider: CommerceProvider;
  tenantId: string;
  deliveryId: string;
  topic: string;
  processedAt: string;
  event: NormalizedCommerceEvent;
}

export interface IngestCommerceWebhookInput {
  provider: CommerceProvider;
  tenantId: string;
  deliveryId?: string;
  topic?: string;
  rawBody: Buffer | string;
  signatureHeader: string;
  webhookSecret: string;
  payload?: Record<string, unknown> | null;
  storeDomain?: string;
}

export interface IngestCommerceWebhookResult {
  accepted: true;
  duplicate: boolean;
  provider: CommerceProvider;
  tenantId: string;
  deliveryId: string;
  idempotencyKey: string;
  topic: string;
  signatureVerified: true;
  receivedAt: string;
  event: NormalizedCommerceEvent;
}

export interface CommerceWebhookStore {
  getProcessedDelivery(
    tenantId: string,
    idempotencyKey: string
  ): Promise<ProcessedCommerceDelivery | null>;
  recordProcessedDelivery(
    tenantId: string,
    record: ProcessedCommerceDelivery
  ): Promise<void>;
  appendDeliveryLog(
    tenantId: string,
    log: CommerceWebhookDeliveryLog
  ): Promise<void>;
  listDeliveryLogs(
    tenantId: string,
    provider?: CommerceProvider,
    limit?: number
  ): Promise<CommerceWebhookDeliveryLog[]>;
}

// ─── Cryptographic Base64 HMAC-SHA256 Helpers ───────────────────────────────

/**
 * Computes a standard Base64-encoded HMAC-SHA256 digest (used by both
 * Shopify `X-Shopify-Hmac-Sha256` and WooCommerce `X-WC-Webhook-Signature`).
 */
export function computeBase64HmacSha256(rawBody: Buffer | string, secret: string): string {
  if (typeof rawBody !== "string" && !Buffer.isBuffer(rawBody)) {
    throw new CommerceWebhookError("Webhook rawBody must be a Buffer or string.", 400, "INVALID_RAW_BODY");
  }
  if (typeof secret !== "string" || secret.trim().length === 0) {
    throw new CommerceWebhookError(
      "Webhook signing secret must be a non-empty string.",
      401,
      "WEBHOOK_SECRET_NOT_CONFIGURED"
    );
  }
  return crypto.createHmac("sha256", secret).update(rawBody).digest("base64");
}

/**
 * Verifies a Base64-encoded HMAC-SHA256 webhook signature in constant time
 * via `timingSafeEqualString` from `server/src/lib/crypto-config.ts`.
 *
 * Strictly fails closed on empty/missing secrets, missing signatures, or invalid body types.
 */
export function verifyBase64HmacSha256(
  rawBody: Buffer | string,
  signatureHeader: string,
  secret: string
): boolean {
  if (
    (typeof rawBody !== "string" && !Buffer.isBuffer(rawBody)) ||
    typeof signatureHeader !== "string" ||
    typeof secret !== "string" ||
    secret.trim().length === 0
  ) {
    return false;
  }

  const trimmedSignature = signatureHeader.trim();
  if (!trimmedSignature) {
    return false;
  }

  const expectedDigest = crypto.createHmac("sha256", secret).update(rawBody).digest("base64");
  return timingSafeEqualString(trimmedSignature, expectedDigest);
}

// ─── Payload Parsing & Sanitization Helpers ─────────────────────────────────

function assertValidTenantId(tenantId: string): string {
  const normalized = typeof tenantId === "string" ? tenantId.trim() : "";
  if (!normalized || normalized === "default") {
    throw new CommerceWebhookError(
      "Valid workspace tenantId is required.",
      400,
      "TENANT_REQUIRED"
    );
  }
  return normalized;
}

function assertValidProvider(provider: unknown): CommerceProvider {
  if (provider === "shopify" || provider === "woocommerce") {
    return provider;
  }
  throw new CommerceWebhookError(
    `Unsupported commerce webhook provider '${String(provider)}'.`,
    400,
    "UNSUPPORTED_PROVIDER"
  );
}

function parseNumericOrNull(value: unknown): number | null {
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

function toSafeStringOrNull(value: unknown, maxLen = 128): string | null {
  if (value === null || value === undefined) return null;
  const str = String(value).trim();
  if (!str) return null;
  return str.length > maxLen ? str.slice(0, maxLen) : str;
}

function sanitizeStoreDomain(storeDomain?: string): string | null {
  if (typeof storeDomain !== "string") return null;
  const trimmed = storeDomain.trim().toLowerCase();
  if (!trimmed) return null;
  return trimmed
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .slice(0, 253) || null;
}

function parsePayloadObject(
  rawBody: Buffer | string,
  payload?: Record<string, unknown> | null
): Record<string, unknown> {
  if (payload && typeof payload === "object" && !Array.isArray(payload) && !Buffer.isBuffer(payload)) {
    return payload;
  }
  try {
    const text = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : rawBody;
    const parsed = text.trim() ? JSON.parse(text) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Non-JSON payloads degrade cleanly to empty object while preserving verified signature metadata
  }
  return {};
}

function detectEntityType(topic: string, data: Record<string, unknown>): CommerceEntityType {
  const lowered = topic.toLowerCase();
  if (lowered.includes("product")) {
    return "product";
  }
  if (
    lowered.includes("order") ||
    lowered.includes("refund") ||
    lowered.includes("checkout")
  ) {
    return "order";
  }
  if (
    Array.isArray(data.line_items) ||
    data.order_number !== undefined ||
    data.total_price !== undefined ||
    data.total !== undefined
  ) {
    return "order";
  }
  if (Array.isArray(data.variants) || data.sku !== undefined) {
    return "product";
  }
  return "other";
}

function extractSanitizedLineItems(data: Record<string, unknown>): NormalizedCommerceLineItem[] {
  if (!Array.isArray(data.line_items)) {
    return [];
  }
  return data.line_items.slice(0, 100).map((rawItem: any) => {
    const quantityRaw = Number(rawItem?.quantity ?? 1);
    const quantity = Number.isFinite(quantityRaw) && quantityRaw > 0 ? Math.floor(quantityRaw) : 1;
    const unitPrice = parseNumericOrNull(rawItem?.price ?? rawItem?.subtotal) ?? 0;
    return {
      sku: toSafeStringOrNull(rawItem?.sku, 96),
      title:
        toSafeStringOrNull(rawItem?.title ?? rawItem?.name, 160) || "Commerce Line Item",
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
function normalizeCommerceEvent(
  provider: CommerceProvider,
  topic: string,
  data: Record<string, unknown>,
  receivedAt: string
): NormalizedCommerceEvent {
  const entityType = detectEntityType(topic, data);
  const externalId = toSafeStringOrNull(data.id ?? data.order_id ?? data.product_id, 64);
  const lineItems = entityType === "order" ? extractSanitizedLineItems(data) : [];

  if (provider === "shopify") {
    const rawOrderNumber = data.name ?? (data.order_number !== undefined ? `#${data.order_number}` : null);
    const orderNumber = entityType === "order" ? toSafeStringOrNull(rawOrderNumber, 64) : null;
    const invoiceKey = toSafeStringOrNull(data.order_number ?? data.id, 64);
    const invoiceRef = entityType === "order" && invoiceKey ? `SO_SHOPIFY_${invoiceKey}` : null;
    const firstVariant = Array.isArray(data.variants) ? (data.variants[0] as Record<string, unknown> | undefined) : undefined;

    return {
      provider,
      topic,
      entityType,
      externalId,
      orderNumber,
      invoiceRef,
      currency: toSafeStringOrNull(data.currency ?? data.presentment_currency, 16),
      totalAmount:
        entityType === "order"
          ? parseNumericOrNull(data.total_price ?? data.current_total_price ?? data.subtotal_price)
          : null,
      financialStatus: toSafeStringOrNull(data.financial_status, 40),
      fulfillmentStatus: toSafeStringOrNull(data.fulfillment_status, 40),
      lineItemCount: lineItems.length,
      lineItems,
      productTitle: entityType === "product" ? toSafeStringOrNull(data.title, 160) : null,
      sku:
        entityType === "product"
          ? toSafeStringOrNull(data.sku ?? firstVariant?.sku, 96)
          : null,
      price:
        entityType === "product"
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
    price:
      entityType === "product"
        ? parseNumericOrNull(data.price ?? data.regular_price)
        : null,
    occurredAt:
      toSafeStringOrNull(data.date_modified_gmt ?? data.date_created_gmt ?? data.date_created, 64) ||
      receivedAt,
  };
}

function cloneDeliveryLog(log: CommerceWebhookDeliveryLog): CommerceWebhookDeliveryLog {
  return { ...log };
}

function cloneProcessedDelivery(record: ProcessedCommerceDelivery): ProcessedCommerceDelivery {
  return {
    ...record,
    event: {
      ...record.event,
      lineItems: record.event.lineItems.map((item) => ({ ...item })),
    },
  };
}

function clampLimit(limit?: number): number {
  if (typeof limit !== "number" || !Number.isFinite(limit)) {
    return 50;
  }
  return Math.max(1, Math.min(200, Math.floor(limit)));
}

// ─── Storage Implementations (InMemory & Prisma-Backed) ─────────────────────

export class InMemoryCommerceWebhookStore implements CommerceWebhookStore {
  private readonly processedByTenant = new Map<string, Map<string, ProcessedCommerceDelivery>>();
  private readonly logsByTenant = new Map<string, CommerceWebhookDeliveryLog[]>();

  async getProcessedDelivery(
    tenantId: string,
    idempotencyKey: string
  ): Promise<ProcessedCommerceDelivery | null> {
    const tenantMap = this.processedByTenant.get(tenantId);
    const existing = tenantMap?.get(idempotencyKey);
    return existing ? cloneProcessedDelivery(existing) : null;
  }

  async recordProcessedDelivery(
    tenantId: string,
    record: ProcessedCommerceDelivery
  ): Promise<void> {
    let tenantMap = this.processedByTenant.get(tenantId);
    if (!tenantMap) {
      tenantMap = new Map();
      this.processedByTenant.set(tenantId, tenantMap);
    }
    tenantMap.set(record.idempotencyKey, cloneProcessedDelivery(record));
    while (tenantMap.size > MAX_IDEMPOTENCY_KEYS_PER_TENANT) {
      const oldestKey = tenantMap.keys().next().value;
      if (oldestKey === undefined) break;
      tenantMap.delete(oldestKey);
    }
  }

  async appendDeliveryLog(
    tenantId: string,
    log: CommerceWebhookDeliveryLog
  ): Promise<void> {
    const list = this.logsByTenant.get(tenantId) || [];
    list.unshift(cloneDeliveryLog(log));
    if (list.length > MAX_DELIVERY_LOGS_PER_TENANT) {
      list.length = MAX_DELIVERY_LOGS_PER_TENANT;
    }
    this.logsByTenant.set(tenantId, list);
  }

  async listDeliveryLogs(
    tenantId: string,
    provider?: CommerceProvider,
    limit?: number
  ): Promise<CommerceWebhookDeliveryLog[]> {
    const capped = clampLimit(limit);
    const list = this.logsByTenant.get(tenantId) || [];
    const filtered = provider
      ? list.filter((entry) => entry.tenantId === tenantId && entry.provider === provider)
      : list.filter((entry) => entry.tenantId === tenantId);
    return filtered.slice(0, capped).map(cloneDeliveryLog);
  }

  clear(): void {
    this.processedByTenant.clear();
    this.logsByTenant.clear();
  }
}

export class PrismaCommerceWebhookStore implements CommerceWebhookStore {
  private readonly memory = new InMemoryCommerceWebhookStore();
  private readonly hydratedTenants = new Set<string>();

  private async hydrateLedger(tenantId: string): Promise<void> {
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
      const raw = setting?.valueJson as any;
      const entries: ProcessedCommerceDelivery[] = Array.isArray(raw?.entries) ? raw.entries : [];
      for (const entry of entries) {
        if (entry && entry.tenantId === tenantId && typeof entry.idempotencyKey === "string") {
          await this.memory.recordProcessedDelivery(tenantId, entry);
        }
      }
    } catch {
      // Fall back gracefully to in-memory cache when DB is unavailable
    }
  }

  async getProcessedDelivery(
    tenantId: string,
    idempotencyKey: string
  ): Promise<ProcessedCommerceDelivery | null> {
    const memHit = await this.memory.getProcessedDelivery(tenantId, idempotencyKey);
    if (memHit) return memHit;
    await this.hydrateLedger(tenantId);
    return this.memory.getProcessedDelivery(tenantId, idempotencyKey);
  }

  async recordProcessedDelivery(
    tenantId: string,
    record: ProcessedCommerceDelivery
  ): Promise<void> {
    await this.hydrateLedger(tenantId);
    await this.memory.recordProcessedDelivery(tenantId, record);

    try {
      const db = getDb();
      if (!db.setting?.findFirst || !db.setting?.upsert) return;
      const existingSetting = await db.setting.findFirst({
        where: {
          scope: "TENANT",
          scopeId: tenantId,
          group: COMMERCE_WEBHOOK_SETTING_GROUP,
          key: IDEMPOTENCY_LEDGER_KEY,
        },
      });
      const raw = existingSetting?.valueJson as any;
      const prevEntries: ProcessedCommerceDelivery[] = Array.isArray(raw?.entries)
        ? raw.entries.filter((e: any) => e && e.idempotencyKey !== record.idempotencyKey)
        : [];
      const nextEntries = [...prevEntries, cloneProcessedDelivery(record)].slice(
        -MAX_IDEMPOTENCY_KEYS_PER_TENANT
      );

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
          valueJson: { schemaVersion: 1, entries: nextEntries } as any,
          isSecret: false,
        },
        update: {
          group: COMMERCE_WEBHOOK_SETTING_GROUP,
          valueJson: { schemaVersion: 1, entries: nextEntries } as any,
        },
      });
    } catch {
      // Write-through persistence is best-effort; in-memory store guarantees runtime deduplication
    }
  }

  async appendDeliveryLog(
    tenantId: string,
    log: CommerceWebhookDeliveryLog
  ): Promise<void> {
    await this.memory.appendDeliveryLog(tenantId, log);

    try {
      const db = getDb();
      if (!db.setting?.findFirst || !db.setting?.upsert) return;
      const existingSetting = await db.setting.findFirst({
        where: {
          scope: "TENANT",
          scopeId: tenantId,
          group: COMMERCE_WEBHOOK_SETTING_GROUP,
          key: DELIVERY_LOGS_KEY,
        },
      });
      const raw = existingSetting?.valueJson as any;
      const prevLogs: CommerceWebhookDeliveryLog[] = Array.isArray(raw?.logs) ? raw.logs : [];
      const nextLogs = [cloneDeliveryLog(log), ...prevLogs].slice(
        0,
        MAX_PERSISTED_DELIVERY_LOGS_PER_TENANT
      );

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
          valueJson: { schemaVersion: 1, logs: nextLogs } as any,
          isSecret: false,
        },
        update: {
          group: COMMERCE_WEBHOOK_SETTING_GROUP,
          valueJson: { schemaVersion: 1, logs: nextLogs } as any,
        },
      });
    } catch {
      // Best-effort DB write; in-memory telemetry stays intact
    }
  }

  async listDeliveryLogs(
    tenantId: string,
    provider?: CommerceProvider,
    limit?: number
  ): Promise<CommerceWebhookDeliveryLog[]> {
    const capped = clampLimit(limit);
    const memLogs = await this.memory.listDeliveryLogs(tenantId, provider, MAX_DELIVERY_LOGS_PER_TENANT);
    const mergedById = new Map<string, CommerceWebhookDeliveryLog>();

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
      const raw = setting?.valueJson as any;
      const dbLogs: CommerceWebhookDeliveryLog[] = Array.isArray(raw?.logs) ? raw.logs : [];
      for (const entry of dbLogs) {
        if (
          entry &&
          entry.tenantId === tenantId &&
          (!provider || entry.provider === provider) &&
          !mergedById.has(entry.id)
        ) {
          mergedById.set(entry.id, cloneDeliveryLog(entry));
        }
      }
    } catch {
      // Return in-memory logs on DB read error
    }

    return Array.from(mergedById.values())
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
      .slice(0, capped);
  }
}

// ─── CommerceWebhookService ─────────────────────────────────────────────────

export class CommerceWebhookService {
  private static store: CommerceWebhookStore = new PrismaCommerceWebhookStore();
  private static dnsLookupOverride: DnsLookupFn | undefined = undefined;

  static setStore(store: CommerceWebhookStore): void {
    this.store = store;
  }

  static resetStore(): void {
    this.store = new PrismaCommerceWebhookStore();
  }

  static setDnsLookup(dnsLookup: DnsLookupFn | undefined): void {
    this.dnsLookupOverride = dnsLookup;
  }

  static resetDnsLookup(): void {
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
  static async validateStoreUrl(
    rawUrl: string,
    options: CommerceStoreUrlOptions = {}
  ): Promise<ValidatedStoreUrlResult> {
    if (typeof rawUrl !== "string") {
      throw new SsrfGuardError("INVALID_URL", "Store URL must be a string.");
    }

    const trimmed = rawUrl.trim();
    if (!trimmed) {
      throw new SsrfGuardError("INVALID_URL", "Store URL cannot be empty.");
    }

    if (trimmed.startsWith("//")) {
      throw new SsrfGuardError(
        "INVALID_URL",
        "Protocol-relative store URLs are not permitted; specify an explicit https:// URL."
      );
    }

    const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
    let candidate = trimmed;

    if (!hasScheme) {
      if (/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.myshopify\.com(?:\/.*)?$/i.test(trimmed)) {
        candidate = `https://${trimmed}`;
      } else if (
        options.provider === "shopify" &&
        /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(trimmed)
      ) {
        const lowered = trimmed.toLowerCase();
        const isNumericOrReserved =
          RESERVED_SINGLE_LABEL_HOSTS.has(lowered) ||
          /^(0x[0-9a-f]+|0[0-7]+|[0-9]+)$/i.test(lowered);
        candidate = isNumericOrReserved
          ? `https://${lowered}`
          : `https://${lowered}.myshopify.com`;
      }
    }

    const { provider: _provider, ...ssrfOpts } = options;
    const effectiveOptions: SsrfGuardOptions = {
      ...ssrfOpts,
      allowHttpInDev: false,
      dnsLookup: ssrfOpts.dnsLookup ?? this.dnsLookupOverride,
    };

    const safeResult = await assertSafeOutboundUrl(candidate, effectiveOptions);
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
  static async ingestWebhookEvent(
    input: IngestCommerceWebhookInput
  ): Promise<IngestCommerceWebhookResult> {
    const provider = assertValidProvider(input.provider);
    const tenantId = assertValidTenantId(input.tenantId);

    if (typeof input.rawBody !== "string" && !Buffer.isBuffer(input.rawBody)) {
      throw new CommerceWebhookError("Webhook rawBody is required.", 400, "INVALID_RAW_BODY");
    }

    const receivedAt = new Date().toISOString();
    const defaultTopic = provider === "shopify" ? "orders/create" : "order.created";
    const topic = toSafeStringOrNull(input.topic, 80) || defaultTopic;
    const rawDeliveryId = toSafeStringOrNull(input.deliveryId, 128);
    const deliveryId =
      rawDeliveryId ||
      `sha256-${crypto.createHash("sha256").update(input.rawBody).digest("hex").slice(0, 32)}`;
    const idempotencyKey = `${provider}:${tenantId}:${deliveryId}`;
    const storeDomain = sanitizeStoreDomain(input.storeDomain);

    const hasSecret =
      typeof input.webhookSecret === "string" && input.webhookSecret.trim().length > 0;
    const signatureValid =
      hasSecret && verifyBase64HmacSha256(input.rawBody, input.signatureHeader, input.webhookSecret);

    if (!signatureValid) {
      const errorCode = hasSecret ? "INVALID_WEBHOOK_SIGNATURE" : "WEBHOOK_SECRET_NOT_CONFIGURED";
      const errorMsg = hasSecret
        ? `Invalid ${provider} webhook Base64 HMAC-SHA256 signature.`
        : `Webhook signing secret is not configured for ${provider} in this workspace.`;

      await this.store.appendDeliveryLog(tenantId, {
        id: `cwh_${crypto.randomUUID()}`,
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
        id: `cwh_${crypto.randomUUID()}`,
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
      id: `cwh_${crypto.randomUUID()}`,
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
  static async listDeliveryLogs(
    tenantId: string,
    provider?: CommerceProvider,
    limit = 50
  ): Promise<CommerceWebhookDeliveryLog[]> {
    const validTenantId = assertValidTenantId(tenantId);
    if (provider !== undefined) {
      assertValidProvider(provider);
    }
    return this.store.listDeliveryLogs(validTenantId, provider, limit);
  }
}
