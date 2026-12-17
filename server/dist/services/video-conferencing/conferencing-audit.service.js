"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConferencingAuditService = void 0;
const audit_service_1 = require("../audit.service");
const REDACTED_KEYS = new Set([
    "accessToken",
    "refreshToken",
    "accessTokenEnc",
    "refreshTokenEnc",
    "clientSecret",
    "clientSecretEnc",
    "hostUrl",
    "startUrl",
    "passcode",
    "authorization",
]);
function sanitizeAuditPayload(input) {
    if (!input || typeof input !== "object")
        return input;
    if (Array.isArray(input))
        return input.map(sanitizeAuditPayload);
    const out = {};
    for (const [k, v] of Object.entries(input)) {
        if (REDACTED_KEYS.has(k) || k.toLowerCase().includes("secret") || k.toLowerCase().includes("token")) {
            out[k] = "[REDACTED]";
        }
        else if (v && typeof v === "object") {
            out[k] = sanitizeAuditPayload(v);
        }
        else {
            out[k] = v;
        }
    }
    return out;
}
class ConferencingAuditService {
    static async log(params) {
        return audit_service_1.AuditService.logMutation({
            tenantId: params.tenantId,
            actorId: params.actorId ?? null,
            actorEmail: params.actorEmail ?? null,
            action: params.action,
            entityType: params.entityType,
            entityId: params.entityId,
            oldState: sanitizeAuditPayload(params.before),
            newState: sanitizeAuditPayload(params.after),
            metadata: sanitizeAuditPayload({
                providerId: params.providerId ?? null,
                ...(params.metadata || {}),
            }),
            ipAddress: params.ipAddress ?? null,
            userAgent: params.userAgent ?? null,
        });
    }
}
exports.ConferencingAuditService = ConferencingAuditService;
