"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.containsSensitiveErrorLeak = containsSensitiveErrorLeak;
exports.sanitizeErrorMessage = sanitizeErrorMessage;
exports.sanitizeApiErrorPayload = sanitizeApiErrorPayload;
exports.apiErrorSanitizerMiddleware = apiErrorSanitizerMiddleware;
const PRISMA_ERROR_PATTERNS = [
    /Invalid\s+`?prisma\.[\w$.]+`?\s+invocation/i,
    /PrismaClient(?:KnownRequest|UnknownRequest|Validation|Initialization|RustPanic)Error/i,
    /\bprisma\.[a-zA-Z0-9_]+\.[a-zA-Z0-9_]+\s*\(/i,
    /Transaction API error:/i,
    /Transaction already closed/i,
    /Timed out fetching a new connection from the connection pool/i,
    /Can't reach database server/i,
    /Unique constraint failed on the/i,
    /Foreign key constraint failed on the/i,
    /Argument\s+`[^`]+`\s+(?:is missing|of type|for data)/i,
    /Unknown argument\s+`[^`]+`/i,
    /Unknown field\s+`[^`]+`/i,
    /ConnectorError\(/i,
    /Error occurred during query execution/i,
];
const TIMEOUT_PATTERNS = [
    /Transaction already closed/i,
    /Transaction API error.*timeout/i,
    /expired transaction/i,
    /Timed out fetching a new connection/i,
];
const VALIDATION_PRISMA_PATTERNS = [
    /Argument\s+`[^`]+`\s+(?:is missing|of type|for data)/i,
    /Unknown argument\s+`[^`]+`/i,
    /Unknown field\s+`[^`]+`/i,
    /PrismaClientValidationError/i,
];
const CONSTRAINT_PATTERNS = [
    /Unique constraint failed/i,
    /Foreign key constraint failed/i,
];
const FILESYSTEM_PATH_PATTERNS = [
    /[A-Za-z]:\\[^\s"'`<>|)\]]+/g,
    /file:\/\/\/[^\s"'`<>|)\]]+/gi,
    /\/(?:Users|home|var|tmp|opt|srv|app|workspace|root|etc|usr)\/[^\s"'`<>|)\]]+/g,
];
const STACK_FRAME_PATTERN = /^\s*at\s+.*(?:\([^)]*:\d+:\d+\)|:\d+:\d+)\s*$/gm;
const INLINE_SOURCE_LOC_PATTERN = /\b[\w.-]+\.(?:ts|tsx|js|jsx|mjs|cjs):\d+:\d+\b/g;
function containsSensitiveErrorLeak(message) {
    if (!message)
        return false;
    if (PRISMA_ERROR_PATTERNS.some((re) => re.test(message)))
        return true;
    if (FILESYSTEM_PATH_PATTERNS.some((re) => { re.lastIndex = 0; return re.test(message); }))
        return true;
    STACK_FRAME_PATTERN.lastIndex = 0;
    if (STACK_FRAME_PATTERN.test(message))
        return true;
    INLINE_SOURCE_LOC_PATTERN.lastIndex = 0;
    if (INLINE_SOURCE_LOC_PATTERN.test(message))
        return true;
    if (/\b(?:SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b/i.test(message) && /\bFROM\b|\bWHERE\b|\bVALUES\b/i.test(message)) {
        return true;
    }
    return false;
}
/**
 * Sanitizes an error or error message string so raw Prisma invocation frames,
 * SQL snippets, stack traces, and local filesystem paths (e.g. C:\..., /Users/...)
 * never leak to HTTP 400/500 API JSON responses or browser toasts.
 */
function sanitizeErrorMessage(errOrMsg, statusCode = 500, fallback) {
    const defaultFallback = fallback ||
        (statusCode >= 500
            ? "An unexpected server error occurred. Please try again."
            : "Invalid request data. Please check required fields and try again.");
    const raw = typeof errOrMsg === "string"
        ? errOrMsg
        : errOrMsg && typeof errOrMsg === "object" && "message" in errOrMsg
            ? String(errOrMsg.message || "")
            : "";
    const trimmed = raw.trim();
    if (!trimmed)
        return defaultFallback;
    if (TIMEOUT_PATTERNS.some((re) => re.test(trimmed))) {
        return "The request took too long to complete. Please try again.";
    }
    if (CONSTRAINT_PATTERNS.some((re) => re.test(trimmed))) {
        return /Unique constraint/i.test(trimmed)
            ? "A conflicting record with the same unique value already exists."
            : "This operation references a missing or linked record.";
    }
    if (VALIDATION_PRISMA_PATTERNS.some((re) => re.test(trimmed))) {
        return "Invalid request data. Please check required fields and try again.";
    }
    if (PRISMA_ERROR_PATTERNS.some((re) => re.test(trimmed))) {
        return statusCode >= 500
            ? "An unexpected database error occurred. Please try again."
            : "Unable to process request data. Please verify your input and try again.";
    }
    if (/\b(?:SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b/i.test(trimmed) &&
        /\b(?:FROM|WHERE|VALUES)\b/i.test(trimmed)) {
        return defaultFallback;
    }
    // Strip stack traces and filesystem paths while preserving clean business messages
    let cleaned = trimmed.replace(STACK_FRAME_PATTERN, "");
    for (const pathRe of FILESYSTEM_PATH_PATTERNS) {
        pathRe.lastIndex = 0;
        cleaned = cleaned.replace(pathRe, "[redacted]");
    }
    cleaned = cleaned.replace(INLINE_SOURCE_LOC_PATTERN, "[redacted]");
    cleaned = cleaned
        .replace(/\s*\(\[redacted\]\)/g, "")
        .replace(/\s*\[redacted\]/g, "")
        .replace(/\r?\n+/g, " ")
        .replace(/\s{2,}/g, " ")
        .trim();
    // If the entire message was internal runtime/path noise, fall back cleanly
    if (!cleaned || cleaned === ":" || cleaned.length < 3 || /^in\s+$/i.test(cleaned)) {
        return defaultFallback;
    }
    // Also avoid leaking raw TypeError property dereference internals on 500s
    if (statusCode >= 500 &&
        /Cannot read properties of (?:undefined|null)|is not a function|ENOENT|ECONNREFUSED|ECONNRESET|ETIMEDOUT/i.test(cleaned)) {
        return defaultFallback;
    }
    return cleaned;
}
/**
 * Recursively sanitizes error payload fields for HTTP 4xx/5xx JSON responses.
 */
function sanitizeApiErrorPayload(payload, statusCode, depth = 0) {
    if (statusCode < 400 || payload === null || payload === undefined || depth > 5) {
        return payload;
    }
    if (typeof payload === "string") {
        return containsSensitiveErrorLeak(payload) ||
            (statusCode >= 500 && /Cannot read properties of (?:undefined|null)|is not a function/i.test(payload))
            ? sanitizeErrorMessage(payload, statusCode)
            : payload;
    }
    if (Array.isArray(payload)) {
        return payload.map((item) => sanitizeApiErrorPayload(item, statusCode, depth + 1));
    }
    if (typeof payload !== "object") {
        return payload;
    }
    const obj = payload;
    let mutated = false;
    const clone = { ...obj };
    for (const key of ["error", "message", "detail", "details"]) {
        const val = clone[key];
        if (typeof val === "string") {
            if (containsSensitiveErrorLeak(val) || (statusCode >= 500 && /Cannot read properties of (?:undefined|null)|is not a function/i.test(val))) {
                clone[key] = sanitizeErrorMessage(val, statusCode);
                mutated = true;
            }
        }
        else if (val && typeof val === "object") {
            clone[key] = sanitizeApiErrorPayload(val, statusCode, depth + 1);
            mutated = true;
        }
    }
    // Never leak raw stack traces in API error bodies
    if ("stack" in clone) {
        delete clone.stack;
        mutated = true;
    }
    return mutated ? clone : payload;
}
/**
 * Express middleware that sanitizes HTTP 400/500 JSON error responses globally so
 * even route-level try/catch blocks returning `res.status(400|500).json({ error: err.message })`
 * never leak Prisma frames or local filesystem paths to client toasts, and always injects requestId.
 */
function apiErrorSanitizerMiddleware(req, res, next) {
    const originalJson = res.json.bind(res);
    res.json = function sanitizedJson(body) {
        const status = res.statusCode || 200;
        if (status >= 400) {
            let sanitized = sanitizeApiErrorPayload(body, status);
            const reqId = req.requestId || res.getHeader("X-Request-Id");
            if (sanitized && typeof sanitized === "object" && !Array.isArray(sanitized) && reqId && !sanitized.requestId) {
                sanitized = { ...sanitized, requestId: String(reqId) };
            }
            return originalJson(sanitized);
        }
        return originalJson(body);
    };
    next();
}
