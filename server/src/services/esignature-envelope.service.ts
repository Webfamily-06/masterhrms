import crypto from "crypto";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import { DigitalSignatureService } from "./digital-signature.service";
import { HtmlSanitizerService } from "./security/html-sanitizer.service";

export const ESIGNATURE_SETTING_GROUP = "esignature_envelopes";
export const ESIGNATURE_SETTING_KEY = "envelopes";

export type EnvelopeStatus =
  | "draft"
  | "sent"
  | "partially_signed"
  | "completed"
  | "declined"
  | "voided";

export type SigningOrderMode = "sequential" | "parallel";

export type SignerStatus = "pending" | "signed" | "declined";

export type EnvelopeAuditEventType =
  | "ENVELOPE_CREATED"
  | "ENVELOPE_SENT"
  | "SIGNER_VIEWED"
  | "SIGNER_SIGNED"
  | "SIGNER_DECLINED"
  | "ENVELOPE_COMPLETED"
  | "ENVELOPE_VOIDED"
  | "INTEGRITY_VERIFIED";

export type EsignatureErrorCode =
  | "INVALID_TENANT"
  | "INVALID_INPUT"
  | "INVALID_SIGNERS"
  | "DUPLICATE_SIGNER_EMAIL"
  | "INVALID_SIGNING_ORDER"
  | "ENVELOPE_NOT_FOUND"
  | "INVALID_ENVELOPE_STATE"
  | "INVALID_SIGNING_TOKEN"
  | "ENVELOPE_EXPIRED"
  | "ENVELOPE_VOIDED"
  | "ENVELOPE_DECLINED"
  | "ALREADY_SIGNED"
  | "CONSENT_REQUIRED"
  | "INVALID_SIGNATURE_DATA"
  | "SIGNING_ORDER_VIOLATION"
  | "DECLINE_REASON_REQUIRED"
  | "VOID_REASON_REQUIRED"
  | "CANNOT_VOID_COMPLETED"
  | "ENVELOPE_ALREADY_VOIDED"
  | "ENVELOPE_ALREADY_COMPLETED";

export class EsignatureEnvelopeError extends Error {
  public readonly statusCode: number;
  public readonly code: EsignatureErrorCode;

