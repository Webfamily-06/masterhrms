import crypto from "crypto";
import Decimal from "decimal.js";
import { prisma as proxiedPrisma, rawPrisma } from "../../prisma";
import { CredentialVaultService } from "../security/credential-vault.service";
import { HtmlSanitizerService } from "../security/html-sanitizer.service";
import {
  ALL_93_WORKDO_INDUSTRIAL_PACKS,
  ARCHETYPE_METADATA,
  BLUEPRINT_BY_SLUG,
  VERTICAL_PACK_ARCHETYPES,
  VERTICAL_PACK_FIELD_TYPES,
  VerticalPackArchetype,
  VerticalPackBindings,
  VerticalPackBlueprint,
  VerticalPackDeliveryMode,
  VerticalPackEntitySchema,
  VerticalPackFieldDef,
  VerticalPackFieldType,
  VerticalPackStateMachine,
  VerticalPackStorefrontItem,
  VerticalPackStorefrontTemplate,
} from "./vertical-pack-blueprints";

/**
 * MASTERHRMS — Phase 8 Declarative Composable Vertical Pack Engine
 *
 * Powers all 93 WorkDo Industrial Solutions (18 Tier-1 Dedicated Suites + 75 Composable
 * Long-Tail Verticals) plus tenant-authored custom vertical packs:
 *  1. Dynamic custom entity schema validation (`string`, `number`, `decimal` via Decimal.js,
 *     `boolean`, `date`, `email`, `enum`, `employee_ref`) with prototype-pollution guards.
 *  2. XSS sanitization on all string inputs via `HtmlSanitizerService`.
 *  3. AES-256-GCM Vault encryption on all `sensitive: true` fields bound to
 *     `${tenantId}:vpack:${packSlug}:${entityKey}:${recordId}` AAD (masked on list views;
 *     explicitly decrypted only on authorized sensitive-view requests).
 *  4. Declarative state-machine transition validation (`HTTP 422 INVALID_STATE_TRANSITION`)
 *     with audit trail and automatic `accountingPostingPreview` emission on `autoInvoiceOnStates`.
 *  5. Public Storefront & QR Booking intake with zero PII / secret / GL leakage.
 */

export const VERTICAL_PACK_SETTING_GROUP = "vertical_pack_engine";
const KEY_VERTICAL_PACK_STATE = "vertical_pack_engine_state";

const FORBIDDEN_KEYS = new Set([
  "__proto__",
  "constructor",
  "prototype",
  "toString",
  "valueOf",
  "hasOwnProperty",
]);

const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,99}$/;
const IDENTIFIER_REGEX = /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;
const DATE_PREFIX_REGEX = /^\d{4}-\d{2}-\d{2}(?:[T\s].*)?$/;

function getDb(): any {
  return (rawPrisma || proxiedPrisma) as any;
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// ─── Error Taxonomy ──────────────────────────────────────────────────────────

export type VerticalPackErrorCode =
  | "INVALID_TENANT"
  | "INVALID_PACK_SCHEMA"
  | "INVALID_RECORD_DATA"
  | "BLUEPRINT_NOT_FOUND"
  | "PACK_NOT_INSTALLED"
  | "ENTITY_NOT_FOUND"
  | "RECORD_NOT_FOUND"
  | "STOREFRONT_NOT_AVAILABLE"
  | "PACK_ALREADY_INSTALLED"
  | "TIER1_USE_DEDICATED_SUITE"
  | "INVALID_STATE_TRANSITION";

export class VerticalPackError extends Error {
  public readonly code: VerticalPackErrorCode;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: VerticalPackErrorCode,
    message: string,
    statusCode = 400,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "VerticalPackError";
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

// ─── Runtime Types ───────────────────────────────────────────────────────────

export interface VerticalPackBlueprintSummary {
  slug: string;
  name: string;
  headline: string;
  archetype: VerticalPackArchetype;
  archetypeLabel: string;
  deliveryMode: VerticalPackDeliveryMode;
  dedicatedRoute?: string;
  icon: string;
  tags: string[];
  entityCount: number;
  entities: Array<{
    key: string;
    label: string;
    fieldCount: number;
    stateCount: number;
    hasSensitiveFields: boolean;
  }>;
  storefrontEnabled: boolean;
  bindings: VerticalPackBindings;
}

export interface CatalogBlueprintsResult {
  packs: VerticalPackBlueprintSummary[];
  filteredTotal: number;
  total: number;
  tier1Count: number;
  composableCount: number;
  archetypeCounts: Record<VerticalPackArchetype, number>;
  archetypeMeta: typeof ARCHETYPE_METADATA;
}

export interface InstalledVerticalPack extends VerticalPackBlueprint {
  tenantId: string;
  source: "blueprint" | "custom";
  version: number;
  installedAt: string;
  installedBy: string;
  qrBookingUrl: string | null;
}

export interface InstalledVerticalPackWithStats extends InstalledVerticalPack {
  recordCounts: Record<string, number>;
  totalRecords: number;
}

export interface PackRecordStateHistoryEntry {
  fromState: string | null;
  toState: string;
  note: string;
  actorId: string;
  timestamp: string;
}

export interface PackHrmsBindingSummary {
  employeeField: string;
  employeeRef: string | null;
  linked: boolean;
}

export interface PackAccountingBindingSummary {
  revenueAccount: string;
  expenseAccount: string;
  autoInvoiceOnStates: string[];
  currency: string;
  computedTotal: string | null;
  invoiceEligible: boolean;
}

export interface AccountingPostingPreview {
  referenceCode: string;
  packSlug: string;
  entityKey: string;
  triggerState: string;
  currency: string;
  amount: string;
  debitAccount: string;
  creditAccount: string;
  expenseAccount: string;
  generatedAt: string;
  memo: string;
}

export interface StoredPackRecord {
  id: string;
  code: string;
  tenantId: string;
  packSlug: string;
  entityKey: string;
  currentState: string;
  /** Strictly non-sensitive sanitized field values ONLY. Never contains plaintext secrets. */
  data: Record<string, string | number | boolean>;
  /** Safe masked preview of sensitive fields (e.g. "****...7890" or "****"). */
  maskedSensitiveFields: Record<string, string>;
  sensitiveFieldKeys: string[];
  hasSensitiveFields: boolean;
  /** AES-256-GCM envelope bound to `${tenantId}:vpack:${packSlug}:${entityKey}:${recordId}` AAD. */
  encryptedSensitiveEnvelope: string | null;
  computedTotal: string | null;
  hrmsBinding: PackHrmsBindingSummary;
  accountingBinding: PackAccountingBindingSummary;
  accountingPostings: AccountingPostingPreview[];
  stateHistory: PackRecordStateHistoryEntry[];
  source: "workspace" | "public_storefront";
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type SafePackRecord = Omit<StoredPackRecord, "encryptedSensitiveEnvelope">;

export interface DecryptedPackSensitiveView {
  recordId: string;
  recordCode: string;
  packSlug: string;
  entityKey: string;
  aadNamespace: string;
  fields: Record<string, unknown>;
  decryptedAt: string;
  accessedBy: string;
}

export interface TransitionPackRecordInput {
  targetState: string;
  note?: string;
  actor?: string;
}

export interface TransitionPackRecordResult {
  record: SafePackRecord;
  transition: PackRecordStateHistoryEntry;
  accountingPostingPreview: AccountingPostingPreview | null;
}

export interface PublicStorefrontView {
  tenantId: string;
  packSlug: string;
  packName: string;
  archetype: VerticalPackArchetype;
  title: string;
  tagline: string;
  ctaLabel: string;
  currency: string;
  primaryEntityKey: string;
  primaryEntityLabel: string;
  bookingFields: VerticalPackFieldDef[];
  catalogItems: VerticalPackStorefrontItem[];
  qrBookingUrl: string;
  qrSubmitUrl: string;
  qrPayload: string;
}

export interface PublicBookingConfirmation {
  confirmed: true;
  referenceCode: string;
  recordId: string;
  packSlug: string;
  packName: string;
  entityKey: string;
  status: string;
  computedTotal: string | null;
  currency: string;
  submittedAt: string;
  summary: Record<string, string | number | boolean>;
}

// ─── Tenant State & Persistence Store ────────────────────────────────────────

export interface VerticalPackTenantState {
  counters: {
    record: number;
  };
  installedPacks: InstalledVerticalPack[];
  /** Keyed by `${packSlug}::${entityKey}` */
  records: Record<string, StoredPackRecord[]>;
}

function createEmptyVerticalPackState(): VerticalPackTenantState {
  return {
    counters: {
      record: 0,
    },
    installedPacks: [],
    records: {},
  };
}

export interface VerticalPackStore {
  loadState(tenantId: string): Promise<VerticalPackTenantState>;
  saveState(
    tenantId: string,
    state: VerticalPackTenantState,
    actorId?: string | null
  ): Promise<void>;
}

export class PrismaVerticalPackStore implements VerticalPackStore {
  async loadState(tenantId: string): Promise<VerticalPackTenantState> {
    const db = getDb();
    if (!db?.setting?.findFirst) {
      return createEmptyVerticalPackState();
    }

    const row = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: VERTICAL_PACK_SETTING_GROUP,
        key: KEY_VERTICAL_PACK_STATE,
      },
    });

    if (!row?.valueJson || typeof row.valueJson !== "object") {
      return createEmptyVerticalPackState();
    }

    const payload = row.valueJson as any;
    const data = payload.data;
    if (!data || typeof data !== "object") {
      return createEmptyVerticalPackState();
    }

    const baseline = createEmptyVerticalPackState();
    return deepClone({
      counters: {
        ...baseline.counters,
        ...(data.counters || {}),
      },
      installedPacks: Array.isArray(data.installedPacks) ? data.installedPacks : [],
      records:
        data.records && typeof data.records === "object" && !Array.isArray(data.records)
          ? data.records
          : {},
    });
  }

  async saveState(
    tenantId: string,
    state: VerticalPackTenantState,
    actorId?: string | null
  ): Promise<void> {
    const db = getDb();
    if (!db?.setting) return;

    const valueJson = {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      data: deepClone(state),
    };

    if (typeof db.setting.upsert === "function") {
      await db.setting.upsert({
        where: {
          scope_scopeId_key: {
            scope: "TENANT",
            scopeId: tenantId,
            key: KEY_VERTICAL_PACK_STATE,
          },
        },
        create: {
          scope: "TENANT",
          scopeId: tenantId,
          group: VERTICAL_PACK_SETTING_GROUP,
          key: KEY_VERTICAL_PACK_STATE,
          valueType: "json",
          valueJson: valueJson as any,
          isSecret: false,
          updatedBy: actorId || null,
        },
        update: {
          group: VERTICAL_PACK_SETTING_GROUP,
          valueJson: valueJson as any,
          updatedBy: actorId || null,
        },
      });
      return;
    }

    const existing = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: VERTICAL_PACK_SETTING_GROUP,
        key: KEY_VERTICAL_PACK_STATE,
      },
    });

    if (existing) {
      await db.setting.update({
        where: { id: existing.id },
        data: {
          valueJson: valueJson as any,
          updatedBy: actorId || null,
        },
      });
    } else {
      await db.setting.create({
        data: {
          scope: "TENANT",
          scopeId: tenantId,
          group: VERTICAL_PACK_SETTING_GROUP,
          key: KEY_VERTICAL_PACK_STATE,
          valueType: "json",
          valueJson: valueJson as any,
          isSecret: false,
          updatedBy: actorId || null,
        },
      });
    }
  }
}

