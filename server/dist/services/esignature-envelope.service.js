"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EsignatureEnvelopeService = exports.InMemoryEsignatureStore = exports.PrismaEsignatureStore = exports.EsignatureEnvelopeError = exports.ESIGNATURE_SETTING_KEY = exports.ESIGNATURE_SETTING_GROUP = void 0;
exports.sha256Hex = sha256Hex;
exports.sanitizeEnvelopeMetadataText = sanitizeEnvelopeMetadataText;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../prisma");
const digital_signature_service_1 = require("./digital-signature.service");
const html_sanitizer_service_1 = require("./security/html-sanitizer.service");
exports.ESIGNATURE_SETTING_GROUP = "esignature_envelopes";
exports.ESIGNATURE_SETTING_KEY = "envelopes";
class EsignatureEnvelopeError extends Error {
    statusCode;
    code;
    constructor(message, statusCode, code) {
        super(message);
        this.name = "EsignatureEnvelopeError";
        this.statusCode = statusCode;
        this.code = code;
    }
}
exports.EsignatureEnvelopeError = EsignatureEnvelopeError;
const EMAIL_REGEX = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;
const EXPLICIT_EVENT_HANDLER_REGEX = /\b(?:onerror|onload|onclick|ondblclick|onmouseover|onmouseenter|onmouseleave|onmousemove|onmousedown|onmouseup|onfocus|onblur|onsubmit|onchange|oninput|onkeydown|onkeyup|onkeypress|ontoggle|onanimationstart|onanimationend|ontransitionend|onpointerover|onpointerenter|onwheel|onscroll|onauxclick|oncontextmenu)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const DANGEROUS_SCHEME_REGEX = /\b(?:javascript|vbscript)\s*:/gi;
function getDb() {
    return prisma_1.rawPrisma || prisma_1.prisma;
}
function sha256Hex(value) {
    const buf = Buffer.isBuffer(value) ? value : Buffer.from(value, "utf8");
    return crypto_1.default.createHash("sha256").update(buf).digest("hex");
}
function timingSafeEqualHex(a, b) {
    if (!a || !b || typeof a !== "string" || typeof b !== "string")
        return false;
    if (a.length !== b.length || a.length % 2 !== 0)
        return false;
    if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b))
        return false;
    const bufA = Buffer.from(a, "hex");
    const bufB = Buffer.from(b, "hex");
    if (bufA.length !== bufB.length)
        return false;
    return crypto_1.default.timingSafeEqual(bufA, bufB);
}
/**
 * Strips all HTML tags, dangerous containers (<script>, <svg>, etc.),
 * inline DOM event handlers, and scriptable URI schemes into safe plain text.
 */