  constructor(message: string, statusCode: number, code: EsignatureErrorCode) {
    super(message);
    this.name = "EsignatureEnvelopeError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface EnvelopeAuditEvent {
  id: string;
  type: EnvelopeAuditEventType;
  timestamp: string;
  actorId?: string;
  actorEmail?: string;
  actorName?: string;
  ipAddress?: string;
  userAgent?: string;
  details?: Record<string, unknown>;
}

export interface StoredEnvelopeSigner {
  id: string;
  name: string;
  email: string;
  role: string;
  order: number;
  status: SignerStatus;
  /** Strictly SHA-256 hex digest of the raw signing token; plaintext tokens are never stored. */
  tokenHash: string | null;
  tokenIssuedAt: string | null;
  signedAt: string | null;
  declinedAt: string | null;
  declineReason: string | null;
  signatureHash: string | null;
  signatureType: "typed" | "drawn" | "uploaded" | null;
  consentAccepted: boolean;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface EnvelopeCompletionSeal {
  algorithm: string;
  signatureDigest: string;
  certificateFingerprint: string;
  certificateSubject: string;
  certificateIssuer: string;
  certificateSerial: string;
  sealHash: string;
  signerDigestChain: string;
  completedAt: string;
}

export interface StoredEsignatureEnvelope {
  id: string;
  tenantId: string;
  title: string;
  documentTitle: string;
  documentContent: string;
  documentHash: string;
  entityType: string | null;
  entityId: string | null;
  signingOrder: SigningOrderMode;
  status: EnvelopeStatus;
  signers: StoredEnvelopeSigner[];
  auditTrail: EnvelopeAuditEvent[];
  completionSeal: EnvelopeCompletionSeal | null;
  expiresAt: string | null;
  createdBy: string;
  sentBy: string | null;
  sentAt: string | null;
  completedAt: string | null;
  declinedAt: string | null;
  voidedAt: string | null;
  voidedBy: string | null;
  voidReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEnvelopeSignerInput {
  name: string;
  email: string;
  role?: string;
  order: number;
}

export interface CreateEnvelopeInput {
  tenantId: string;
  title: string;
  documentTitle: string;
  documentContent: string;
  entityType?: string | null;
  entityId?: string | null;
  signingOrder?: SigningOrderMode;
  signers: CreateEnvelopeSignerInput[];
  expiresAt?: string | Date | null;
  createdBy: string;
}

export interface IssuedSignerLink {
  signerId: string;
  name: string;
  email: string;
  role: string;
  order: number;
  /** Raw 32-byte URL-safe token returned ONCE upon sendEnvelope; never persisted in plaintext. */
  token: string;
  signingPath: string;
}

export interface SendEnvelopeResult {
  envelope: StoredEsignatureEnvelope;
  signerLinks: IssuedSignerLink[];
}

export interface PublicSigningSession {
  envelopeId: string;
  title: string;
  documentTitle: string;
  documentHash: string;
  documentPreview: string;
  signingOrder: SigningOrderMode;
  status: EnvelopeStatus;
  expiresAt: string | null;
  signer: {
    id: string;
    name: string;
    email: string;
    role: string;
    order: number;
    status: SignerStatus;
  };
  canSignNow: boolean;
  pendingPriorSigners: Array<{
    name: string;
    role: string;
    order: number;
  }>;
  signersSummary: Array<{
    id: string;
    name: string;
    role: string;
    order: number;
    status: SignerStatus;
    signedAt: string | null;
  }>;
}

export interface SignByTokenInput {
  signatureData: string;
  signatureType?: "typed" | "drawn" | "uploaded";
  consentAccepted: boolean;
  ipAddress?: string;
  userAgent?: string;
}

export interface SignByTokenResult {
  envelopeId: string;
  status: EnvelopeStatus;
  signerId: string;
  signedAt: string;
  signatureHash: string;
  completed: boolean;
  completionSeal: EnvelopeCompletionSeal | null;
}

export interface DeclineByTokenInput {
  reason: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface DeclineByTokenResult {
  envelopeId: string;
  status: EnvelopeStatus;
  signerId: string;
  declinedAt: string;
  reason: string;
}

export interface VerifyEnvelopeIntegrityResult {
  envelopeId: string;
  status: EnvelopeStatus;
  valid: boolean;
  documentMatches: boolean;
  sealValid: boolean;
  tamperDetected: boolean;
  expectedDocumentHash: string;
  computedDocumentHash: string;
  auditEventCount: number;
  certificateFingerprint: string | null;
  completedAt: string | null;
  verifiedAt: string;
}

export interface TokenLookupMatch {
  tenantId: string;
  envelope: StoredEsignatureEnvelope;
  signerId: string;
}

export interface EsignatureStore {
  loadEnvelopes(tenantId: string): Promise<StoredEsignatureEnvelope[]>;
  saveEnvelopes(
    tenantId: string,
    envelopes: StoredEsignatureEnvelope[],
    actorId?: string
  ): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<TokenLookupMatch | null>;
}

const EMAIL_REGEX = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;
const EXPLICIT_EVENT_HANDLER_REGEX =
  /\b(?:onerror|onload|onclick|ondblclick|onmouseover|onmouseenter|onmouseleave|onmousemove|onmousedown|onmouseup|onfocus|onblur|onsubmit|onchange|oninput|onkeydown|onkeyup|onkeypress|ontoggle|onanimationstart|onanimationend|ontransitionend|onpointerover|onpointerenter|onwheel|onscroll|onauxclick|oncontextmenu)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const DANGEROUS_SCHEME_REGEX = /\b(?:javascript|vbscript)\s*:/gi;

function getDb() {
  return rawPrisma || proxiedPrisma;
}

export function sha256Hex(value: Buffer | string): string {
  const buf = Buffer.isBuffer(value) ? value : Buffer.from(value, "utf8");
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function timingSafeEqualHex(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b || typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length || a.length % 2 !== 0) return false;
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b)) return false;
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Strips all HTML tags, dangerous containers (<script>, <svg>, etc.),
 * inline DOM event handlers, and scriptable URI schemes into safe plain text.
 */
export function sanitizeEnvelopeMetadataText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const templateSafe = HtmlSanitizerService.sanitizeTemplateHtml(raw, {
    allowIframes: false,
  });
  return templateSafe
    .replace(/<\/?[a-z][a-z0-9-]*(?:\s[^<>]*)?\/?>/gi, " ")
    .replace(/&lt;\s*\/?\s*[a-z][^&]*$/gi, "")
    .replace(EXPLICIT_EVENT_HANDLER_REGEX, "")
    .replace(DANGEROUS_SCHEME_REGEX, "")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeOptionalHeader(raw: unknown, maxLen = 255): string | null {
  if (typeof raw !== "string") return null;
  const clean = sanitizeEnvelopeMetadataText(raw).slice(0, maxLen);
  return clean.length > 0 ? clean : null;
}

function cloneEnvelope(envelope: StoredEsignatureEnvelope): StoredEsignatureEnvelope {
  return JSON.parse(JSON.stringify(envelope)) as StoredEsignatureEnvelope;
}

function computeSignerDigestChain(signers: StoredEnvelopeSigner[]): string {
  const ordered = [...signers].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const chainEntries = ordered.map((s) => ({
    signerId: s.id,
    email: s.email,
    order: s.order,
    status: s.status,
    signedAt: s.signedAt,
    signatureHash: s.signatureHash,
    consentAccepted: s.consentAccepted,
  }));
  return sha256Hex(JSON.stringify(chainEntries));
}

function buildCanonicalSealPayload(
  envelopeId: string,
  tenantId: string,
  documentHash: string,
  signerDigestChain: string
): string {
  return JSON.stringify({
    version: 1,
    envelopeId,
    tenantId,
    documentHash,
    signerDigestChain,
  });
}

function extractEnvelopesFromValueJson(raw: unknown): StoredEsignatureEnvelope[] {
  if (Array.isArray(raw)) {
    return raw as StoredEsignatureEnvelope[];
  }
  if (raw && typeof raw === "object" && Array.isArray((raw as any).envelopes)) {
    return (raw as any).envelopes as StoredEsignatureEnvelope[];
  }
  return [];
}

/**
 * Durable per-tenant PostgreSQL persistence backed by Prisma `Setting`
 * (`scope: "TENANT"`, `scopeId: tenantId`, `group: "esignature_envelopes"`, `key: "envelopes"`).
 */
export class PrismaEsignatureStore implements EsignatureStore {
  async loadEnvelopes(tenantId: string): Promise<StoredEsignatureEnvelope[]> {
    const db = getDb();
    const setting = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: ESIGNATURE_SETTING_GROUP,
        key: ESIGNATURE_SETTING_KEY,
      },
    });
    return extractEnvelopesFromValueJson(setting?.valueJson).map(cloneEnvelope);
  }