export class InMemoryVerticalPackStore implements VerticalPackStore {
  private readonly store = new Map<string, VerticalPackTenantState>();

  async loadState(tenantId: string): Promise<VerticalPackTenantState> {
    const existing = this.store.get(tenantId);
    if (!existing) {
      return createEmptyVerticalPackState();
    }
    return deepClone(existing);
  }

  async saveState(tenantId: string, state: VerticalPackTenantState): Promise<void> {
    this.store.set(tenantId, deepClone(state));
  }

  /** Test inspection helper to inspect raw stored state (e.g., verify zero plaintext secrets at rest). */
  peekRawState(tenantId: string): VerticalPackTenantState | undefined {
    const existing = this.store.get(tenantId);
    return existing ? deepClone(existing) : undefined;
  }

  clear(): void {
    this.store.clear();
  }
}

// ─── Internal Helpers ────────────────────────────────────────────────────────

function assertValidTenantId(tenantId: string): string {
  if (typeof tenantId !== "string") {
    throw new VerticalPackError("INVALID_TENANT", "tenantId must be a non-empty string.", 400);
  }
  const clean = tenantId.trim();
  if (!clean || clean.includes(":") || clean.includes("\0") || FORBIDDEN_KEYS.has(clean)) {
    throw new VerticalPackError(
      "INVALID_TENANT",
      "tenantId must be a valid non-empty identifier without ':' or null bytes.",
      400
    );
  }
  return clean;
}