function sanitizeEnvelopeMetadataText(raw) {
    if (typeof raw !== "string")
        return "";
    const templateSafe = html_sanitizer_service_1.HtmlSanitizerService.sanitizeTemplateHtml(raw, {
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
function sanitizeOptionalHeader(raw, maxLen = 255) {
    if (typeof raw !== "string")
        return null;
    const clean = sanitizeEnvelopeMetadataText(raw).slice(0, maxLen);
    return clean.length > 0 ? clean : null;
}
function cloneEnvelope(envelope) {
    return JSON.parse(JSON.stringify(envelope));
}
function computeSignerDigestChain(signers) {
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
function buildCanonicalSealPayload(envelopeId, tenantId, documentHash, signerDigestChain) {
    return JSON.stringify({
        version: 1,
        envelopeId,
        tenantId,
        documentHash,
        signerDigestChain,
    });
}
function extractEnvelopesFromValueJson(raw) {
    if (Array.isArray(raw)) {
        return raw;
    }
    if (raw && typeof raw === "object" && Array.isArray(raw.envelopes)) {
        return raw.envelopes;
    }
    return [];
}
/**
 * Durable per-tenant PostgreSQL persistence backed by Prisma `Setting`
 * (`scope: "TENANT"`, `scopeId: tenantId`, `group: "esignature_envelopes"`, `key: "envelopes"`).
 */
class PrismaEsignatureStore {
    async loadEnvelopes(tenantId) {
        const db = getDb();
        const setting = await db.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: exports.ESIGNATURE_SETTING_GROUP,
                key: exports.ESIGNATURE_SETTING_KEY,
            },
        });
        return extractEnvelopesFromValueJson(setting?.valueJson).map(cloneEnvelope);
    }
    async saveEnvelopes(tenantId, envelopes, actorId) {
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
                    key: exports.ESIGNATURE_SETTING_KEY,
                },
            },
            create: {
                scope: "TENANT",
                scopeId: tenantId,
                group: exports.ESIGNATURE_SETTING_GROUP,
                key: exports.ESIGNATURE_SETTING_KEY,
                valueType: "json",
                valueJson: payload,
                isSecret: false,
                updatedBy: actorId || null,
            },
            update: {
                group: exports.ESIGNATURE_SETTING_GROUP,
                valueJson: payload,
                updatedBy: actorId || null,
            },
        });
    }
    async findByTokenHash(tokenHash) {
        const db = getDb();
        const rows = await db.setting.findMany({
            where: {
                scope: "TENANT",
                group: exports.ESIGNATURE_SETTING_GROUP,
                key: exports.ESIGNATURE_SETTING_KEY,
            },
        });
        for (const row of rows) {
            const tenantId = row.scopeId;
            if (!tenantId)
                continue;
            const envelopes = extractEnvelopesFromValueJson(row.valueJson);
            for (const env of envelopes) {
                if (!Array.isArray(env.signers))
                    continue;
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
exports.PrismaEsignatureStore = PrismaEsignatureStore;
/**
 * Injectable serialized in-memory store for deterministic DB-free Vitest suites.
 */
class InMemoryEsignatureStore {
    backing;
    constructor(backing) {
        this.backing = backing || new Map();
    }
    async loadEnvelopes(tenantId) {
        const serialized = this.backing.get(tenantId);
        if (!serialized)
            return [];
        const parsed = JSON.parse(serialized);
        return Array.isArray(parsed) ? parsed : [];
    }
    async saveEnvelopes(tenantId, envelopes) {
        this.backing.set(tenantId, JSON.stringify(envelopes));
    }
    async findByTokenHash(tokenHash) {
        for (const [tenantId, serialized] of this.backing.entries()) {
            const parsed = JSON.parse(serialized);
            if (!Array.isArray(parsed))
                continue;
            for (const env of parsed) {
                if (!Array.isArray(env.signers))
                    continue;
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
    getBackingMap() {
        return this.backing;
    }
}
exports.InMemoryEsignatureStore = InMemoryEsignatureStore;
class EsignatureEnvelopeService {
    static store = new PrismaEsignatureStore();
    static setStore(customStore) {
        this.store = customStore;
    }
    static resetStore() {
        this.store = new PrismaEsignatureStore();
    }
    /**
     * Create a new draft cryptographic e-signature envelope.
     * Computes an immutable SHA-256 hash over exact UTF-8 document bytes.
     */
    static async createEnvelope(input) {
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
            throw new EsignatureEnvelopeError("Document content must be a non-empty string.", 400, "INVALID_INPUT");
        }
        const signingOrder = input.signingOrder ?? "sequential";
        if (signingOrder !== "sequential" && signingOrder !== "parallel") {
            throw new EsignatureEnvelopeError("signingOrder must be 'sequential' or 'parallel'.", 400, "INVALID_INPUT");
        }
        if (!Array.isArray(input.signers) || input.signers.length === 0) {
            throw new EsignatureEnvelopeError("At least one signer is required.", 400, "INVALID_SIGNERS");
        }
        const seenEmails = new Set();
        const seenOrders = new Set();
        const normalizedSigners = [];
        for (const rawSigner of input.signers) {
            if (!rawSigner || typeof rawSigner !== "object") {
                throw new EsignatureEnvelopeError("Invalid signer entry.", 400, "INVALID_SIGNERS");
            }
            const name = sanitizeEnvelopeMetadataText(rawSigner.name);
            if (!name) {
                throw new EsignatureEnvelopeError("Each signer must have a valid name.", 400, "INVALID_SIGNERS");
            }
            const email = typeof rawSigner.email === "string" ? rawSigner.email.trim().toLowerCase() : "";
            if (!EMAIL_REGEX.test(email)) {
                throw new EsignatureEnvelopeError(`Invalid signer email '${String(rawSigner.email ?? "")}'.`, 400, "INVALID_SIGNERS");
            }
            if (seenEmails.has(email)) {
                throw new EsignatureEnvelopeError(`Duplicate signer email '${email}' is not allowed in the same envelope.`, 400, "DUPLICATE_SIGNER_EMAIL");
            }
            seenEmails.add(email);
            const order = Number(rawSigner.order);
            if (!Number.isInteger(order) || order < 1) {
                throw new EsignatureEnvelopeError(`Signer '${email}' must have a positive integer signing order (>= 1).`, 400, "INVALID_SIGNING_ORDER");
            }
            if (signingOrder === "sequential" && seenOrders.has(order)) {
                throw new EsignatureEnvelopeError(`Duplicate sequential signing order '${order}' is not allowed.`, 400, "INVALID_SIGNING_ORDER");
            }
            seenOrders.add(order);
            const role = sanitizeEnvelopeMetadataText(rawSigner.role || "Signer") || "Signer";
            normalizedSigners.push({
                id: crypto_1.default.randomUUID(),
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
        let expiresAtIso = null;
        if (input.expiresAt !== undefined && input.expiresAt !== null && input.expiresAt !== "") {
            const parsedDate = input.expiresAt instanceof Date ? input.expiresAt : new Date(input.expiresAt);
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
        const envelopeId = crypto_1.default.randomUUID();
        const envelope = {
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
                    id: crypto_1.default.randomUUID(),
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
    static async listEnvelopes(tenantId, filters) {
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
    static async getEnvelope(tenantId, envelopeId) {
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
    static async sendEnvelope(tenantId, envelopeId, actor) {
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
            throw new EsignatureEnvelopeError(`Envelope cannot be sent from status '${envelope.status}'. Only 'draft' envelopes may be sent.`, 409, "INVALID_ENVELOPE_STATE");
        }
        if (envelope.expiresAt && new Date(envelope.expiresAt).getTime() <= Date.now()) {
            throw new EsignatureEnvelopeError("Cannot send an envelope whose expiration timestamp is already in the past.", 400, "ENVELOPE_EXPIRED");
        }
        const nowIso = new Date().toISOString();
        const cleanActor = sanitizeEnvelopeMetadataText(actor) || "system";
        const signerLinks = [];
        for (const signer of envelope.signers) {
            const rawToken = crypto_1.default.randomBytes(32).toString("base64url");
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
            id: crypto_1.default.randomUUID(),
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
    static async getPublicSigningSession(rawToken) {
        const { envelope, signer } = await this.resolveActiveSignerSession(rawToken);
        const priorPending = envelope.signingOrder === "sequential"
            ? envelope.signers
                .filter((s) => s.order < signer.order && s.status !== "signed")
                .sort((a, b) => a.order - b.order)
            : [];
        const sanitizedPreview = html_sanitizer_service_1.HtmlSanitizerService.sanitizeTemplateHtml(envelope.documentContent, { allowIframes: false });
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
    static async signByToken(rawToken, input) {
        const { tenantId, envelope, signer } = await this.resolveActiveSignerSession(rawToken);
        if (input.consentAccepted !== true) {
            throw new EsignatureEnvelopeError("Explicit electronic signature consent must be accepted before signing.", 400, "CONSENT_REQUIRED");
        }
        if (typeof input.signatureData !== "string" || input.signatureData.trim().length === 0) {
            throw new EsignatureEnvelopeError("Non-empty signatureData is required.", 400, "INVALID_SIGNATURE_DATA");
        }
        if (envelope.signingOrder === "sequential") {
            const priorUnsigned = envelope.signers.filter((s) => s.order < signer.order && s.status !== "signed");
            if (priorUnsigned.length > 0) {
                throw new EsignatureEnvelopeError(`Sequential signing order violation: prior signer(s) at order ${priorUnsigned
                    .map((s) => s.order)
                    .join(", ")} must sign before order ${signer.order}.`, 409, "SIGNING_ORDER_VIOLATION");
            }
        }
        const nowIso = new Date().toISOString();
        const ipAddress = sanitizeOptionalHeader(input.ipAddress, 64);
        const userAgent = sanitizeOptionalHeader(input.userAgent, 255);
        const sigType = input.signatureType === "drawn" || input.signatureType === "uploaded"
            ? input.signatureType
            : "typed";
        const signatureHash = sha256Hex(JSON.stringify({
            envelopeId: envelope.id,
            tenantId,
            signerId: signer.id,
            signerEmail: signer.email,
            documentHash: envelope.documentHash,
            signatureDataHash: sha256Hex(input.signatureData.trim()),
            signatureType: sigType,
            consentAccepted: true,
            signedAt: nowIso,
        }));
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
            id: crypto_1.default.randomUUID(),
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
            const canonicalPayload = buildCanonicalSealPayload(liveEnvelope.id, liveEnvelope.tenantId, liveEnvelope.documentHash, signerDigestChain);
            const signingResult = digital_signature_service_1.DigitalSignatureService.signPayoutFile(canonicalPayload, `Master HRMS E-Signature Seal (${liveEnvelope.tenantId})`);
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
                id: crypto_1.default.randomUUID(),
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
        }
        else {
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
    static async declineByToken(rawToken, input) {
        const { tenantId, envelope, signer } = await this.resolveActiveSignerSession(rawToken);
        const cleanReason = sanitizeEnvelopeMetadataText(input.reason);
        if (!cleanReason) {
            throw new EsignatureEnvelopeError("A reason is required to decline an envelope.", 400, "DECLINE_REASON_REQUIRED");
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
            id: crypto_1.default.randomUUID(),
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
    static async voidEnvelope(tenantId, envelopeId, actor, reason) {
        const cleanTenantId = typeof tenantId === "string" ? tenantId.trim() : "";
        if (!cleanTenantId) {
            throw new EsignatureEnvelopeError("Tenant context is required.", 400, "INVALID_TENANT");
        }
        const cleanReason = sanitizeEnvelopeMetadataText(reason);
        if (!cleanReason) {
            throw new EsignatureEnvelopeError("A reason is required to void an envelope.", 400, "VOID_REASON_REQUIRED");
        }
        const envelopes = await this.store.loadEnvelopes(cleanTenantId);
        const idx = envelopes.findIndex((e) => e.id === envelopeId && e.tenantId === cleanTenantId);
        if (idx === -1) {
            throw new EsignatureEnvelopeError("Envelope not found.", 404, "ENVELOPE_NOT_FOUND");
        }
        const envelope = envelopes[idx];
        if (envelope.status === "completed") {
            throw new EsignatureEnvelopeError("Completed envelopes are cryptographically sealed and cannot be voided.", 409, "CANNOT_VOID_COMPLETED");
        }
        if (envelope.status === "voided") {
            throw new EsignatureEnvelopeError("Envelope has already been voided.", 409, "ENVELOPE_ALREADY_VOIDED");
        }
        const nowIso = new Date().toISOString();
        const cleanActor = sanitizeEnvelopeMetadataText(actor) || "system";
        envelope.status = "voided";
        envelope.voidedAt = nowIso;
        envelope.voidedBy = cleanActor;
        envelope.voidReason = cleanReason;
        envelope.updatedAt = nowIso;
        envelope.auditTrail.push({
            id: crypto_1.default.randomUUID(),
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
    static async verifyEnvelopeIntegrity(tenantId, envelopeId, documentContent) {
        const envelope = await this.getEnvelope(tenantId, envelopeId);
        const contentToVerify = documentContent !== undefined ? documentContent : envelope.documentContent;
        const computedDocumentHash = sha256Hex(Buffer.from(contentToVerify, "utf8"));
        const documentMatches = timingSafeEqualHex(computedDocumentHash, envelope.documentHash);
        let sealValid = false;
        if (envelope.status === "completed" && envelope.completionSeal) {
            const recomputedSignerChain = computeSignerDigestChain(envelope.signers);
            const signerChainMatches = timingSafeEqualHex(recomputedSignerChain, envelope.completionSeal.signerDigestChain);
            const reconstructedPayload = buildCanonicalSealPayload(envelope.id, envelope.tenantId, computedDocumentHash, recomputedSignerChain);
            const sealHashMatches = timingSafeEqualHex(sha256Hex(reconstructedPayload), envelope.completionSeal.sealHash);
            const sigCheck = digital_signature_service_1.DigitalSignatureService.verifySignature(reconstructedPayload, envelope.completionSeal.signatureDigest);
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
    static async resolveActiveSignerSession(rawToken) {
        const cleaned = typeof rawToken === "string" ? rawToken.trim() : "";
        if (!cleaned || cleaned.length < 16) {
            throw new EsignatureEnvelopeError("Invalid or unrecognized signing token.", 404, "INVALID_SIGNING_TOKEN");
        }
        const tokenHash = sha256Hex(cleaned);
        const match = await this.store.findByTokenHash(tokenHash);
        if (!match) {
            throw new EsignatureEnvelopeError("Invalid or unrecognized signing token.", 404, "INVALID_SIGNING_TOKEN");
        }
        const { tenantId, envelope, signerId } = match;
        const signer = envelope.signers.find((s) => s.id === signerId);
        if (!signer) {
            throw new EsignatureEnvelopeError("Invalid or unrecognized signing token.", 404, "INVALID_SIGNING_TOKEN");
        }
        if (envelope.status === "voided") {
            throw new EsignatureEnvelopeError("This signing envelope has been voided and is no longer active.", 410, "ENVELOPE_VOIDED");
        }
        if (envelope.status === "declined" || signer.status === "declined") {
            throw new EsignatureEnvelopeError("This signing envelope has already been declined.", 409, "ENVELOPE_DECLINED");
        }
        if (envelope.status === "completed") {
            throw new EsignatureEnvelopeError("This signing envelope has already been completed.", 409, "ENVELOPE_ALREADY_COMPLETED");
        }
        if (signer.status === "signed") {
            throw new EsignatureEnvelopeError("You have already signed this envelope.", 409, "ALREADY_SIGNED");
        }
        if (envelope.status === "draft") {
            throw new EsignatureEnvelopeError("This envelope has not been sent for signing yet.", 409, "INVALID_ENVELOPE_STATE");
        }
        if (envelope.expiresAt && new Date(envelope.expiresAt).getTime() <= Date.now()) {
            throw new EsignatureEnvelopeError("This signing link has expired.", 410, "ENVELOPE_EXPIRED");
        }
        return { tenantId, envelope, signer };
    }
}
exports.EsignatureEnvelopeService = EsignatureEnvelopeService;