  async saveEnvelopes(
    tenantId: string,
    envelopes: StoredEsignatureEnvelope[],
    actorId?: string
  ): Promise<void> {
    const db = getDb();
    const payload = {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      envelopes: envelopes.map(cloneEnvelope),
    };

    await db.setting.upsert({
      where: {
        scope_scopeId_key: {
          scope: "TENANT",
          scopeId: tenantId,
          key: ESIGNATURE_SETTING_KEY,
        },
      },
      create: {
        scope: "TENANT",
        scopeId: tenantId,
        group: ESIGNATURE_SETTING_GROUP,
        key: ESIGNATURE_SETTING_KEY,
        valueType: "json",
        valueJson: payload as any,
        isSecret: false,
        updatedBy: actorId || null,
      },
      update: {
        group: ESIGNATURE_SETTING_GROUP,
        valueJson: payload as any,
        updatedBy: actorId || null,
      },
    });
  }

  async findByTokenHash(tokenHash: string): Promise<TokenLookupMatch | null> {
    const db = getDb();
    const rows = await db.setting.findMany({
      where: {
        scope: "TENANT",
        group: ESIGNATURE_SETTING_GROUP,
        key: ESIGNATURE_SETTING_KEY,
      },
    });

    for (const row of rows) {
      const tenantId = row.scopeId;
      if (!tenantId) continue;
      const envelopes = extractEnvelopesFromValueJson(row.valueJson);
      for (const env of envelopes) {
        if (!Array.isArray(env.signers)) continue;
        for (const signer of env.signers) {
          if (signer.tokenHash && timingSafeEqualHex(signer.tokenHash, tokenHash)) {
            return {
              tenantId,
              envelope: cloneEnvelope(env),
              signerId: signer.id,
            };
          }
        }
      }
    }

    return null;
  }
}

/**
 * Injectable serialized in-memory store for deterministic DB-free Vitest suites.
 */
export class InMemoryEsignatureStore implements EsignatureStore {
  private readonly backing: Map<string, string>;

  constructor(backing?: Map<string, string>) {
    this.backing = backing || new Map<string, string>();
  }

  async loadEnvelopes(tenantId: string): Promise<StoredEsignatureEnvelope[]> {
    const serialized = this.backing.get(tenantId);
    if (!serialized) return [];
    const parsed = JSON.parse(serialized);
    return Array.isArray(parsed) ? (parsed as StoredEsignatureEnvelope[]) : [];
  }

  async saveEnvelopes(
    tenantId: string,
    envelopes: StoredEsignatureEnvelope[]
  ): Promise<void> {
    this.backing.set(tenantId, JSON.stringify(envelopes));
  }

  async findByTokenHash(tokenHash: string): Promise<TokenLookupMatch | null> {
    for (const [tenantId, serialized] of this.backing.entries()) {
      const parsed = JSON.parse(serialized);
      if (!Array.isArray(parsed)) continue;
      for (const env of parsed as StoredEsignatureEnvelope[]) {
        if (!Array.isArray(env.signers)) continue;
        for (const signer of env.signers) {
          if (signer.tokenHash && timingSafeEqualHex(signer.tokenHash, tokenHash)) {
            return {
              tenantId,
              envelope: cloneEnvelope(env),
              signerId: signer.id,
            };
          }
        }
      }
    }
    return null;
  }

  getBackingMap(): Map<string, string> {
    return this.backing;
  }
}

export class EsignatureEnvelopeService {
  private static store: EsignatureStore = new PrismaEsignatureStore();

  static setStore(customStore: EsignatureStore): void {
    this.store = customStore;
  }

  static resetStore(): void {
    this.store = new PrismaEsignatureStore();
  }