function sanitizePlainText(raw: string): string {
  const htmlSanitized = HtmlSanitizerService.sanitizeTemplateHtml(raw, {
    allowIframes: false,
    allowHttpImages: false,
  });
  return htmlSanitized
    .replace(/<\/?[a-z][a-z0-9-]*(?:\s[^<>]*)?\/?>/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function buildRecordBucketKey(packSlug: string, entityKey: string): string {
  return `${packSlug}::${entityKey}`;
}

function buildSensitiveAadNamespace(
  packSlug: string,
  entityKey: string,
  recordId: string
): string {
  return `vpack:${packSlug}:${entityKey}:${recordId}`;
}

function buildQrBookingUrl(tenantId: string, packSlug: string): string {
  return `/api/verticals/packs/public/storefront/${encodeURIComponent(tenantId)}/${encodeURIComponent(packSlug)}`;
}

function toSafePackRecord(stored: StoredPackRecord): SafePackRecord {
  const { encryptedSensitiveEnvelope: _stripped, ...safe } = stored;
  return deepClone(safe);
}

function formatRecordCode(seq: number, date = new Date()): string {
  const year = date.getUTCFullYear();
  return `VP-${year}-${String(seq).padStart(4, "0")}`;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function getOwnPropertySafe(obj: Record<string, unknown>, key: string): unknown {
  if (!Object.prototype.hasOwnProperty.call(obj, key)) {
    return undefined;
  }
  return obj[key];
}

function normalizeDecimalValue(raw: unknown, fieldLabel: string): string {
  if (typeof raw === "boolean" || raw === null || raw === undefined) {
    throw new VerticalPackError(
      "INVALID_RECORD_DATA",
      `Field '${fieldLabel}' must be a valid decimal number.`,
      400
    );
  }
  const str = typeof raw === "string" ? raw.trim() : String(raw);
  if (!str) {
    throw new VerticalPackError(
      "INVALID_RECORD_DATA",
      `Field '${fieldLabel}' must be a valid decimal number.`,
      400
    );
  }
  let dec: Decimal;
  try {
    dec = new Decimal(str);
  } catch {
    throw new VerticalPackError(
      "INVALID_RECORD_DATA",
      `Field '${fieldLabel}' contains an invalid decimal value '${str}'.`,
      400
    );
  }
  if (!dec.isFinite()) {
    throw new VerticalPackError(
      "INVALID_RECORD_DATA",
      `Field '${fieldLabel}' must be a finite decimal value.`,
      400
    );
  }
  const places = Math.max(2, Math.min(dec.decimalPlaces(), 6));
  return dec.toFixed(places);
}

function validateAndCoerceFieldValue(
  field: VerticalPackFieldDef,
  rawValue: unknown
): string | number | boolean {
  switch (field.type) {
    case "string":
    case "employee_ref": {
      if (typeof rawValue !== "string") {
        throw new VerticalPackError(
          "INVALID_RECORD_DATA",
          `Field '${field.label}' (${field.key}) must be a string.`,
          400
        );
      }
      const cleaned = sanitizePlainText(rawValue);
      if (field.required && cleaned.length === 0) {
        throw new VerticalPackError(
          "INVALID_RECORD_DATA",
          `Field '${field.label}' (${field.key}) is required and cannot be empty after sanitization.`,
          400
        );
      }
      return cleaned;
    }

    case "email": {
      if (typeof rawValue !== "string") {
        throw new VerticalPackError(
          "INVALID_RECORD_DATA",
          `Field '${field.label}' (${field.key}) must be an email string.`,
          400
        );
      }
      const cleaned = sanitizePlainText(rawValue).toLowerCase();
      if (!EMAIL_REGEX.test(cleaned)) {
        throw new VerticalPackError(
          "INVALID_RECORD_DATA",
          `Field '${field.label}' (${field.key}) must be a valid email address.`,
          400
        );
      }
      return cleaned;
    }

    case "number": {
      if (typeof rawValue === "boolean" || rawValue === null || rawValue === "") {
        throw new VerticalPackError(
          "INVALID_RECORD_DATA",
          `Field '${field.label}' (${field.key}) must be a finite number.`,
          400
        );
      }
      const num = typeof rawValue === "number" ? rawValue : Number(String(rawValue).trim());
      if (!Number.isFinite(num)) {
        throw new VerticalPackError(
          "INVALID_RECORD_DATA",
          `Field '${field.label}' (${field.key}) must be a finite number.`,
          400
        );
      }
      return num;
    }

    case "decimal": {
      return normalizeDecimalValue(rawValue, `${field.label} (${field.key})`);
    }

    case "boolean": {
      if (typeof rawValue === "boolean") {
        return rawValue;
      }
      if (typeof rawValue === "string") {
        const lower = rawValue.trim().toLowerCase();
        if (lower === "true") return true;
        if (lower === "false") return false;
      }
      throw new VerticalPackError(
        "INVALID_RECORD_DATA",
        `Field '${field.label}' (${field.key}) must be a boolean.`,
        400
      );
    }

    case "date": {
      if (typeof rawValue !== "string") {
        throw new VerticalPackError(
          "INVALID_RECORD_DATA",
          `Field '${field.label}' (${field.key}) must be a valid ISO date string (YYYY-MM-DD).`,
          400
        );
      }
      const trimmed = rawValue.trim();
      if (!DATE_PREFIX_REGEX.test(trimmed) || Number.isNaN(Date.parse(trimmed))) {
        throw new VerticalPackError(
          "INVALID_RECORD_DATA",
          `Field '${field.label}' (${field.key}) must be a valid ISO date string.`,
          400
        );
      }
      return trimmed;
    }

    case "enum": {
      if (typeof rawValue !== "string") {
        throw new VerticalPackError(
          "INVALID_RECORD_DATA",
          `Field '${field.label}' (${field.key}) must be one of: ${(field.enumOptions || []).join(", ")}.`,
          400
        );
      }
      const cleaned = sanitizePlainText(rawValue);
      if (!Array.isArray(field.enumOptions) || !field.enumOptions.includes(cleaned)) {
        throw new VerticalPackError(
          "INVALID_RECORD_DATA",
          `Field '${field.label}' (${field.key}) value '${cleaned}' is not in allowed options [${(field.enumOptions || []).join(", ")}].`,
          400
        );
      }
      return cleaned;
    }
  }
}

function isPublicBookingField(field: VerticalPackFieldDef): boolean {
  if (field.sensitive === true) return false;
  if (field.type === "employee_ref") return false;
  if (field.publicBookingVisible === false) return false;
  return true;
}

// ─── Main Service ────────────────────────────────────────────────────────────

export class VerticalPackEngineService {
  private static store: VerticalPackStore = new PrismaVerticalPackStore();

  static setStore(customStore: VerticalPackStore): void {
    VerticalPackEngineService.store = customStore;
  }

  static resetStore(): void {
    VerticalPackEngineService.store = new PrismaVerticalPackStore();
  }

  // ── 1. Catalog Discovery (All 93 WorkDo Industrial Solutions) ─────────────

  static getBlueprintBySlug(packSlug: string): VerticalPackBlueprint | null {
    if (typeof packSlug !== "string") return null;
    const found = BLUEPRINT_BY_SLUG.get(packSlug.trim().toLowerCase());
    return found ? deepClone(found) : null;
  }

  static listCatalogBlueprints(filters?: {
    search?: string;
    archetype?: VerticalPackArchetype | "all" | string;
    deliveryMode?: VerticalPackDeliveryMode | "all" | string;
  }): CatalogBlueprintsResult {
    const archetypeCounts = {} as Record<VerticalPackArchetype, number>;
    for (const arch of VERTICAL_PACK_ARCHETYPES) {
      archetypeCounts[arch] = 0;
    }

    let tier1Count = 0;
    let composableCount = 0;

    for (const pack of ALL_93_WORKDO_INDUSTRIAL_PACKS) {
      archetypeCounts[pack.archetype] = (archetypeCounts[pack.archetype] || 0) + 1;
      if (pack.deliveryMode === "tier1_dedicated") {
        tier1Count += 1;
      } else {
        composableCount += 1;
      }
    }

    const search = filters?.search?.trim().toLowerCase() || "";
    const archetype =
      filters?.archetype && filters.archetype !== "all"
        ? filters.archetype.trim()
        : null;
    const deliveryMode =
      filters?.deliveryMode && filters.deliveryMode !== "all"
        ? filters.deliveryMode.trim()
        : null;

    const filtered = ALL_93_WORKDO_INDUSTRIAL_PACKS.filter((pack) => {
      if (archetype && pack.archetype !== archetype) return false;
      if (deliveryMode && pack.deliveryMode !== deliveryMode) return false;
      if (search) {
        const haystack = [
          pack.slug,
          pack.name,
          pack.headline,
          pack.archetype,
          ...pack.tags,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

    const summaries: VerticalPackBlueprintSummary[] = filtered.map((pack) => ({
      slug: pack.slug,
      name: pack.name,
      headline: pack.headline,
      archetype: pack.archetype,
      archetypeLabel: ARCHETYPE_METADATA[pack.archetype].label,
      deliveryMode: pack.deliveryMode,
      ...(pack.dedicatedRoute ? { dedicatedRoute: pack.dedicatedRoute } : {}),
      icon: pack.icon,
      tags: [...pack.tags],
      entityCount: pack.entities.length,
      entities: pack.entities.map((e) => ({
        key: e.key,
        label: e.label,
        fieldCount: e.fields.length,
        stateCount: e.stateMachine.states.length,
        hasSensitiveFields: e.fields.some((f) => f.sensitive === true),
      })),
      storefrontEnabled: pack.storefront.enabled,
      bindings: deepClone(pack.bindings),
    }));

    return {
      packs: summaries,
      filteredTotal: summaries.length,
      total: ALL_93_WORKDO_INDUSTRIAL_PACKS.length,
      tier1Count,
      composableCount,
      archetypeCounts,
      archetypeMeta: ARCHETYPE_METADATA,
    };
  }

  // ── 2. Declarative Schema Validator ───────────────────────────────────────

  static validatePackDefinition(pack: unknown): VerticalPackBlueprint {
    const violations: string[] = [];

    if (!isPlainObject(pack)) {
      throw new VerticalPackError(
        "INVALID_PACK_SCHEMA",
        "Vertical pack definition must be a JSON object.",
        400,
        { violations: ["Pack definition must be an object."] }
      );
    }

    const rawSlug = typeof pack.slug === "string" ? pack.slug.trim().toLowerCase() : "";
    if (!rawSlug || !SLUG_REGEX.test(rawSlug) || FORBIDDEN_KEYS.has(rawSlug)) {
      violations.push(
        "Pack 'slug' must be lowercase kebab-case (2-100 chars, alphanumeric + hyphens) and cannot be a reserved key."
      );
    }

    const rawName = typeof pack.name === "string" ? sanitizePlainText(pack.name) : "";
    if (!rawName) {
      violations.push("Pack 'name' must be a non-empty string.");
    }

    const rawHeadline =
      typeof pack.headline === "string" ? sanitizePlainText(pack.headline) : rawName;

    const archetype = pack.archetype as VerticalPackArchetype;
    if (
      typeof archetype !== "string" ||
      !(VERTICAL_PACK_ARCHETYPES as readonly string[]).includes(archetype)
    ) {
      violations.push(
        `Pack 'archetype' must be one of: ${VERTICAL_PACK_ARCHETYPES.join(", ")}.`
      );
    }

    const deliveryMode = (pack.deliveryMode ?? "composable_pack") as VerticalPackDeliveryMode;
    if (deliveryMode !== "tier1_dedicated" && deliveryMode !== "composable_pack") {
      violations.push("Pack 'deliveryMode' must be 'tier1_dedicated' or 'composable_pack'.");
    }

    if (deliveryMode === "tier1_dedicated") {
      if (typeof pack.dedicatedRoute !== "string" || !pack.dedicatedRoute.startsWith("/")) {
        violations.push(
          "Tier-1 dedicated packs must specify a valid 'dedicatedRoute' starting with '/'."
        );
      }
    }

    const entitiesRaw = pack.entities;
    const entityKeySet = new Set<string>();
    const allKnownStates = new Set<string>();
    const normalizedEntities: VerticalPackEntitySchema[] = [];

    if (!Array.isArray(entitiesRaw) || entitiesRaw.length === 0) {
      violations.push("Pack must declare at least one entity in 'entities'.");
    } else {
      for (let i = 0; i < entitiesRaw.length; i++) {
        const entity = entitiesRaw[i];
        if (!isPlainObject(entity)) {
          violations.push(`Entity at index ${i} must be an object.`);
          continue;
        }

        const entityKey = typeof entity.key === "string" ? entity.key.trim() : "";
        if (!entityKey || !IDENTIFIER_REGEX.test(entityKey) || FORBIDDEN_KEYS.has(entityKey)) {
          violations.push(
            `Entity '${entityKey || `#${i}`}' has an invalid or forbidden key (prototype keys are blocked).`
          );
          continue;
        }
        if (entityKeySet.has(entityKey)) {
          violations.push(`Duplicate entity key '${entityKey}'. Entity keys must be unique.`);
          continue;
        }
        entityKeySet.add(entityKey);

        const entityLabel =
          typeof entity.label === "string" ? sanitizePlainText(entity.label) : "";
        if (!entityLabel) {
          violations.push(`Entity '${entityKey}' must have a non-empty 'label'.`);
        }

        // Validate fields
        const fieldsRaw = entity.fields;
        const fieldMap = new Map<string, VerticalPackFieldDef>();
        const normalizedFields: VerticalPackFieldDef[] = [];

        if (!Array.isArray(fieldsRaw) || fieldsRaw.length === 0) {
          violations.push(`Entity '${entityKey}' must declare at least one field.`);
        } else {
          for (let fIdx = 0; fIdx < fieldsRaw.length; fIdx++) {
            const field = fieldsRaw[fIdx];
            if (!isPlainObject(field)) {
              violations.push(`Entity '${entityKey}' field at index ${fIdx} must be an object.`);
              continue;
            }
            const fieldKey = typeof field.key === "string" ? field.key.trim() : "";
            if (!fieldKey || !IDENTIFIER_REGEX.test(fieldKey) || FORBIDDEN_KEYS.has(fieldKey)) {
              violations.push(
                `Entity '${entityKey}' field '${fieldKey || `#${fIdx}`}' has an invalid or forbidden key.`
              );
              continue;
            }
            if (fieldMap.has(fieldKey)) {
              violations.push(`Entity '${entityKey}' has duplicate field key '${fieldKey}'.`);
              continue;
            }
            const fieldLabel =
              typeof field.label === "string" ? sanitizePlainText(field.label) : "";
            if (!fieldLabel) {
              violations.push(`Entity '${entityKey}' field '${fieldKey}' requires a non-empty label.`);
            }
            const fieldType = field.type as VerticalPackFieldType;
            if (
              typeof fieldType !== "string" ||
              !(VERTICAL_PACK_FIELD_TYPES as readonly string[]).includes(fieldType)
            ) {
              violations.push(
                `Entity '${entityKey}' field '${fieldKey}' has invalid type '${String(field.type)}'.`
              );
              continue;
            }

            let enumOptions: string[] | undefined;
            if (fieldType === "enum") {
              if (!Array.isArray(field.enumOptions) || field.enumOptions.length === 0) {
                violations.push(
                  `Entity '${entityKey}' enum field '${fieldKey}' must declare non-empty 'enumOptions'.`
                );
              } else {
                const seenOpts = new Set<string>();
                enumOptions = [];
                for (const opt of field.enumOptions) {
                  if (typeof opt !== "string" || !sanitizePlainText(opt)) {
                    violations.push(
                      `Entity '${entityKey}' enum field '${fieldKey}' contains an empty or non-string option.`
                    );
                    continue;
                  }
                  const cleanOpt = sanitizePlainText(opt);
                  if (!seenOpts.has(cleanOpt)) {
                    seenOpts.add(cleanOpt);
                    enumOptions.push(cleanOpt);
                  }
                }
                if (enumOptions.length === 0) {
                  violations.push(
                    `Entity '${entityKey}' enum field '${fieldKey}' has no valid enum options.`
                  );
                }
              }
            }

            const normalizedField: VerticalPackFieldDef = {
              key: fieldKey,
              label: fieldLabel || fieldKey,
              type: fieldType,
              required: Boolean(field.required),
              sensitive: Boolean(field.sensitive),
              ...(enumOptions ? { enumOptions } : {}),
              ...(field.defaultValue !== undefined
                ? { defaultValue: field.defaultValue as string | number | boolean }
                : {}),
              ...(typeof field.placeholder === "string"
                ? { placeholder: sanitizePlainText(field.placeholder) }
                : {}),
              ...(typeof field.publicBookingVisible === "boolean"
                ? { publicBookingVisible: field.publicBookingVisible }
                : {}),
            };
            fieldMap.set(fieldKey, normalizedField);
            normalizedFields.push(normalizedField);
          }
        }

        // Validate optional priceField & quantityField references
        const priceField =
          typeof entity.priceField === "string" && entity.priceField.trim()
            ? entity.priceField.trim()
            : undefined;
        if (priceField) {
          const pf = fieldMap.get(priceField);
          if (!pf) {
            violations.push(
              `Entity '${entityKey}' priceField '${priceField}' does not match any declared field.`
            );
          } else if (pf.type !== "decimal" && pf.type !== "number") {
            violations.push(
              `Entity '${entityKey}' priceField '${priceField}' must be of type 'decimal' or 'number'.`
            );
          }
        }

        const quantityField =
          typeof entity.quantityField === "string" && entity.quantityField.trim()
            ? entity.quantityField.trim()
            : undefined;
        if (quantityField) {
          const qf = fieldMap.get(quantityField);
          if (!qf) {
            violations.push(
              `Entity '${entityKey}' quantityField '${quantityField}' does not match any declared field.`
            );
          } else if (qf.type !== "number" && qf.type !== "decimal") {
            violations.push(
              `Entity '${entityKey}' quantityField '${quantityField}' must be of type 'number' or 'decimal'.`
            );
          }
        }

        // Validate stateMachine
        const smRaw = entity.stateMachine;
        let normalizedSm: VerticalPackStateMachine = {
          states: [],
          initialState: "",
          transitions: {},
        };

        if (!isPlainObject(smRaw)) {
          violations.push(`Entity '${entityKey}' must define a 'stateMachine' object.`);
        } else {
          const statesRaw = smRaw.states;
          const stateSet = new Set<string>();
          const cleanStates: string[] = [];

          if (!Array.isArray(statesRaw) || statesRaw.length === 0) {
            violations.push(`Entity '${entityKey}' stateMachine must define non-empty 'states'.`);
          } else {
            for (const s of statesRaw) {
              if (typeof s !== "string" || !s.trim() || FORBIDDEN_KEYS.has(s.trim())) {
                violations.push(
                  `Entity '${entityKey}' stateMachine contains an invalid or forbidden state name.`
                );
                continue;
              }
              const cleanState = s.trim();
              if (stateSet.has(cleanState)) {
                violations.push(
                  `Entity '${entityKey}' stateMachine contains duplicate state '${cleanState}'.`
                );
                continue;
              }
              stateSet.add(cleanState);
              allKnownStates.add(cleanState);
              cleanStates.push(cleanState);
            }
          }

          const initialState =
            typeof smRaw.initialState === "string" ? smRaw.initialState.trim() : "";
          if (!initialState || !stateSet.has(initialState)) {
            violations.push(
              `Entity '${entityKey}' stateMachine.initialState '${initialState}' must exist in 'states'.`
            );
          }

          const terminalStates: string[] = [];
          if (smRaw.terminalStates !== undefined) {
            if (!Array.isArray(smRaw.terminalStates)) {
              violations.push(
                `Entity '${entityKey}' stateMachine.terminalStates must be an array.`
              );
            } else {
              for (const ts of smRaw.terminalStates) {
                if (typeof ts !== "string" || !stateSet.has(ts.trim())) {
                  violations.push(
                    `Entity '${entityKey}' terminal state '${String(ts)}' does not exist in 'states'.`
                  );
                } else {
                  terminalStates.push(ts.trim());
                }
              }
            }
          }

          const transitionsRaw = smRaw.transitions;
          const cleanTransitions: Record<string, string[]> = {};
          if (!isPlainObject(transitionsRaw)) {
            violations.push(`Entity '${entityKey}' stateMachine must define 'transitions'.`);
          } else {
            for (const srcState of Object.keys(transitionsRaw)) {
              if (FORBIDDEN_KEYS.has(srcState) || !stateSet.has(srcState)) {
                violations.push(
                  `Entity '${entityKey}' transition source state '${srcState}' does not exist in 'states'.`
                );
                continue;
              }
              const targets = transitionsRaw[srcState];
              if (!Array.isArray(targets)) {
                violations.push(
                  `Entity '${entityKey}' transitions['${srcState}'] must be an array of target states.`
                );
                continue;
              }
              const cleanTargets: string[] = [];
              for (const target of targets) {
                if (typeof target !== "string" || !stateSet.has(target.trim())) {
                  violations.push(
                    `Entity '${entityKey}' transition target '${String(target)}' from '${srcState}' does not exist in 'states'.`
                  );
                } else {
                  cleanTargets.push(target.trim());
                }
              }
              cleanTransitions[srcState] = cleanTargets;
            }
          }

          normalizedSm = {
            states: cleanStates,
            initialState,
            ...(terminalStates.length > 0 ? { terminalStates } : {}),
            transitions: cleanTransitions,
          };
        }

        normalizedEntities.push({
          key: entityKey,
          label: entityLabel || entityKey,
          pluralLabel:
            typeof entity.pluralLabel === "string" && sanitizePlainText(entity.pluralLabel)
              ? sanitizePlainText(entity.pluralLabel)
              : `${entityLabel || entityKey}s`,
          codePrefix:
            typeof entity.codePrefix === "string" && entity.codePrefix.trim()
              ? entity.codePrefix.trim().toUpperCase().slice(0, 6)
              : "VP",
          ...(priceField ? { priceField } : {}),
          ...(quantityField ? { quantityField } : {}),
          fields: normalizedFields,
          stateMachine: normalizedSm,
        });
      }
    }

    // Validate storefront
    const sfRaw = isPlainObject(pack.storefront) ? pack.storefront : null;
    const storefrontEnabled = Boolean(sfRaw?.enabled);
    const primaryEntityKey =
      typeof sfRaw?.primaryEntityKey === "string" && sfRaw.primaryEntityKey.trim()
        ? sfRaw.primaryEntityKey.trim()
        : normalizedEntities[0]?.key || "";
    const storefrontTitle =
      typeof sfRaw?.title === "string" && sanitizePlainText(sfRaw.title)
        ? sanitizePlainText(sfRaw.title)
        : `${rawName} Storefront`;
    const storefrontTagline =
      typeof sfRaw?.tagline === "string" && sanitizePlainText(sfRaw.tagline)
        ? sanitizePlainText(sfRaw.tagline)
        : rawHeadline;

    if (storefrontEnabled) {
      if (!primaryEntityKey || !entityKeySet.has(primaryEntityKey)) {
        violations.push(
          `Storefront 'primaryEntityKey' ('${primaryEntityKey}') must reference a declared entity.`
        );
      }
      if (!storefrontTitle) {
        violations.push("Storefront 'title' is required when storefront is enabled.");
      }
    }

    const catalogItems: VerticalPackStorefrontItem[] = [];
    if (Array.isArray(sfRaw?.catalogItems)) {
      for (let idx = 0; idx < sfRaw.catalogItems.length; idx++) {
        const item = sfRaw.catalogItems[idx];
        if (!isPlainObject(item)) continue;
        const itemName = typeof item.name === "string" ? sanitizePlainText(item.name) : "";
        if (!itemName) continue;
        let normalizedPrice = "0.00";
        try {
          normalizedPrice = normalizeDecimalValue(item.price ?? "0.00", `catalogItems[${idx}].price`);
        } catch {
          violations.push(`Storefront catalogItem '${itemName}' has an invalid decimal price.`);
        }
        catalogItems.push({
          id:
            typeof item.id === "string" && item.id.trim()
              ? sanitizePlainText(item.id)
              : `${rawSlug}-item-${idx + 1}`,
          name: itemName,
          description:
            typeof item.description === "string" ? sanitizePlainText(item.description) : "",
          price: normalizedPrice,
          unit: typeof item.unit === "string" && sanitizePlainText(item.unit)
            ? sanitizePlainText(item.unit)
            : "unit",
        });
      }
    }

    const normalizedStorefront: VerticalPackStorefrontTemplate = {
      enabled: storefrontEnabled,
      title: storefrontTitle,
      tagline: storefrontTagline,
      primaryEntityKey,
      ctaLabel:
        typeof sfRaw?.ctaLabel === "string" && sanitizePlainText(sfRaw.ctaLabel)
          ? sanitizePlainText(sfRaw.ctaLabel)
          : "Book Now",
      currency:
        typeof sfRaw?.currency === "string" && /^[A-Z]{3}$/.test(sfRaw.currency.trim().toUpperCase())
          ? sfRaw.currency.trim().toUpperCase()
          : "USD",
      catalogItems,
    };

    // Validate bindings
    const bindingsRaw = isPlainObject(pack.bindings) ? pack.bindings : null;
    const hrmsEmployeeField =
      typeof bindingsRaw?.hrmsEmployeeField === "string"
        ? bindingsRaw.hrmsEmployeeField.trim()
        : "";
    const accountingRevenueAccount =
      typeof bindingsRaw?.accountingRevenueAccount === "string"
        ? sanitizePlainText(bindingsRaw.accountingRevenueAccount)
        : "";
    const accountingExpenseAccount =
      typeof bindingsRaw?.accountingExpenseAccount === "string"
        ? sanitizePlainText(bindingsRaw.accountingExpenseAccount)
        : "";
    const autoInvoiceOnStatesRaw = bindingsRaw?.autoInvoiceOnStates;
    const autoInvoiceOnStates: string[] = [];

    if (!accountingRevenueAccount) {
      violations.push("Pack 'bindings.accountingRevenueAccount' must be a non-empty string.");
    }
    if (!accountingExpenseAccount) {
      violations.push("Pack 'bindings.accountingExpenseAccount' must be a non-empty string.");
    }
    if (autoInvoiceOnStatesRaw !== undefined) {
      if (!Array.isArray(autoInvoiceOnStatesRaw)) {
        violations.push("Pack 'bindings.autoInvoiceOnStates' must be an array of state names.");
      } else {
        for (const st of autoInvoiceOnStatesRaw) {
          if (typeof st !== "string" || !allKnownStates.has(st.trim())) {
            violations.push(
              `Pack 'bindings.autoInvoiceOnStates' references unknown state '${String(st)}'.`
            );
          } else {
            autoInvoiceOnStates.push(st.trim());
          }
        }
      }
    }

    if (violations.length > 0) {
      throw new VerticalPackError(
        "INVALID_PACK_SCHEMA",
        `Invalid vertical pack schema: ${violations[0]}`,
        400,
        { violations }
      );
    }

    const tags = Array.isArray(pack.tags)
      ? pack.tags
          .filter((t): t is string => typeof t === "string" && Boolean(sanitizePlainText(t)))
          .map((t) => sanitizePlainText(t).toLowerCase())
      : [archetype];

    return {
      slug: rawSlug,
      name: rawName,
      headline: rawHeadline,
      archetype,
      deliveryMode,
      ...(deliveryMode === "tier1_dedicated" && typeof pack.dedicatedRoute === "string"
        ? { dedicatedRoute: pack.dedicatedRoute.trim() }
        : {}),
      icon:
        typeof pack.icon === "string" && /^[a-z0-9-]+$/i.test(pack.icon.trim())
          ? pack.icon.trim()
          : "ph-cube",
      tags,
      entities: normalizedEntities,
      storefront: normalizedStorefront,
      bindings: {
        hrmsEmployeeField,
        accountingRevenueAccount,
        accountingExpenseAccount,
        autoInvoiceOnStates,
      },
    };
  }

  // ── 3. Pack Installation, Custom Authoring & Lifecycle ────────────────────

  static async installBlueprintPack(
    tenantId: string,
    packSlug: string,
    actor = "system"
  ): Promise<InstalledVerticalPack> {
    const cleanTenantId = assertValidTenantId(tenantId);
    const cleanSlug = typeof packSlug === "string" ? packSlug.trim().toLowerCase() : "";

    const blueprint = BLUEPRINT_BY_SLUG.get(cleanSlug);
    if (!blueprint) {
      throw new VerticalPackError(
        "BLUEPRINT_NOT_FOUND",
        `Vertical blueprint '${cleanSlug}' does not exist in the 93-vertical catalog.`,
        404
      );
    }

    if (blueprint.deliveryMode === "tier1_dedicated") {
      throw new VerticalPackError(
        "TIER1_USE_DEDICATED_SUITE",
        `Vertical '${blueprint.name}' is delivered as a Tier-1 Dedicated Suite at '${blueprint.dedicatedRoute}'.`,
        409,
        {
          packSlug: blueprint.slug,
          dedicatedRoute: blueprint.dedicatedRoute,
        }
      );
    }

    const validated = VerticalPackEngineService.validatePackDefinition(blueprint);
    const state = await VerticalPackEngineService.store.loadState(cleanTenantId);

    if (state.installedPacks.some((p) => p.slug === validated.slug)) {
      throw new VerticalPackError(
        "PACK_ALREADY_INSTALLED",
        `Vertical pack '${validated.slug}' is already installed for this tenant.`,
        409
      );
    }

    const installed: InstalledVerticalPack = {
      ...validated,
      tenantId: cleanTenantId,
      source: "blueprint",
      version: 1,
      installedAt: new Date().toISOString(),
      installedBy: actor || "system",
      qrBookingUrl: validated.storefront.enabled
        ? buildQrBookingUrl(cleanTenantId, validated.slug)
        : null,
    };

    state.installedPacks.push(installed);
    await VerticalPackEngineService.store.saveState(cleanTenantId, state, actor);
    return deepClone(installed);
  }

  static async createCustomPack(
    tenantId: string,
    packDefinition: Record<string, unknown>,
    actor = "system"
  ): Promise<InstalledVerticalPack> {
    const cleanTenantId = assertValidTenantId(tenantId);

    const candidate = isPlainObject(packDefinition)
      ? {
          ...packDefinition,
          deliveryMode: "composable_pack",
          archetype:
            typeof packDefinition.archetype === "string" &&
            packDefinition.archetype !== "tier1_dedicated"
              ? packDefinition.archetype
              : "specialized_b2b",
        }
      : packDefinition;

    const validated = VerticalPackEngineService.validatePackDefinition(candidate);
    const state = await VerticalPackEngineService.store.loadState(cleanTenantId);

    if (state.installedPacks.some((p) => p.slug === validated.slug)) {
      throw new VerticalPackError(
        "PACK_ALREADY_INSTALLED",
        `Vertical pack '${validated.slug}' is already installed for this tenant.`,
        409
      );
    }

    const installed: InstalledVerticalPack = {
      ...validated,
      tenantId: cleanTenantId,
      source: "custom",
      version: 1,
      installedAt: new Date().toISOString(),
      installedBy: actor || "system",
      qrBookingUrl: validated.storefront.enabled
        ? buildQrBookingUrl(cleanTenantId, validated.slug)
        : null,
    };

    state.installedPacks.push(installed);
    await VerticalPackEngineService.store.saveState(cleanTenantId, state, actor);
    return deepClone(installed);
  }

  static async listInstalledPacks(tenantId: string): Promise<InstalledVerticalPackWithStats[]> {
    const cleanTenantId = assertValidTenantId(tenantId);
    const state = await VerticalPackEngineService.store.loadState(cleanTenantId);

    return state.installedPacks.map((pack) => {
      const recordCounts: Record<string, number> = {};
      let totalRecords = 0;
      for (const entity of pack.entities) {
        const bucket = state.records[buildRecordBucketKey(pack.slug, entity.key)] || [];
        recordCounts[entity.key] = bucket.length;
        totalRecords += bucket.length;
      }
      return {
        ...deepClone(pack),
        recordCounts,
        totalRecords,
      };
    });
  }

  static async getInstalledPack(
    tenantId: string,
    packSlug: string
  ): Promise<InstalledVerticalPackWithStats> {
    const cleanTenantId = assertValidTenantId(tenantId);
    const cleanSlug = typeof packSlug === "string" ? packSlug.trim().toLowerCase() : "";
    const state = await VerticalPackEngineService.store.loadState(cleanTenantId);

    const pack = state.installedPacks.find((p) => p.slug === cleanSlug);
    if (!pack) {
      throw new VerticalPackError(
        "PACK_NOT_INSTALLED",
        `Vertical pack '${cleanSlug}' is not installed for this tenant.`,
        404
      );
    }

    const recordCounts: Record<string, number> = {};
    let totalRecords = 0;
    for (const entity of pack.entities) {
      const bucket = state.records[buildRecordBucketKey(pack.slug, entity.key)] || [];
      recordCounts[entity.key] = bucket.length;
      totalRecords += bucket.length;
    }

    return {
      ...deepClone(pack),
      recordCounts,
      totalRecords,
    };
  }

  static async uninstallPack(
    tenantId: string,
    packSlug: string,
    actor = "system"
  ): Promise<{ uninstalled: true; packSlug: string; removedRecords: number }> {
    const cleanTenantId = assertValidTenantId(tenantId);
    const cleanSlug = typeof packSlug === "string" ? packSlug.trim().toLowerCase() : "";
    const state = await VerticalPackEngineService.store.loadState(cleanTenantId);

    const idx = state.installedPacks.findIndex((p) => p.slug === cleanSlug);
    if (idx === -1) {
      throw new VerticalPackError(
        "PACK_NOT_INSTALLED",
        `Vertical pack '${cleanSlug}' is not installed for this tenant.`,
        404
      );
    }

    const [removedPack] = state.installedPacks.splice(idx, 1);
    let removedRecords = 0;
    for (const entity of removedPack.entities) {
      const key = buildRecordBucketKey(removedPack.slug, entity.key);
      if (Array.isArray(state.records[key])) {
        removedRecords += state.records[key].length;
        delete state.records[key];
      }
    }

    await VerticalPackEngineService.store.saveState(cleanTenantId, state, actor);
    return {
      uninstalled: true,
      packSlug: removedPack.slug,
      removedRecords,
    };
  }

  // ── 4. Declarative Record Runtime ─────────────────────────────────────────

  private static resolvePackAndEntity(
    state: VerticalPackTenantState,
    packSlug: string,
    entityKey: string
  ): { pack: InstalledVerticalPack; entity: VerticalPackEntitySchema } {
    const cleanSlug = typeof packSlug === "string" ? packSlug.trim().toLowerCase() : "";
    const cleanEntity = typeof entityKey === "string" ? entityKey.trim() : "";

    if (!cleanSlug || FORBIDDEN_KEYS.has(cleanSlug)) {
      throw new VerticalPackError("PACK_NOT_INSTALLED", "Invalid vertical pack slug.", 404);
    }
    if (!cleanEntity || FORBIDDEN_KEYS.has(cleanEntity)) {
      throw new VerticalPackError("ENTITY_NOT_FOUND", "Invalid entity key.", 404);
    }

    const pack = state.installedPacks.find((p) => p.slug === cleanSlug);
    if (!pack) {
      throw new VerticalPackError(
        "PACK_NOT_INSTALLED",
        `Vertical pack '${cleanSlug}' is not installed for this tenant.`,
        404
      );
    }

    const entity = pack.entities.find((e) => e.key === cleanEntity);
    if (!entity) {
      throw new VerticalPackError(
        "ENTITY_NOT_FOUND",
        `Entity '${cleanEntity}' is not declared in pack '${cleanSlug}'.`,
        404
      );
    }

    return { pack, entity };
  }

  private static createRecordInternal(
    cleanTenantId: string,
    state: VerticalPackTenantState,
    pack: InstalledVerticalPack,
    entity: VerticalPackEntitySchema,
    inputData: Record<string, unknown>,
    options: {
      actor: string;
      source: "workspace" | "public_storefront";
      publicOnly: boolean;
    }
  ): StoredPackRecord {
    if (!isPlainObject(inputData)) {
      throw new VerticalPackError(
        "INVALID_RECORD_DATA",
        "Record payload must be a JSON object.",
        400
      );
    }

    const publicData: Record<string, string | number | boolean> = {};
    const sensitivePayload: Record<string, string | number | boolean> = {};
    const maskedSensitiveFields: Record<string, string> = {};
    const sensitiveFieldKeys: string[] = [];

    for (const field of entity.fields) {
      const publicAllowed = isPublicBookingField(field);
      if (options.publicOnly && !publicAllowed) {
        // Unauthenticated public storefront intake NEVER accepts internal staff or sensitive fields
        continue;
      }

      const provided = getOwnPropertySafe(inputData, field.key);
      const isMissing = provided === undefined || provided === null || provided === "";

      if (isMissing) {
        if (field.defaultValue !== undefined) {
          const coercedDefault = validateAndCoerceFieldValue(field, field.defaultValue);
          if (field.sensitive) {
            sensitivePayload[field.key] = coercedDefault;
            maskedSensitiveFields[field.key] = CredentialVaultService.maskSecret(
              String(coercedDefault)
            );
            sensitiveFieldKeys.push(field.key);
          } else {
            publicData[field.key] = coercedDefault;
          }
          continue;
        }
        if (field.required) {
          throw new VerticalPackError(
            "INVALID_RECORD_DATA",
            `Missing required field '${field.label}' (${field.key}).`,
            400,
            { field: field.key }
          );
        }
        continue;
      }

      const validatedValue = validateAndCoerceFieldValue(field, provided);

      if (field.sensitive) {
        sensitivePayload[field.key] = validatedValue;
        maskedSensitiveFields[field.key] = CredentialVaultService.maskSecret(
          String(validatedValue)
        );
        sensitiveFieldKeys.push(field.key);
      } else {
        publicData[field.key] = validatedValue;
      }
    }

    const now = new Date();
    const nowIso = now.toISOString();
    state.counters.record += 1;
    const recordId = `vprec_${crypto.randomBytes(8).toString("hex")}`;
    const code = formatRecordCode(state.counters.record, now);

    // Encrypt sensitive fields with tenant + pack + entity + record AAD
    let encryptedSensitiveEnvelope: string | null = null;
    if (sensitiveFieldKeys.length > 0) {
      const aadNamespace = buildSensitiveAadNamespace(pack.slug, entity.key, recordId);
      encryptedSensitiveEnvelope = CredentialVaultService.encryptJson(
        cleanTenantId,
        aadNamespace,
        sensitivePayload
      );
    }

    // Compute exact Decimal.js billing total if priceField is configured
    let computedTotal: string | null = null;
    if (entity.priceField && publicData[entity.priceField] !== undefined) {
      const unitPrice = new Decimal(String(publicData[entity.priceField]));
      const qtyRaw =
        entity.quantityField && publicData[entity.quantityField] !== undefined
          ? publicData[entity.quantityField]
          : 1;
      const qty = new Decimal(String(qtyRaw));
      computedTotal = unitPrice.mul(qty).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
    }

    const initialState = entity.stateMachine.initialState;
    const employeeField = pack.bindings.hrmsEmployeeField;
    const employeeRefRaw = employeeField ? publicData[employeeField] : undefined;
    const employeeRef =
      typeof employeeRefRaw === "string" && employeeRefRaw.trim() ? employeeRefRaw.trim() : null;

    const hrmsBinding: PackHrmsBindingSummary = {
      employeeField,
      employeeRef,
      linked: Boolean(employeeRef),
    };

    const invoiceEligible = pack.bindings.autoInvoiceOnStates.includes(initialState);
    const accountingBinding: PackAccountingBindingSummary = {
      revenueAccount: pack.bindings.accountingRevenueAccount,
      expenseAccount: pack.bindings.accountingExpenseAccount,
      autoInvoiceOnStates: [...pack.bindings.autoInvoiceOnStates],
      currency: pack.storefront.currency || "USD",
      computedTotal,
      invoiceEligible,
    };

    const accountingPostings: AccountingPostingPreview[] = [];
    if (invoiceEligible) {
      accountingPostings.push({
        referenceCode: code,
        packSlug: pack.slug,
        entityKey: entity.key,
        triggerState: initialState,
        currency: accountingBinding.currency,
        amount: computedTotal ?? "0.00",
        debitAccount: "1200-ACCOUNTS-RECEIVABLE",
        creditAccount: pack.bindings.accountingRevenueAccount,
        expenseAccount: pack.bindings.accountingExpenseAccount,
        generatedAt: nowIso,
        memo: `Auto-invoice preview for ${pack.name} (${entity.label} ${code}) on state '${initialState}'`,
      });
    }

    const record: StoredPackRecord = {
      id: recordId,
      code,
      tenantId: cleanTenantId,
      packSlug: pack.slug,
      entityKey: entity.key,
      currentState: initialState,
      data: publicData,
      maskedSensitiveFields,
      sensitiveFieldKeys,
      hasSensitiveFields: sensitiveFieldKeys.length > 0,
      encryptedSensitiveEnvelope,
      computedTotal,
      hrmsBinding,
      accountingBinding,
      accountingPostings,
      stateHistory: [
        {
          fromState: null,
          toState: initialState,
          note:
            options.source === "public_storefront"
              ? "Created via Public Storefront / QR Booking"
              : "Record initialized",
          actorId: options.actor,
          timestamp: nowIso,
        },
      ],
      source: options.source,
      createdBy: options.actor,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const bucketKey = buildRecordBucketKey(pack.slug, entity.key);
    if (!Array.isArray(state.records[bucketKey])) {
      state.records[bucketKey] = [];
    }
    state.records[bucketKey].push(record);
    return record;
  }

  static async createPackRecord(
    tenantId: string,
    packSlug: string,
    entityKey: string,
    inputData: Record<string, unknown>,
    actor = "system"
  ): Promise<SafePackRecord> {
    const cleanTenantId = assertValidTenantId(tenantId);
    const state = await VerticalPackEngineService.store.loadState(cleanTenantId);
    const { pack, entity } = VerticalPackEngineService.resolvePackAndEntity(
      state,
      packSlug,
      entityKey
    );

    const record = VerticalPackEngineService.createRecordInternal(
      cleanTenantId,
      state,
      pack,
      entity,
      inputData,
      {
        actor: actor || "system",
        source: "workspace",
        publicOnly: false,
      }
    );

    await VerticalPackEngineService.store.saveState(cleanTenantId, state, actor);
    return toSafePackRecord(record);
  }

  static async listPackRecords(
    tenantId: string,
    packSlug: string,
    entityKey: string,
    filters?: { state?: string; search?: string }
  ): Promise<SafePackRecord[]> {
    const cleanTenantId = assertValidTenantId(tenantId);
    const state = await VerticalPackEngineService.store.loadState(cleanTenantId);
    const { pack, entity } = VerticalPackEngineService.resolvePackAndEntity(
      state,
      packSlug,
      entityKey
    );

    const bucket = state.records[buildRecordBucketKey(pack.slug, entity.key)] || [];
    const targetState = filters?.state?.trim() || "";
    const search = filters?.search?.trim().toLowerCase() || "";

    return bucket
      .filter((rec) => {
        if (targetState && rec.currentState !== targetState) return false;
        if (search) {
          const hay = [
            rec.code,
            rec.currentState,
            ...Object.values(rec.data).map((v) => String(v)),
          ]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .map(toSafePackRecord);
  }

  static async getPackRecordSensitiveFields(
    tenantId: string,
    packSlug: string,
    entityKey: string,
    recordId: string,
    actor = "system"
  ): Promise<DecryptedPackSensitiveView> {
    const cleanTenantId = assertValidTenantId(tenantId);
    const state = await VerticalPackEngineService.store.loadState(cleanTenantId);
    const { pack, entity } = VerticalPackEngineService.resolvePackAndEntity(
      state,
      packSlug,
      entityKey
    );

    const bucket = state.records[buildRecordBucketKey(pack.slug, entity.key)] || [];
    const record = bucket.find((r) => r.id === recordId);
    if (!record) {
      throw new VerticalPackError(
        "RECORD_NOT_FOUND",
        `Record '${recordId}' was not found in '${pack.slug}/${entity.key}'.`,
        404
      );
    }

    const aadNamespace = buildSensitiveAadNamespace(pack.slug, entity.key, record.id);
    const decryptedFields: Record<string, unknown> = record.encryptedSensitiveEnvelope
      ? CredentialVaultService.decryptJson<Record<string, unknown>>(
          cleanTenantId,
          aadNamespace,
          record.encryptedSensitiveEnvelope
        )
      : {};

    return {
      recordId: record.id,
      recordCode: record.code,
      packSlug: pack.slug,
      entityKey: entity.key,
      aadNamespace,
      fields: decryptedFields,
      decryptedAt: new Date().toISOString(),
      accessedBy: actor || "system",
    };
  }

  static async transitionPackRecordState(
    tenantId: string,
    packSlug: string,
    entityKey: string,
    recordId: string,
    input: TransitionPackRecordInput
  ): Promise<TransitionPackRecordResult> {
    const cleanTenantId = assertValidTenantId(tenantId);
    const state = await VerticalPackEngineService.store.loadState(cleanTenantId);
    const { pack, entity } = VerticalPackEngineService.resolvePackAndEntity(
      state,
      packSlug,
      entityKey
    );

    const bucket = state.records[buildRecordBucketKey(pack.slug, entity.key)] || [];
    const record = bucket.find((r) => r.id === recordId);
    if (!record) {
      throw new VerticalPackError(
        "RECORD_NOT_FOUND",
        `Record '${recordId}' was not found in '${pack.slug}/${entity.key}'.`,
        404
      );
    }

    const targetState =
      typeof input?.targetState === "string" ? input.targetState.trim() : "";
    if (!targetState) {
      throw new VerticalPackError(
        "INVALID_STATE_TRANSITION",
        "targetState must be a non-empty string.",
        422,
        {
          currentState: record.currentState,
          allowedNextStates: entity.stateMachine.transitions[record.currentState] || [],
        }
      );
    }

    const allowedNextStates = entity.stateMachine.transitions[record.currentState] || [];
    if (!allowedNextStates.includes(targetState)) {
      throw new VerticalPackError(
        "INVALID_STATE_TRANSITION",
        `Illegal state transition from '${record.currentState}' to '${targetState}'. Allowed next states: ${
          allowedNextStates.length > 0 ? allowedNextStates.join(", ") : "(none — terminal state)"
        }.`,
        422,
        {
          recordId: record.id,
          currentState: record.currentState,
          targetState,
          allowedNextStates,
        }
      );
    }

    const nowIso = new Date().toISOString();
    const fromState = record.currentState;
    const cleanNote =
      typeof input.note === "string" && input.note.trim()
        ? sanitizePlainText(input.note)
        : `Transitioned from ${fromState} to ${targetState}`;
    const actorId = input.actor || "system";

    record.currentState = targetState;
    record.updatedAt = nowIso;

    const transition: PackRecordStateHistoryEntry = {
      fromState,
      toState: targetState,
      note: cleanNote,
      actorId,
      timestamp: nowIso,
    };
    record.stateHistory.push(transition);

    const isAutoInvoiceState = pack.bindings.autoInvoiceOnStates.includes(targetState);
    record.accountingBinding.invoiceEligible = isAutoInvoiceState;

    let accountingPostingPreview: AccountingPostingPreview | null = null;
    if (isAutoInvoiceState) {
      accountingPostingPreview = {
        referenceCode: record.code,
        packSlug: pack.slug,
        entityKey: entity.key,
        triggerState: targetState,
        currency: record.accountingBinding.currency,
        amount: record.computedTotal ?? "0.00",
        debitAccount: "1200-ACCOUNTS-RECEIVABLE",
        creditAccount: pack.bindings.accountingRevenueAccount,
        expenseAccount: pack.bindings.accountingExpenseAccount,
        generatedAt: nowIso,
        memo: `Auto-invoice preview for ${pack.name} (${entity.label} ${record.code}) on state '${targetState}'`,
      };
      record.accountingPostings.push(accountingPostingPreview);
    }

    await VerticalPackEngineService.store.saveState(cleanTenantId, state, actorId);

    return {
      record: toSafePackRecord(record),
      transition,
      accountingPostingPreview,
    };
  }

  // ── 5. Public Storefront & QR Booking Engine (Unauthenticated Intake) ─────

  static async getPublicStorefront(
    tenantId: string,
    packSlug: string
  ): Promise<PublicStorefrontView> {
    const cleanTenantId = assertValidTenantId(tenantId);
    const cleanSlug = typeof packSlug === "string" ? packSlug.trim().toLowerCase() : "";

    const state = await VerticalPackEngineService.store.loadState(cleanTenantId);
    const pack = state.installedPacks.find((p) => p.slug === cleanSlug);
    if (!pack || !pack.storefront.enabled) {
      throw new VerticalPackError(
        "STOREFRONT_NOT_AVAILABLE",
        `Public storefront for '${cleanSlug}' is not available.`,
        404
      );
    }

    const primaryEntity = pack.entities.find(
      (e) => e.key === pack.storefront.primaryEntityKey
    );
    if (!primaryEntity) {
      throw new VerticalPackError(
        "STOREFRONT_NOT_AVAILABLE",
        `Storefront entity for '${cleanSlug}' is not configured.`,
        404
      );
    }

    const bookingFields = primaryEntity.fields
      .filter(isPublicBookingField)
      .map((f) => deepClone(f));

    const qrBookingUrl = buildQrBookingUrl(cleanTenantId, pack.slug);
    const qrSubmitUrl = `${qrBookingUrl}/book`;
    const qrPayload = JSON.stringify({
      type: "masterhrms_vertical_booking",
      tenantId: cleanTenantId,
      packSlug: pack.slug,
      url: qrBookingUrl,
      submitUrl: qrSubmitUrl,
    });

    return {
      tenantId: cleanTenantId,
      packSlug: pack.slug,
      packName: pack.name,
      archetype: pack.archetype,
      title: pack.storefront.title,
      tagline: pack.storefront.tagline,
      ctaLabel: pack.storefront.ctaLabel,
      currency: pack.storefront.currency,
      primaryEntityKey: primaryEntity.key,
      primaryEntityLabel: primaryEntity.label,
      bookingFields,
      catalogItems: deepClone(pack.storefront.catalogItems),
      qrBookingUrl,
      qrSubmitUrl,
      qrPayload,
    };
  }

  static async submitPublicBooking(
    tenantId: string,
    packSlug: string,
    payload: Record<string, unknown>
  ): Promise<PublicBookingConfirmation> {
    const cleanTenantId = assertValidTenantId(tenantId);
    const cleanSlug = typeof packSlug === "string" ? packSlug.trim().toLowerCase() : "";

    if (!isPlainObject(payload)) {
      throw new VerticalPackError(
        "INVALID_RECORD_DATA",
        "Public booking payload must be a JSON object.",
        400
      );
    }

    const state = await VerticalPackEngineService.store.loadState(cleanTenantId);
    const pack = state.installedPacks.find((p) => p.slug === cleanSlug);
    if (!pack || !pack.storefront.enabled) {
      throw new VerticalPackError(
        "STOREFRONT_NOT_AVAILABLE",
        `Public storefront booking for '${cleanSlug}' is not available.`,
        404
      );
    }

    const primaryEntity = pack.entities.find(
      (e) => e.key === pack.storefront.primaryEntityKey
    );
    if (!primaryEntity) {
      throw new VerticalPackError(
        "STOREFRONT_NOT_AVAILABLE",
        `Storefront entity for '${cleanSlug}' is not configured.`,
        404
      );
    }

    // Build safe booking input, optionally hydrating price from selected catalogItemId
    const safeInput: Record<string, unknown> = {};
    for (const field of primaryEntity.fields) {
      if (!isPublicBookingField(field)) continue;
      const val = getOwnPropertySafe(payload, field.key);
      if (val !== undefined) {
        safeInput[field.key] = val;
      }
    }

    const catalogItemId = getOwnPropertySafe(payload, "catalogItemId");
    if (typeof catalogItemId === "string" && catalogItemId.trim()) {
      const selectedItem = pack.storefront.catalogItems.find(
        (item) => item.id === catalogItemId.trim()
      );
      if (!selectedItem) {
        throw new VerticalPackError(
          "INVALID_RECORD_DATA",
          `Selected catalog item '${catalogItemId.trim()}' does not exist in this storefront.`,
          400
        );
      }
      if (primaryEntity.priceField && safeInput[primaryEntity.priceField] === undefined) {
        safeInput[primaryEntity.priceField] = selectedItem.price;
      }
    }

    const record = VerticalPackEngineService.createRecordInternal(
      cleanTenantId,
      state,
      pack,
      primaryEntity,
      safeInput,
      {
        actor: "public_storefront",
        source: "public_storefront",
        publicOnly: true,
      }
    );

    await VerticalPackEngineService.store.saveState(cleanTenantId, state, "public_storefront");

    return {
      confirmed: true,
      referenceCode: record.code,
      recordId: record.id,
      packSlug: pack.slug,
      packName: pack.name,
      entityKey: primaryEntity.key,
      status: record.currentState,
      computedTotal: record.computedTotal,
      currency: pack.storefront.currency,
      submittedAt: record.createdAt,
      summary: deepClone(record.data),
    };
  }
}
