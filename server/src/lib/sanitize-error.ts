import type { Request, Response, NextFunction } from "express";

const PRISMA_ERROR_PATTERNS: RegExp[] = [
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

const TIMEOUT_PATTERNS: RegExp[] = [
  /Transaction already closed/i,
  /Transaction API error.*timeout/i,
  /expired transaction/i,
  /Timed out fetching a new connection/i,
];

const VALIDATION_PRISMA_PATTERNS: RegExp[] = [
  /Argument\s+`[^`]+`\s+(?:is missing|of type|for data)/i,
  /Unknown argument\s+`[^`]+`/i,
  /Unknown field\s+`[^`]+`/i,
  /PrismaClientValidationError/i,
];

const CONSTRAINT_PATTERNS: RegExp[] = [
  /Unique constraint failed/i,
  /Foreign key constraint failed/i,
];

const FILESYSTEM_PATH_PATTERNS: RegExp[] = [
  /[A-Za-z]:\\[^\s"'`<>|)\]]+/g,
  /file:\/\/\/[^\s"'`<>|)\]]+/gi,
  /\/(?:Users|home|var|tmp|opt|srv|app|workspace|root|etc|usr)\/[^\s"'`<>|)\]]+/g,
];

const STACK_FRAME_PATTERN = /^\s*at\s+.*(?:\([^)]*:\d+:\d+\)|:\d+:\d+)\s*$/gm;
const INLINE_SOURCE_LOC_PATTERN = /\b[\w.-]+\.(?:ts|tsx|js|jsx|mjs|cjs):\d+:\d+\b/g;

export function containsSensitiveErrorLeak(message: string): boolean {
  if (!message) return false;
  if (PRISMA_ERROR_PATTERNS.some((re) => re.test(message))) return true;
  if (FILESYSTEM_PATH_PATTERNS.some((re) => { re.lastIndex = 0; return re.test(message); })) return true;
  STACK_FRAME_PATTERN.lastIndex = 0;
  if (STACK_FRAME_PATTERN.test(message)) return true;
  INLINE_SOURCE_LOC_PATTERN.lastIndex = 0;
  if (INLINE_SOURCE_LOC_PATTERN.test(message)) return true;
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
export function sanitizeErrorMessage(
  errOrMsg: unknown,
  statusCode = 500,
  fallback?: string
): string {
  const defaultFallback =
    fallback ||
    (statusCode >= 500
      ? "An unexpected server error occurred. Please try again."
      : "Invalid request data. Please check required fields and try again.");

  const raw =
    typeof errOrMsg === "string"
      ? errOrMsg
      : errOrMsg && typeof errOrMsg === "object" && "message" in errOrMsg
        ? String((errOrMsg as { message?: unknown }).message || "")
        : "";

  const trimmed = raw.trim();
  if (!trimmed) return defaultFallback;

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

  if (
    /\b(?:SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b/i.test(trimmed) &&
    /\b(?:FROM|WHERE|VALUES)\b/i.test(trimmed)
  ) {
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
  if (
    statusCode >= 500 &&
    /Cannot read properties of (?:undefined|null)|is not a function|ENOENT|ECONNREFUSED|ECONNRESET|ETIMEDOUT/i.test(
      cleaned
    )
  ) {
    return defaultFallback;
  }

  return cleaned;
}

const ALWAYS_SCRUBBED_ERROR_KEYS = new Set([
  "error",
  "message",
  "detail",
  "details",
  "reason",
  "cause",
  "debug",
  "prismaError",
]);

const RUNTIME_5XX_LEAK_RE =
  /Cannot read properties of (?:undefined|null)|is not a function|ENOENT|ECONNREFUSED|ECONNRESET|ETIMEDOUT/i;

/**
 * Recursively sanitizes error payload fields for HTTP 4xx/5xx JSON responses.
 */
export function sanitizeApiErrorPayload(payload: unknown, statusCode: number, depth = 0): unknown {
  if (statusCode < 400 || payload === null || payload === undefined || depth > 8) {
    return payload;
  }

  if (typeof payload === "string") {
    return containsSensitiveErrorLeak(payload) ||
      (statusCode >= 500 && RUNTIME_5XX_LEAK_RE.test(payload))
      ? sanitizeErrorMessage(payload, statusCode)
      : payload;
  }

  if (Array.isArray(payload)) {
    let arrayMutated = false;
    const mapped = payload.map((item) => {
      const next = sanitizeApiErrorPayload(item, statusCode, depth + 1);
      if (next !== item) arrayMutated = true;
      return next;
    });
    return arrayMutated ? mapped : payload;
  }

  if (typeof payload !== "object") {
    return payload;
  }

  const obj = payload as Record<string, unknown>;
  let mutated = false;
  const clone: Record<string, unknown> = { ...obj };

  // Never leak raw stack traces in API error bodies
  if ("stack" in clone) {
    delete clone.stack;
    mutated = true;
  }

  const keysToInspect =
    statusCode >= 500
      ? Object.keys(clone)
      : Object.keys(clone).filter((k) => ALWAYS_SCRUBBED_ERROR_KEYS.has(k));

  for (const key of keysToInspect) {
    const val = clone[key];
    if (typeof val === "string") {
      if (
        containsSensitiveErrorLeak(val) ||
        (statusCode >= 500 &&
          (RUNTIME_5XX_LEAK_RE.test(val) || key === "debug" || key === "prismaError"))
      ) {
        clone[key] = sanitizeErrorMessage(val, statusCode);
        mutated = true;
      }
    } else if (val && typeof val === "object") {
      const nextVal = sanitizeApiErrorPayload(val, statusCode, depth + 1);
      if (nextVal !== val) {
        clone[key] = nextVal;
        mutated = true;
      }
    }
  }

  return mutated ? clone : payload;
}

/**
 * Express middleware that sanitizes HTTP 400/500 JSON error responses globally so
 * even route-level try/catch blocks returning `res.status(400|500).json({ error: err.message })`
 * never leak Prisma frames or local filesystem paths to client toasts, and always injects requestId.
 */
export function apiErrorSanitizerMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const originalJson = res.json.bind(res);
  res.json = function sanitizedJson(body: any) {
    const status = res.statusCode || 200;
    if (status >= 400) {
      let sanitized = sanitizeApiErrorPayload(body, status);
      const reqId = (req as any).requestId || res.getHeader("X-Request-Id");
      if (sanitized && typeof sanitized === "object" && !Array.isArray(sanitized) && reqId && !(sanitized as any).requestId) {
        sanitized = { ...(sanitized as Record<string, unknown>), requestId: String(reqId) };
      }
      return originalJson(sanitized);
    }
    return originalJson(body);
  } as Response["json"];
  next();
}
