/**
 * MasterHRMS — Write-Time & Read-Time Audit Payload Sensitive-Data Scrubber (P1-AUDIT-002)
 *
 * Pure, dependency-free recursive redactor used by AuditService (write-time),
 * /api/workspace/audit-logs, /api/super/audit-logs, /api/activity-logs, and
 * /api/auth/security-activity (defense-in-depth read-time).
 */

const MAX_REDACTION_DEPTH = 8;
const MAX_ARRAY_ITEMS = 100;
const MAX_STRING_LENGTH = 4000;

/**
 * Case-insensitive substring patterns matching sensitive field names.
 * Short acronyms (pan, ssn, cvv, ifsc, otp) are matched via token boundaries
 * below so legitimate keys like `companyName`, `spanId`, or `panel` are preserved.
 */
const SENSITIVE_KEY_SUBSTRING_REGEX =
  /pass(?:word|code)|secret|token|authorization|cookie|private[_-]?key|api[_-]?key|aadhaar|aadhar|backup[_-]?code|bank[_-]?account|account[_-]?num(?:ber)?|card[_-]?num(?:ber)?|two[_-]?factor[_-]?secret|otp[_-]?code|ifsc[_-]?code|reset[_-]?code|mfa[_-]?code|client[_-]?secret/i;

const SENSITIVE_KEY_TOKEN_REGEX =
  /^(?:pan|pancard|panno|pannumber|ssn|cvv|cvc|ifsc|ifsccode|otp|otpcode|passcode|password|secret|token|aadhaar|aadhar|apikey|privatekey)$/i;

// Inline JWT (classical HS256/RS256 or hybrid PQC `header.payload.sig~pqcsig`)
const BEARER_JWT_REGEX =
  /\bBearer\s+eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?:~[A-Za-z0-9_-]+)?/gi;
const STANDALONE_JWT_REGEX =
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?:~[A-Za-z0-9_-]+)?\b/g;

// Raw 12-digit Aadhaar strings (plain `123456789012` or spaced/dashed `1234 5678 9012`)
const SPACED_AADHAAR_REGEX = /(?<![0-9a-zA-Z-])\d{4}[\s-]\d{4}[\s-]\d{4}(?![0-9a-zA-Z-])/g;
const PLAIN_AADHAAR_REGEX = /(?<![0-9a-zA-Z-])\d{12}(?![0-9a-zA-Z-])/g;

function tokenizeKey(key: string): string[] {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

export function isSensitiveAuditKey(key: string): boolean {
  if (!key) return false;
  if (SENSITIVE_KEY_SUBSTRING_REGEX.test(key)) return true;
  const tokens = tokenizeKey(key);
  return tokens.some((tok) => SENSITIVE_KEY_TOKEN_REGEX.test(tok));
}

export function scrubSensitiveAuditString(input: string): string {
  let out = input
    .replace(BEARER_JWT_REGEX, "Bearer [REDACTED_JWT]")
    .replace(STANDALONE_JWT_REGEX, "[REDACTED_JWT]")
    .replace(SPACED_AADHAAR_REGEX, "[REDACTED_AADHAAR]")
    .replace(PLAIN_AADHAAR_REGEX, "[REDACTED_AADHAAR]");
  if (out.length > MAX_STRING_LENGTH) {
    out = `${out.slice(0, MAX_STRING_LENGTH)}…[TRUNCATED]`;
  }
  return out;
}

/**
 * Recursively deep-scrubs sensitive secrets, credentials, OTPs, tokens,
 * and regulated PII from audit payloads before persistence or API output.
 * Handles circular references, Date/BigInt/Buffer/Error values, and max depth safely.
 */
export function redactAuditPayload(
  value: unknown,
  depth = 0,
  seen: WeakSet<object> = new WeakSet()
): any {
  if (value === null || value === undefined) return value;
  if (depth > MAX_REDACTION_DEPTH) return "[TRUNCATED]";

  const valueType = typeof value;
  if (valueType === "string") {
    return scrubSensitiveAuditString(value as string);
  }
  if (valueType === "number" || valueType === "boolean") {
    return value;
  }
  if (valueType === "bigint") {
    return (value as bigint).toString();
  }
  if (valueType === "function" || valueType === "symbol") {
    return undefined;
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  if (Buffer.isBuffer(value)) {
    return `[BUFFER:${value.length}B]`;
  }
  if (value instanceof RegExp) {
    return value.toString();
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: scrubSensitiveAuditString(value.message || ""),
    };
  }

  const obj = value as object;
  if (seen.has(obj)) {
    return "[CIRCULAR]";
  }
  seen.add(obj);

  try {
    if (Array.isArray(value)) {
      const sliced = value.slice(0, MAX_ARRAY_ITEMS);
      const out = sliced.map((item) => redactAuditPayload(item, depth + 1, seen));
      if (value.length > MAX_ARRAY_ITEMS) {
        out.push(`[+${value.length - MAX_ARRAY_ITEMS} more items]`);
      }
      return out;
    }

    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (isSensitiveAuditKey(k)) {
        out[k] = "[REDACTED]";
      } else {
        const cleaned = redactAuditPayload(v, depth + 1, seen);
        if (cleaned !== undefined) {
          out[k] = cleaned;
        }
      }
    }
    return out;
  } finally {
    seen.delete(obj);
  }
}
