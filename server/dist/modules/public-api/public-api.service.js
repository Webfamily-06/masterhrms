"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PublicApiService = exports.PUBLIC_API_SUPPORTED_SCOPES = void 0;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../../prisma");
const audit_service_1 = require("../../services/audit.service");
const outbox_service_1 = require("../../services/outbox.service");
const crypto_config_1 = require("../../lib/crypto-config");
const security_cache_1 = require("../../lib/security-cache");
const db = prisma_1.rawPrisma || prisma_1.prisma;
exports.PUBLIC_API_SUPPORTED_SCOPES = [
    "employees:read",
    "employees:write",
    "attendance:read",
    "attendance:write",
    "leave:read",
    "leave:write",
    "org:read",
    "payroll:read",
];
const PUBLIC_API_RL_PREFIX = "public_api:rl:";
const publicApiIdempotencyCache = (0, security_cache_1.createBoundedSecurityCache)({
    namespace: "public_api:idempotency",
    maxKeys: 10_000,
    defaultTtlMs: 24 * 60 * 60 * 1000,
    serialize: (v) => JSON.stringify(v),
    deserialize: (raw) => {
        try {
            return JSON.parse(raw);
        }
        catch {
            return null;
        }
    },
});
class PublicApiService {
    /**
     * Reset the rate limiter and idempotency caches (useful for tests)
     */
    static resetRateLimiter() {
        const store = (0, security_cache_1.getDefaultSecurityCacheStore)();
        if (store.deleteByPrefix) {
            void store.deleteByPrefix(PUBLIC_API_RL_PREFIX).catch(() => { });
        }
        else if (store.clear) {
            void store.clear().catch(() => { });
        }
        publicApiIdempotencyCache.clear();
    }
    static getRateLimiterRuntimeStatus() {
        return (0, security_cache_1.getSecurityCacheRuntimeStatus)();
    }
    static async getIdempotentResponse(tenantId, endpoint, idempotencyKey) {
        if (!idempotencyKey.trim())
            return undefined;
        return publicApiIdempotencyCache.getAsync(`${tenantId}:${endpoint}:${idempotencyKey.trim()}`);
    }
    static async saveIdempotentResponse(tenantId, endpoint, idempotencyKey, statusCode, body) {
        if (!idempotencyKey.trim())
            return;
        await publicApiIdempotencyCache.setAsync(`${tenantId}:${endpoint}:${idempotencyKey.trim()}`, {
            statusCode,
            body,
            recordedAt: new Date().toISOString(),
        });
    }
    /**
     * Generate SHA-256 hash of a raw key
     */
    static hashKey(rawKey) {
        return crypto_1.default.createHash("sha256").update(rawKey).digest("hex");
    }
    /**
     * Create a new tenant API key.
     * Generates a high-entropy key prefixed with mhr_live_.
     * Returns raw key ONCE and stores only SHA-256 hash in DB.
     */
    static async createApiKey(tenantId, userId, input) {
        if (!input.name || input.name.trim().length === 0) {
            throw new Error("API key name is required");
        }
        const keyId = crypto_1.default.randomUUID();
        const entropy = crypto_1.default.randomBytes(24).toString("hex");
        const rawKey = `mhr_live_${entropy}`;
        const keyHash = this.hashKey(rawKey);
        const keyPrefix = `mhr_live_${entropy.slice(0, 8)}...`;
        const scopes = input.scopes && input.scopes.length > 0
            ? input.scopes
            : ["employees:read", "attendance:read"];
        const rateLimit = input.rateLimit && input.rateLimit > 0 ? input.rateLimit : 60;
        const record = {
            id: keyId,
            name: input.name.trim(),
            keyPrefix,
            keyHash,
            scopes,
            rateLimit,
            status: "active",
            createdAt: new Date().toISOString(),
            createdBy: userId,
            lastUsedAt: null,
            revokedAt: null,
        };
        await db.setting.create({
            data: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "public_api_keys",
                key: `api_key:${keyId}`,
                valueJson: record,
                valueType: "json",
                isSecret: false,
                version: 1,
                updatedBy: userId,
            },
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: userId,
            action: "public_api.key.created",
            entityType: "ApiKey",
            entityId: keyId,
            newState: { keyId, name: record.name, scopes, rateLimit },
        }).catch(() => { });
        await outbox_service_1.OutboxService.createOutboxEvent({
            tenantId,
            eventType: "public-api.key.created",
            entityType: "ApiKey",
            entityId: keyId,
            actorId: userId,
            payload: { keyId, name: record.name, scopes },
        }).catch(() => { });
        const { keyHash: _, ...safeKey } = record;
        return {
            rawKey,
            key: safeKey,
        };
    }
    /**
     * List all API keys for a tenant (never exposes raw keys or hashes).
     */
    static async listApiKeys(tenantId) {
        const rows = await db.setting.findMany({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "public_api_keys",
                key: { startsWith: "api_key:" },
            },
            orderBy: { createdAt: "desc" },
            take: 200,
        });
        return rows.map((r) => {
            const data = r.valueJson;
            const { keyHash: _, ...safeKey } = data;
            return safeKey;
        });
    }
    /**
     * Revoke an API key.
     */
    static async revokeApiKey(tenantId, keyId, userId) {
        const row = await db.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "public_api_keys",
                key: `api_key:${keyId}`,
            },
        });
        if (!row) {
            throw new Error("API key not found");
        }
        const data = row.valueJson;
        data.status = "revoked";
        data.revokedAt = new Date().toISOString();
        await db.setting.update({
            where: { id: row.id },
            data: {
                valueJson: data,
                updatedBy: userId,
            },
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: userId,
            action: "public_api.key.revoked",
            entityType: "ApiKey",
            entityId: keyId,
            newState: { keyId, name: data.name },
        }).catch(() => { });
        await outbox_service_1.OutboxService.createOutboxEvent({
            tenantId,
            eventType: "public-api.key.revoked",
            entityType: "ApiKey",
            entityId: keyId,
            actorId: userId,
            payload: { keyId, name: data.name },
        }).catch(() => { });
        const { keyHash: _, ...safeKey } = data;
        return safeKey;
    }
    /**
     * Permanently delete an API key record.
     */
    static async deleteApiKey(tenantId, keyId, userId) {
        const row = await db.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "public_api_keys",
                key: `api_key:${keyId}`,
            },
        });
        if (!row) {
            throw new Error("API key not found");
        }
        await db.setting.delete({ where: { id: row.id } });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: userId,
            action: "public_api.key.deleted",
            entityType: "ApiKey",
            entityId: keyId,
        }).catch(() => { });
        return true;
    }
    /**
     * Verify an incoming raw API key against tenant keys, enforce centralized
     * `security-cache.ts` sliding-window rate limits, and verify scopes.
     */
    static async verifyApiKey(rawKey, requiredScope) {
        if (!rawKey || !rawKey.startsWith("mhr_live_")) {
            return { valid: false, error: "INVALID_KEY" };
        }
        const keyHash = this.hashKey(rawKey);
        const rows = await db.setting.findMany({
            where: {
                scope: "TENANT",
                group: "public_api_keys",
                key: { startsWith: "api_key:" },
            },
            take: 5000,
        });
        let matchedRow = null;
        let matchedRecord = null;
        for (const r of rows) {
            const data = r.valueJson;
            if (data && typeof data.keyHash === "string" && (0, crypto_config_1.timingSafeEqualHex)(data.keyHash, keyHash)) {
                matchedRow = r;
                matchedRecord = data;
                break;
            }
        }
        if (!matchedRow || !matchedRecord) {
            return { valid: false, error: "INVALID_KEY" };
        }
        if (matchedRecord.status !== "active") {
            return { valid: false, error: "REVOKED_KEY" };
        }
        if (requiredScope && !matchedRecord.scopes.includes(requiredScope) && !matchedRecord.scopes.includes("*")) {
            return { valid: false, error: "INSUFFICIENT_SCOPE" };
        }
        // FIX-050 + FIX-068: Enforce rate limits through centralized security-cache store
        // (automatically Redis-backed when UPSTASH_REDIS_REST_* is set, bounded memory otherwise)
        const store = (0, security_cache_1.getDefaultSecurityCacheStore)();
        const rateLimitScope = store.isDistributed
            ? "distributed_redis"
            : "process_local_bounded";
        const { count, ttlSeconds } = await store.increment(`${PUBLIC_API_RL_PREFIX}${keyHash}`, 60);
        if (count > matchedRecord.rateLimit) {
            return {
                valid: false,
                error: "RATE_LIMIT_EXCEEDED",
                rateLimitRemaining: 0,
                rateLimitResetSeconds: ttlSeconds,
                rateLimitScope,
            };
        }
        matchedRecord.lastUsedAt = new Date().toISOString();
        db.setting
            .update({
            where: { id: matchedRow.id },
            data: { valueJson: matchedRecord },
        })
            .catch(() => { });
        return {
            valid: true,
            tenantId: matchedRow.scopeId || undefined,
            keyId: matchedRecord.id,
            name: matchedRecord.name,
            scopes: matchedRecord.scopes,
            rateLimitRemaining: Math.max(0, matchedRecord.rateLimit - count),
            rateLimitResetSeconds: ttlSeconds,
            rateLimitScope,
        };
    }
    /**
     * FIX-050: OpenAPI 3.1.0 specification covering all Read and Write Public REST API endpoints.
     */
    static getOpenApiSpec() {
        const idempotencyHeaderParam = {
            name: "Idempotency-Key",
            in: "header",
            required: false,
            description: "Optional caller-supplied idempotency key (8-128 chars) preventing duplicate writes within a 24h window.",
            schema: { type: "string", minLength: 8, maxLength: 128 },
        };
        const standardErrorResponses = {
            400: { description: "Validation error — malformed or missing fields" },
            401: { description: "Unauthorized — invalid or revoked mhr_live_* API key" },
            403: { description: "Forbidden — API key missing required scope" },
            404: { description: "Resource not found in authenticated tenant scope" },
            409: { description: "Conflict — duplicate record" },
            429: { description: "Rate limit exceeded" },
        };
        return {
            openapi: "3.1.0",
            info: {
                title: "MASTERHRMS Public Developer API",
                version: "1.1.0",
                description: "Official tenant-isolated REST API for integrating with MASTERHRMS. Authenticate using `Authorization: Bearer mhr_live_...` or `X-API-Key: mhr_live_...`.",
            },
            servers: [
                {
                    url: "/api/v1/public-api",
                    description: "Tenant Public API Gateway (Canonical)",
                },
            ],
            components: {
                securitySchemes: {
                    ApiKeyAuth: {
                        type: "apiKey",
                        in: "header",
                        name: "X-API-Key",
                    },
                    BearerAuth: {
                        type: "http",
                        scheme: "bearer",
                        bearerFormat: "mhr_live_<token>",
                    },
                },
                schemas: {
                    CreateEmployeeRequest: {
                        type: "object",
                        required: ["firstName", "lastName", "email"],
                        properties: {
                            firstName: { type: "string", minLength: 1, maxLength: 100 },
                            lastName: { type: "string", minLength: 1, maxLength: 100 },
                            email: { type: "string", format: "email", maxLength: 255 },
                            employeeCode: { type: "string", maxLength: 50 },
                            phone: { type: "string", maxLength: 50 },
                            position: { type: "string", maxLength: 150 },
                            employmentType: {
                                type: "string",
                                enum: ["full_time", "part_time", "contract", "intern", "fixed_term"],
                            },
                            joinedAt: { type: "string", format: "date" },
                            branchId: { type: "string" },
                            departmentId: { type: "string" },
                            designationId: { type: "string" },
                        },
                    },
                    RecordAttendanceRequest: {
                        type: "object",
                        required: ["employeeId", "date"],
                        properties: {
                            employeeId: { type: "string" },
                            date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
                            checkIn: { type: "string", format: "date-time" },
                            checkOut: { type: "string", format: "date-time" },
                            status: {
                                type: "string",
                                enum: ["present", "absent", "half_day", "late", "on_leave"],
                            },
                            hours: { type: "number", minimum: 0, maximum: 24 },
                            notes: { type: "string", maxLength: 500 },
                        },
                    },
                    CreateLeaveRequest: {
                        type: "object",
                        required: ["employeeId", "startDate", "endDate"],
                        properties: {
                            employeeId: { type: "string" },
                            leaveTypeId: { type: "string" },
                            startDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
                            endDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
                            reason: { type: "string", maxLength: 1000 },
                            halfDay: { type: "boolean" },
                            halfDaySession: { type: "string", enum: ["first_half", "second_half"] },
                        },
                    },
                },
            },
            security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }],
            paths: {
                "/employees": {
                    get: {
                        summary: "List Employees",
                        description: "Retrieve a paginated list of employees for the authenticated tenant. Requires `employees:read`.",
                        responses: {
                            200: { description: "Paginated employee records" },
                            ...standardErrorResponses,
                        },
                    },
                    post: {
                        summary: "Create Employee",
                        description: "Create a tenant-scoped employee record. Requires `employees:write`. Supports `Idempotency-Key`.",
                        parameters: [idempotencyHeaderParam],
                        requestBody: {
                            required: true,
                            content: {
                                "application/json": {
                                    schema: { $ref: "#/components/schemas/CreateEmployeeRequest" },
                                },
                            },
                        },
                        responses: {
                            201: { description: "Employee created" },
                            ...standardErrorResponses,
                        },
                    },
                },
                "/attendance": {
                    get: {
                        summary: "List Attendance Logs",
                        description: "Retrieve paginated attendance logs. Requires `attendance:read`.",
                        responses: {
                            200: { description: "Paginated attendance records" },
                            ...standardErrorResponses,
                        },
                    },
                    post: {
                        summary: "Record or Upsert Attendance Log",
                        description: "Create or update a daily attendance entry for an employee in the tenant. Requires `attendance:write`. Supports `Idempotency-Key`.",
                        parameters: [idempotencyHeaderParam],
                        requestBody: {
                            required: true,
                            content: {
                                "application/json": {
                                    schema: { $ref: "#/components/schemas/RecordAttendanceRequest" },
                                },
                            },
                        },
                        responses: {
                            201: { description: "Attendance entry recorded" },
                            ...standardErrorResponses,
                        },
                    },
                },
                "/leave": {
                    get: {
                        summary: "List Leave Requests",
                        description: "Retrieve paginated leave requests. Requires `leave:read`.",
                        responses: {
                            200: { description: "Paginated leave requests" },
                            ...standardErrorResponses,
                        },
                    },
                    post: {
                        summary: "Submit Leave Request",
                        description: "Submit a tenant-scoped leave request in `pending` state. Requires `leave:write`. Supports `Idempotency-Key`.",
                        parameters: [idempotencyHeaderParam],
                        requestBody: {
                            required: true,
                            content: {
                                "application/json": {
                                    schema: { $ref: "#/components/schemas/CreateLeaveRequest" },
                                },
                            },
                        },
                        responses: {
                            201: { description: "Leave request created" },
                            ...standardErrorResponses,
                        },
                    },
                },
                "/org": {
                    get: {
                        summary: "List Organization Structure",
                        description: "Retrieve tenant branches, departments, and designations. Requires `org:read`.",
                        responses: {
                            200: { description: "Organization hierarchy" },
                            ...standardErrorResponses,
                        },
                    },
                },
                "/payroll/runs": {
                    get: {
                        summary: "List Payroll Runs",
                        description: "Retrieve recent payroll run summaries. Requires `payroll:read`.",
                        responses: {
                            200: { description: "Payroll run list" },
                            ...standardErrorResponses,
                        },
                    },
                },
                "/openapi.json": {
                    get: {
                        summary: "OpenAPI 3.1 Specification",
                        security: [],
                        responses: {
                            200: { description: "OpenAPI 3.1.0 JSON schema" },
                        },
                    },
                },
            },
        };
    }
}
exports.PublicApiService = PublicApiService;