  /**
   * Create a new draft cryptographic e-signature envelope.
   * Computes an immutable SHA-256 hash over exact UTF-8 document bytes.
   */
  static async createEnvelope(
    input: CreateEnvelopeInput
  ): Promise<StoredEsignatureEnvelope> {
    const tenantId = typeof input.tenantId === "string" ? input.tenantId.trim() : "";
    if (!tenantId) {
      throw new EsignatureEnvelopeError("Tenant context is required.", 400, "INVALID_TENANT");
    }

    const title = sanitizeEnvelopeMetadataText(input.title);
    if (!title) {
      throw new EsignatureEnvelopeError("Envelope title is required.", 400, "INVALID_INPUT");
    }

    const documentTitle = sanitizeEnvelopeMetadataText(input.documentTitle);
    if (!documentTitle) {
      throw new EsignatureEnvelopeError("Document title is required.", 400, "INVALID_INPUT");
    }

    if (typeof input.documentContent !== "string" || input.documentContent.length === 0) {
      throw new EsignatureEnvelopeError(
        "Document content must be a non-empty string.",
        400,
        "INVALID_INPUT"
      );
    }

    const signingOrder: SigningOrderMode = input.signingOrder ?? "sequential";
    if (signingOrder !== "sequential" && signingOrder !== "parallel") {
      throw new EsignatureEnvelopeError(
        "signingOrder must be 'sequential' or 'parallel'.",
        400,
        "INVALID_INPUT"
      );
    }

    if (!Array.isArray(input.signers) || input.signers.length === 0) {
      throw new EsignatureEnvelopeError(
        "At least one signer is required.",
        400,
        "INVALID_SIGNERS"
      );
    }

    const seenEmails = new Set<string>();
    const seenOrders = new Set<number>();
    const normalizedSigners: StoredEnvelopeSigner[] = [];

    for (const rawSigner of input.signers) {
      if (!rawSigner || typeof rawSigner !== "object") {
        throw new EsignatureEnvelopeError("Invalid signer entry.", 400, "INVALID_SIGNERS");
      }

      const name = sanitizeEnvelopeMetadataText(rawSigner.name);
      if (!name) {
        throw new EsignatureEnvelopeError("Each signer must have a valid name.", 400, "INVALID_SIGNERS");
      }

      const email =
        typeof rawSigner.email === "string" ? rawSigner.email.trim().toLowerCase() : "";
      if (!EMAIL_REGEX.test(email)) {
        throw new EsignatureEnvelopeError(
          `Invalid signer email '${String(rawSigner.email ?? "")}'.`,
          400,
          "INVALID_SIGNERS"
        );
      }

      if (seenEmails.has(email)) {
        throw new EsignatureEnvelopeError(
          `Duplicate signer email '${email}' is not allowed in the same envelope.`,
          400,
          "DUPLICATE_SIGNER_EMAIL"
        );
      }
      seenEmails.add(email);

      const order = Number(rawSigner.order);
      if (!Number.isInteger(order) || order < 1) {
        throw new EsignatureEnvelopeError(
          `Signer '${email}' must have a positive integer signing order (>= 1).`,
          400,
          "INVALID_SIGNING_ORDER"
        );
      }

      if (signingOrder === "sequential" && seenOrders.has(order)) {
        throw new EsignatureEnvelopeError(
          `Duplicate sequential signing order '${order}' is not allowed.`,
          400,
          "INVALID_SIGNING_ORDER"
        );
      }
      seenOrders.add(order);

      const role = sanitizeEnvelopeMetadataText(rawSigner.role || "Signer") || "Signer";

      normalizedSigners.push({
        id: crypto.randomUUID(),
        name,
        email,
        role,
        order,
        status: "pending",
        tokenHash: null,
        tokenIssuedAt: null,
        signedAt: null,
        declinedAt: null,
        declineReason: null,
        signatureHash: null,
        signatureType: null,
        consentAccepted: false,
        ipAddress: null,
        userAgent: null,
      });
    }

    normalizedSigners.sort((a, b) => a.order - b.order);

    let expiresAtIso: string | null = null;
    if (input.expiresAt !== undefined && input.expiresAt !== null && input.expiresAt !== "") {
      const parsedDate =
        input.expiresAt instanceof Date ? input.expiresAt : new Date(input.expiresAt);
      if (Number.isNaN(parsedDate.getTime())) {
        throw new EsignatureEnvelopeError("Invalid expiresAt timestamp.", 400, "INVALID_INPUT");
      }
      expiresAtIso = parsedDate.toISOString();
    }

    const createdBy = sanitizeEnvelopeMetadataText(input.createdBy) || "system";
    const entityType = input.entityType ? sanitizeEnvelopeMetadataText(input.entityType) : null;
    const entityId = input.entityId ? sanitizeEnvelopeMetadataText(input.entityId) : null;

    // Immutable SHA-256 over exact UTF-8 document bytes
    const documentHash = sha256Hex(Buffer.from(input.documentContent, "utf8"));
    const nowIso = new Date().toISOString();
    const envelopeId = crypto.randomUUID();

    const envelope: StoredEsignatureEnvelope = {
      id: envelopeId,
      tenantId,
      title,
      documentTitle,
      documentContent: input.documentContent,
      documentHash,
      entityType,
      entityId,
      signingOrder,
      status: "draft",
      signers: normalizedSigners,
      auditTrail: [
        {
          id: crypto.randomUUID(),
          type: "ENVELOPE_CREATED",
          timestamp: nowIso,
          actorId: createdBy,
          details: {
            documentHash,
            signingOrder,
            signerCount: normalizedSigners.length,
          },
        },
      ],
      completionSeal: null,
      expiresAt: expiresAtIso,
      createdBy,
      sentBy: null,
      sentAt: null,
      completedAt: null,
      declinedAt: null,
      voidedAt: null,
      voidedBy: null,
      voidReason: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const existing = await this.store.loadEnvelopes(tenantId);
    existing.push(envelope);
    await this.store.saveEnvelopes(tenantId, existing, createdBy);

    return cloneEnvelope(envelope);
  }

  /**
   * List tenant-scoped envelopes. Never exposes raw signing tokens.
   */
  static async listEnvelopes(
    tenantId: string,
    filters?: { status?: EnvelopeStatus; entityType?: string; entityId?: string }
  ): Promise<StoredEsignatureEnvelope[]> {
    const cleanTenantId = typeof tenantId === "string" ? tenantId.trim() : "";
    if (!cleanTenantId) {
      throw new EsignatureEnvelopeError("Tenant context is required.", 400, "INVALID_TENANT");
    }

    let envelopes = await this.store.loadEnvelopes(cleanTenantId);
    if (filters?.status) {
      envelopes = envelopes.filter((e) => e.status === filters.status);
    }
    if (filters?.entityType) {
      envelopes = envelopes.filter((e) => e.entityType === filters.entityType);
    }
    if (filters?.entityId) {
      envelopes = envelopes.filter((e) => e.entityId === filters.entityId);
    }

    return envelopes
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(cloneEnvelope);
  }

  /**
   * Fetch a single tenant-scoped envelope (strictly isolated to `tenantId`).
   */
  static async getEnvelope(
    tenantId: string,
    envelopeId: string
  ): Promise<StoredEsignatureEnvelope> {
    const cleanTenantId = typeof tenantId === "string" ? tenantId.trim() : "";
    if (!cleanTenantId) {
      throw new EsignatureEnvelopeError("Tenant context is required.", 400, "INVALID_TENANT");
    }

    const envelopes = await this.store.loadEnvelopes(cleanTenantId);
    const found = envelopes.find((e) => e.id === envelopeId && e.tenantId === cleanTenantId);
    if (!found) {
      throw new EsignatureEnvelopeError("Envelope not found.", 404, "ENVELOPE_NOT_FOUND");
    }
    return cloneEnvelope(found);
  }

  /**
   * Transition envelope `draft` -> `sent`, generate 32-byte URL-safe tokens per signer,
   * store ONLY `sha256(token)` (`tokenHash`) on each signer record, append ENVELOPE_SENT audit,
   * and return raw signer links ONCE.
   */
  static async sendEnvelope(
    tenantId: string,
    envelopeId: string,
    actor: string
  ): Promise<SendEnvelopeResult> {
    const cleanTenantId = typeof tenantId === "string" ? tenantId.trim() : "";
    if (!cleanTenantId) {
      throw new EsignatureEnvelopeError("Tenant context is required.", 400, "INVALID_TENANT");
    }

    const envelopes = await this.store.loadEnvelopes(cleanTenantId);
    const idx = envelopes.findIndex((e) => e.id === envelopeId && e.tenantId === cleanTenantId);
    if (idx === -1) {
      throw new EsignatureEnvelopeError("Envelope not found.", 404, "ENVELOPE_NOT_FOUND");
    }

    const envelope = envelopes[idx];
    if (envelope.status !== "draft") {
      throw new EsignatureEnvelopeError(
        `Envelope cannot be sent from status '${envelope.status}'. Only 'draft' envelopes may be sent.`,
        409,
        "INVALID_ENVELOPE_STATE"
      );
    }

    if (envelope.expiresAt && new Date(envelope.expiresAt).getTime() <= Date.now()) {
      throw new EsignatureEnvelopeError(
        "Cannot send an envelope whose expiration timestamp is already in the past.",
        400,
        "ENVELOPE_EXPIRED"
      );
    }

    const nowIso = new Date().toISOString();
    const cleanActor = sanitizeEnvelopeMetadataText(actor) || "system";
    const signerLinks: IssuedSignerLink[] = [];

    for (const signer of envelope.signers) {
      const rawToken = crypto.randomBytes(32).toString("base64url");
      const tokenHash = sha256Hex(rawToken);
      signer.tokenHash = tokenHash;
      signer.tokenIssuedAt = nowIso;

      signerLinks.push({
        signerId: signer.id,
        name: signer.name,
        email: signer.email,
        role: signer.role,
        order: signer.order,
        token: rawToken,
        signingPath: `/api/esignature/public/${rawToken}`,
      });
    }

    envelope.status = "sent";
    envelope.sentBy = cleanActor;
    envelope.sentAt = nowIso;
    envelope.updatedAt = nowIso;
    envelope.auditTrail.push({
      id: crypto.randomUUID(),
      type: "ENVELOPE_SENT",
      timestamp: nowIso,
      actorId: cleanActor,
      details: {
        signerCount: envelope.signers.length,
        signingOrder: envelope.signingOrder,
      },
    });

    envelopes[idx] = envelope;
    await this.store.saveEnvelopes(cleanTenantId, envelopes, cleanActor);

    return {
      envelope: cloneEnvelope(envelope),
      signerLinks,
    };
  }

  /**
   * Resolve a public signing session by hashing `rawToken` with SHA-256.
   * Rejects invalid, expired, voided, declined, or already-signed links cleanly.
   */
  static async getPublicSigningSession(rawToken: string): Promise<PublicSigningSession> {
    const { envelope, signer } = await this.resolveActiveSignerSession(rawToken);

    const priorPending =
      envelope.signingOrder === "sequential"
        ? envelope.signers
            .filter((s) => s.order < signer.order && s.status !== "signed")
            .sort((a, b) => a.order - b.order)
        : [];

    const sanitizedPreview = HtmlSanitizerService.sanitizeTemplateHtml(
      envelope.documentContent,
      { allowIframes: false }
    );

    return {
      envelopeId: envelope.id,
      title: envelope.title,
      documentTitle: envelope.documentTitle,
      documentHash: envelope.documentHash,
      documentPreview: sanitizedPreview,
      signingOrder: envelope.signingOrder,
      status: envelope.status,
      expiresAt: envelope.expiresAt,
      signer: {
        id: signer.id,
        name: signer.name,
        email: signer.email,
        role: signer.role,
        order: signer.order,
        status: signer.status,
      },
      canSignNow: priorPending.length === 0,
      pendingPriorSigners: priorPending.map((s) => ({
        name: s.name,
        role: s.role,
        order: s.order,
      })),
      signersSummary: envelope.signers.map((s) => ({
        id: s.id,
        name: s.name,
        role: s.role,
        order: s.order,
        status: s.status,
        signedAt: s.signedAt,
      })),
    };
  }

  /**
   * Sign an envelope using a signer's one-time signing token.
   * Enforces explicit consent, sequential signing order (HTTP 409 SIGNING_ORDER_VIOLATION),
   * audit trail capture, and RSA-SHA256 cryptographic completion sealing.
   */
  static async signByToken(
    rawToken: string,
    input: SignByTokenInput
  ): Promise<SignByTokenResult> {
    const { tenantId, envelope, signer } = await this.resolveActiveSignerSession(rawToken);

    if (input.consentAccepted !== true) {
      throw new EsignatureEnvelopeError(
        "Explicit electronic signature consent must be accepted before signing.",
        400,
        "CONSENT_REQUIRED"
      );
    }

    if (typeof input.signatureData !== "string" || input.signatureData.trim().length === 0) {
      throw new EsignatureEnvelopeError(
        "Non-empty signatureData is required.",
        400,
        "INVALID_SIGNATURE_DATA"
      );
    }

    if (envelope.signingOrder === "sequential") {
      const priorUnsigned = envelope.signers.filter(
        (s) => s.order < signer.order && s.status !== "signed"
      );
      if (priorUnsigned.length > 0) {
        throw new EsignatureEnvelopeError(
          `Sequential signing order violation: prior signer(s) at order ${priorUnsigned
            .map((s) => s.order)
            .join(", ")} must sign before order ${signer.order}.`,
          409,
          "SIGNING_ORDER_VIOLATION"
        );
      }
    }

    const nowIso = new Date().toISOString();
    const ipAddress = sanitizeOptionalHeader(input.ipAddress, 64);
    const userAgent = sanitizeOptionalHeader(input.userAgent, 255);
    const sigType =
      input.signatureType === "drawn" || input.signatureType === "uploaded"
        ? input.signatureType
        : "typed";

    const signatureHash = sha256Hex(
      JSON.stringify({
        envelopeId: envelope.id,
        tenantId,
        signerId: signer.id,
        signerEmail: signer.email,
        documentHash: envelope.documentHash,
        signatureDataHash: sha256Hex(input.signatureData.trim()),
        signatureType: sigType,
        consentAccepted: true,
        signedAt: nowIso,
      })
    );

    const envelopes = await this.store.loadEnvelopes(tenantId);
    const idx = envelopes.findIndex((e) => e.id === envelope.id && e.tenantId === tenantId);
    if (idx === -1) {
      throw new EsignatureEnvelopeError("Envelope not found.", 404, "ENVELOPE_NOT_FOUND");
    }

    const liveEnvelope = envelopes[idx];
    const liveSigner = liveEnvelope.signers.find((s) => s.id === signer.id);
    if (!liveSigner) {
      throw new EsignatureEnvelopeError("Invalid signing token.", 404, "INVALID_SIGNING_TOKEN");
    }

    liveSigner.status = "signed";
    liveSigner.signedAt = nowIso;
    liveSigner.signatureHash = signatureHash;
    liveSigner.signatureType = sigType;
    liveSigner.consentAccepted = true;
    liveSigner.ipAddress = ipAddress;
    liveSigner.userAgent = userAgent;

    liveEnvelope.auditTrail.push({
      id: crypto.randomUUID(),
      type: "SIGNER_SIGNED",
      timestamp: nowIso,
      actorId: liveSigner.id,
      actorEmail: liveSigner.email,
      actorName: liveSigner.name,
      ipAddress: ipAddress ?? undefined,
      userAgent: userAgent ?? undefined,
      details: {
        order: liveSigner.order,
        signatureType: sigType,
        signatureHash,
        consentAccepted: true,
      },
    });

    const allSigned = liveEnvelope.signers.every((s) => s.status === "signed");
    if (allSigned) {
      const signerDigestChain = computeSignerDigestChain(liveEnvelope.signers);
      const canonicalPayload = buildCanonicalSealPayload(
        liveEnvelope.id,
        liveEnvelope.tenantId,
        liveEnvelope.documentHash,
        signerDigestChain
      );

      const signingResult = DigitalSignatureService.signPayoutFile(
        canonicalPayload,
        `Master HRMS E-Signature Seal (${liveEnvelope.tenantId})`
      );

      liveEnvelope.completionSeal = {
        algorithm: signingResult.algorithm,
        signatureDigest: signingResult.signatureDigest,
        certificateFingerprint: signingResult.certificate.fingerprintSha256,
        certificateSubject: signingResult.certificate.subject,
        certificateIssuer: signingResult.certificate.issuer,
        certificateSerial: signingResult.certificate.serialNumber,
        sealHash: signingResult.fileHash,
        signerDigestChain,
        completedAt: nowIso,
      };
      liveEnvelope.status = "completed";
      liveEnvelope.completedAt = nowIso;
      liveEnvelope.auditTrail.push({
        id: crypto.randomUUID(),
        type: "ENVELOPE_COMPLETED",
        timestamp: nowIso,
        actorId: liveSigner.id,
        actorEmail: liveSigner.email,
        details: {
          sealHash: signingResult.fileHash,
          certificateFingerprint: signingResult.certificate.fingerprintSha256,
          algorithm: signingResult.algorithm,
        },
      });
    } else {
      liveEnvelope.status = "partially_signed";
    }

    liveEnvelope.updatedAt = nowIso;
    envelopes[idx] = liveEnvelope;
    await this.store.saveEnvelopes(tenantId, envelopes, liveSigner.id);

    return {
      envelopeId: liveEnvelope.id,
      status: liveEnvelope.status,
      signerId: liveSigner.id,
      signedAt: nowIso,
      signatureHash,
      completed: liveEnvelope.status === "completed",
      completionSeal: liveEnvelope.completionSeal
        ? { ...liveEnvelope.completionSeal }
        : null,
    };
  }

  /**
   * Decline an envelope via a signer's public token.
   */
  static async declineByToken(
    rawToken: string,
    input: DeclineByTokenInput
  ): Promise<DeclineByTokenResult> {
    const { tenantId, envelope, signer } = await this.resolveActiveSignerSession(rawToken);

    const cleanReason = sanitizeEnvelopeMetadataText(input.reason);
    if (!cleanReason) {
      throw new EsignatureEnvelopeError(
        "A reason is required to decline an envelope.",
        400,
        "DECLINE_REASON_REQUIRED"
      );
    }

    const nowIso = new Date().toISOString();
    const ipAddress = sanitizeOptionalHeader(input.ipAddress, 64);
    const userAgent = sanitizeOptionalHeader(input.userAgent, 255);

    const envelopes = await this.store.loadEnvelopes(tenantId);
    const idx = envelopes.findIndex((e) => e.id === envelope.id && e.tenantId === tenantId);
    if (idx === -1) {
      throw new EsignatureEnvelopeError("Envelope not found.", 404, "ENVELOPE_NOT_FOUND");
    }

    const liveEnvelope = envelopes[idx];
    const liveSigner = liveEnvelope.signers.find((s) => s.id === signer.id);
    if (!liveSigner) {
      throw new EsignatureEnvelopeError("Invalid signing token.", 404, "INVALID_SIGNING_TOKEN");
    }

    liveSigner.status = "declined";
    liveSigner.declinedAt = nowIso;
    liveSigner.declineReason = cleanReason;
    liveSigner.ipAddress = ipAddress;
    liveSigner.userAgent = userAgent;

    liveEnvelope.status = "declined";
    liveEnvelope.declinedAt = nowIso;
    liveEnvelope.updatedAt = nowIso;
    liveEnvelope.auditTrail.push({
      id: crypto.randomUUID(),
      type: "SIGNER_DECLINED",
      timestamp: nowIso,
      actorId: liveSigner.id,
      actorEmail: liveSigner.email,
      actorName: liveSigner.name,
      ipAddress: ipAddress ?? undefined,
      userAgent: userAgent ?? undefined,
      details: {
        order: liveSigner.order,
        reason: cleanReason,
      },
    });

    envelopes[idx] = liveEnvelope;
    await this.store.saveEnvelopes(tenantId, envelopes, liveSigner.id);

    return {
      envelopeId: liveEnvelope.id,
      status: liveEnvelope.status,
      signerId: liveSigner.id,
      declinedAt: nowIso,
      reason: cleanReason,
    };
  }

  /**
   * Void an envelope by an authorized tenant actor. Completed envelopes cannot be voided.
   */
  static async voidEnvelope(
    tenantId: string,
    envelopeId: string,
    actor: string,
    reason: string
  ): Promise<StoredEsignatureEnvelope> {
    const cleanTenantId = typeof tenantId === "string" ? tenantId.trim() : "";
    if (!cleanTenantId) {
      throw new EsignatureEnvelopeError("Tenant context is required.", 400, "INVALID_TENANT");
    }

    const cleanReason = sanitizeEnvelopeMetadataText(reason);
    if (!cleanReason) {
      throw new EsignatureEnvelopeError(
        "A reason is required to void an envelope.",
        400,
        "VOID_REASON_REQUIRED"
      );
    }

    const envelopes = await this.store.loadEnvelopes(cleanTenantId);
    const idx = envelopes.findIndex((e) => e.id === envelopeId && e.tenantId === cleanTenantId);
    if (idx === -1) {
      throw new EsignatureEnvelopeError("Envelope not found.", 404, "ENVELOPE_NOT_FOUND");
    }

    const envelope = envelopes[idx];
    if (envelope.status === "completed") {
      throw new EsignatureEnvelopeError(
        "Completed envelopes are cryptographically sealed and cannot be voided.",
        409,
        "CANNOT_VOID_COMPLETED"
      );
    }
    if (envelope.status === "voided") {
      throw new EsignatureEnvelopeError(
        "Envelope has already been voided.",
        409,
        "ENVELOPE_ALREADY_VOIDED"
      );
    }

    const nowIso = new Date().toISOString();
    const cleanActor = sanitizeEnvelopeMetadataText(actor) || "system";

    envelope.status = "voided";
    envelope.voidedAt = nowIso;
    envelope.voidedBy = cleanActor;
    envelope.voidReason = cleanReason;
    envelope.updatedAt = nowIso;
    envelope.auditTrail.push({
      id: crypto.randomUUID(),
      type: "ENVELOPE_VOIDED",
      timestamp: nowIso,
      actorId: cleanActor,
      details: { reason: cleanReason },
    });

    envelopes[idx] = envelope;
    await this.store.saveEnvelopes(cleanTenantId, envelopes, cleanActor);

    return cloneEnvelope(envelope);
  }

  /**
   * Cryptographically verify envelope document integrity & RSA-SHA256 completion seal.
   * Detects even 1-byte post-signing tampering of the document or stored seal metadata.
   */
  static async verifyEnvelopeIntegrity(
    tenantId: string,
    envelopeId: string,
    documentContent?: string
  ): Promise<VerifyEnvelopeIntegrityResult> {
    const envelope = await this.getEnvelope(tenantId, envelopeId);
    const contentToVerify =
      documentContent !== undefined ? documentContent : envelope.documentContent;

    const computedDocumentHash = sha256Hex(Buffer.from(contentToVerify, "utf8"));
    const documentMatches = timingSafeEqualHex(computedDocumentHash, envelope.documentHash);

    let sealValid = false;
    if (envelope.status === "completed" && envelope.completionSeal) {
      const recomputedSignerChain = computeSignerDigestChain(envelope.signers);
      const signerChainMatches = timingSafeEqualHex(
        recomputedSignerChain,
        envelope.completionSeal.signerDigestChain
      );

      const reconstructedPayload = buildCanonicalSealPayload(
        envelope.id,
        envelope.tenantId,
        computedDocumentHash,
        recomputedSignerChain
      );

      const sealHashMatches = timingSafeEqualHex(
        sha256Hex(reconstructedPayload),
        envelope.completionSeal.sealHash
      );

      const sigCheck = DigitalSignatureService.verifySignature(
        reconstructedPayload,
        envelope.completionSeal.signatureDigest
      );

      sealValid = Boolean(signerChainMatches && sealHashMatches && sigCheck.isValid);
    }

    const isCompleted = envelope.status === "completed";
    const valid = isCompleted ? Boolean(documentMatches && sealValid) : false;
    const tamperDetected = isCompleted
      ? !documentMatches || !sealValid
      : !documentMatches;

    return {
      envelopeId: envelope.id,
      status: envelope.status,
      valid,
      documentMatches,
      sealValid,
      tamperDetected,
      expectedDocumentHash: envelope.documentHash,
      computedDocumentHash,
      auditEventCount: envelope.auditTrail.length,
      certificateFingerprint: envelope.completionSeal?.certificateFingerprint ?? null,
      completedAt: envelope.completionSeal?.completedAt ?? null,
      verifiedAt: new Date().toISOString(),
    };
  }

  private static async resolveActiveSignerSession(rawToken: string): Promise<{
    tenantId: string;
    envelope: StoredEsignatureEnvelope;
    signer: StoredEnvelopeSigner;
  }> {
    const cleaned = typeof rawToken === "string" ? rawToken.trim() : "";
    if (!cleaned || cleaned.length < 16) {
      throw new EsignatureEnvelopeError(
        "Invalid or unrecognized signing token.",
        404,
        "INVALID_SIGNING_TOKEN"
      );
    }

    const tokenHash = sha256Hex(cleaned);
    const match = await this.store.findByTokenHash(tokenHash);
    if (!match) {
      throw new EsignatureEnvelopeError(
        "Invalid or unrecognized signing token.",
        404,
        "INVALID_SIGNING_TOKEN"
      );
    }

    const { tenantId, envelope, signerId } = match;
    const signer = envelope.signers.find((s) => s.id === signerId);
    if (!signer) {
      throw new EsignatureEnvelopeError(
        "Invalid or unrecognized signing token.",
        404,
        "INVALID_SIGNING_TOKEN"
      );
    }

    if (envelope.status === "voided") {
      throw new EsignatureEnvelopeError(
        "This signing envelope has been voided and is no longer active.",
        410,
        "ENVELOPE_VOIDED"
      );
    }

    if (envelope.status === "declined" || signer.status === "declined") {
      throw new EsignatureEnvelopeError(
        "This signing envelope has already been declined.",
        409,
        "ENVELOPE_DECLINED"
      );
    }

    if (envelope.status === "completed") {
      throw new EsignatureEnvelopeError(
        "This signing envelope has already been completed.",
        409,
        "ENVELOPE_ALREADY_COMPLETED"
      );
    }

    if (signer.status === "signed") {
      throw new EsignatureEnvelopeError(
        "You have already signed this envelope.",
        409,
        "ALREADY_SIGNED"
      );
    }

    if (envelope.status === "draft") {
      throw new EsignatureEnvelopeError(
        "This envelope has not been sent for signing yet.",
        409,
        "INVALID_ENVELOPE_STATE"
      );
    }

    if (envelope.expiresAt && new Date(envelope.expiresAt).getTime() <= Date.now()) {
      throw new EsignatureEnvelopeError(
        "This signing link has expired.",
        410,
        "ENVELOPE_EXPIRED"
      );
    }

    return { tenantId, envelope, signer };
  }
}
