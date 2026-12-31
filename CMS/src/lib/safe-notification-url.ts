/**
 * MasterHRMS — Safe Notification URL Validator & Role-Aware Deep-Link Sanitizer
 * ============================================================================
 * Prevents open redirects, javascript:/data: XSS schemes, protocol-relative // bypasses,
 * and cross-portal (/hr/* or /super/*) privilege escalation for /me/* employee-only users.
 */

export interface SafeNotificationUrlOptions {
  isEmployeeOnly?: boolean;
  isSuperAdmin?: boolean;
  allowedOrigins?: string[];
  fallbackUrl?: string;
}

export interface SafeNotificationUrlResult {
  safeUrl: string | null;
  isExternal: boolean;
  blocked: boolean;
  reason?: string;
}

const DANGEROUS_SCHEME_RE = /^\s*(javascript|vbscript|data|blob|file|about):/i;
const TRUSTED_HOSTNAME_SUFFIXES = ["masterhrms.com", "masterhrms.in"];

function isTrustedOrigin(urlObj: URL, extraAllowedOrigins: string[] = []): boolean {
  if (urlObj.protocol !== "https:" && urlObj.protocol !== "http:") {
    return false;
  }

  if (typeof window !== "undefined" && window.location?.origin) {
    if (urlObj.origin === window.location.origin) {
      return true;
    }
  }

  for (const allowed of extraAllowedOrigins) {
    try {
      const parsed = new URL(allowed);
      if (parsed.origin === urlObj.origin) return true;
    } catch {
      // ignore malformed allowlist entry
    }
  }

  const host = urlObj.hostname.toLowerCase();
  if (host === "localhost" || host === "127.0.0.1") {
    return true;
  }

  return TRUSTED_HOSTNAME_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`)
  );
}

/**
 * Rewrites HR / Super Admin portal links into safe Employee Self-Service (/me/*) equivalents
 * so employee-only recipients never land on unauthorized admin views.
 */
export function mapUrlForEmployeePortal(rawPath: string): string {
  const clean = String(rawPath || "").trim();
  if (!clean.startsWith("/") || clean.startsWith("//")) {
    return "/me/notifications";
  }

  const [pathname, query = ""] = clean.split("?");
  const lower = pathname.toLowerCase();
  const suffix = query ? `?${query}` : "";

  if (lower.startsWith("/super")) {
    return "/me/notifications";
  }

  if (lower.startsWith("/tenant")) {
    return "/me/notifications";
  }

  if (lower.startsWith("/hr")) {
    if (lower === "/hr/notifications" || lower.startsWith("/hr/notifications/")) {
      return `/me/notifications${suffix}`;
    }
    if (lower.startsWith("/hr/payroll") || lower.includes("payslip")) {
      return `/me/payroll/payslips${suffix}`;
    }
    if (lower.startsWith("/hr/leave")) {
      return `/me/leave/applications${suffix}`;
    }
    if (lower.startsWith("/hr/attendance") || lower.startsWith("/hr/timesheets")) {
      return `/me/attendance${suffix}`;
    }
    if (lower.startsWith("/hr/documents")) {
      return `/me/documents${suffix}`;
    }
    if (lower.startsWith("/hr/expenses")) {
      return `/me/expenses${suffix}`;
    }
    if (lower.startsWith("/hr/calendar") || lower.startsWith("/hr/meetings")) {
      return `/calendar${suffix}`;
    }
    return "/me/notifications";
  }

  return clean;
}

/**
 * Validates and sanitizes notification action / CTA URLs.
 * - Rejects javascript:, data:, vbscript:, file:, blob:, control chars, and protocol-relative // URLs.
 * - Rejects untrusted external origins to block open-redirect phishing.
 * - Enforces portal boundaries for employee-only users via `mapUrlForEmployeePortal`.
 */
export function sanitizeNotificationUrl(
  rawUrl: string | null | undefined,
  options: SafeNotificationUrlOptions = {}
): SafeNotificationUrlResult {
  const {
    isEmployeeOnly = false,
    isSuperAdmin = false,
    allowedOrigins = [],
    fallbackUrl,
  } = options;

  if (typeof rawUrl !== "string") {
    return { safeUrl: fallbackUrl ?? null, isExternal: false, blocked: false };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { safeUrl: fallbackUrl ?? null, isExternal: false, blocked: false };
  }

  // Block control chars, CR/LF header injection, null bytes, and backslash-prefixed protocol tricks
  if (/[\r\n\0]/.test(trimmed) || /^\/\\/.test(trimmed) || trimmed.startsWith("\\")) {
    return {
      safeUrl: fallbackUrl ?? null,
      isExternal: false,
      blocked: true,
      reason: "invalid_characters",
    };
  }

  // Block executable / dangerous URI schemes
  if (DANGEROUS_SCHEME_RE.test(trimmed)) {
    return {
      safeUrl: fallbackUrl ?? null,
      isExternal: false,
      blocked: true,
      reason: "dangerous_scheme",
    };
  }

  // Block protocol-relative URLs (//evil.com)
  if (trimmed.startsWith("//")) {
    return {
      safeUrl: fallbackUrl ?? null,
      isExternal: false,
      blocked: true,
      reason: "protocol_relative_blocked",
    };
  }

  // Safe relative application path
  if (trimmed.startsWith("/")) {
    const lower = trimmed.toLowerCase();
    if (lower.startsWith("/super") && !isSuperAdmin) {
      const mapped = isEmployeeOnly ? "/me/notifications" : "/hr/notifications";
      return {
        safeUrl: mapped,
        isExternal: false,
        blocked: true,
        reason: "super_route_restricted",
      };
    }

    if (isEmployeeOnly) {
      const mapped = mapUrlForEmployeePortal(trimmed);
      return {
        safeUrl: mapped,
        isExternal: false,
        blocked: mapped !== trimmed,
        ...(mapped !== trimmed ? { reason: "mapped_for_employee_portal" } : {}),
      };
    }

    return { safeUrl: trimmed, isExternal: false, blocked: false };
  }

  // External HTTP(S) URLs must match a trusted origin
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (!isTrustedOrigin(parsed, allowedOrigins)) {
        return {
          safeUrl: fallbackUrl ?? null,
          isExternal: false,
          blocked: true,
          reason: "untrusted_external_origin",
        };
      }
      // If same-origin path points to restricted portal for employee, enforce relative portal mapping
      if (
        typeof window !== "undefined" &&
        window.location?.origin &&
        parsed.origin === window.location.origin
      ) {
        const rel = `${parsed.pathname}${parsed.search}${parsed.hash}`;
        return sanitizeNotificationUrl(rel, options);
      }
      return { safeUrl: parsed.toString(), isExternal: true, blocked: false };
    } catch {
      return {
        safeUrl: fallbackUrl ?? null,
        isExternal: false,
        blocked: true,
        reason: "malformed_url",
      };
    }
  }

  return {
    safeUrl: fallbackUrl ?? null,
    isExternal: false,
    blocked: true,
    reason: "unsupported_scheme",
  };
}

export function resolveSafeNotificationHref(
  rawUrl: string | null | undefined,
  options: SafeNotificationUrlOptions = {}
): string | null {
  return sanitizeNotificationUrl(rawUrl, options).safeUrl;
}
