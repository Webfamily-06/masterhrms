import { Request, Response, NextFunction } from "express";
import { getJwtExpiresInMs } from "./jwt";
import { isOriginAllowed } from "./cors-origin";

export const AUTH_ACCESS_COOKIE = "hrms_auth_token";
export const AUTH_REFRESH_COOKIE = "hrms_refresh_token";
export const IMPERSONATION_BACKUP_COOKIE = "hrms_impersonation_backup";

const REFRESH_COOKIE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function shouldUseSecureCookie(req?: Request): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  if (process.env.NODE_ENV === "production") return true;
  if (req && (req.secure || req.headers["x-forwarded-proto"] === "https")) return true;
  return false;
}

function resolveSameSite(): "lax" | "strict" | "none" {
  const configured = String(process.env.COOKIE_SAMESITE || "lax").toLowerCase();
  if (configured === "strict" || configured === "none" || configured === "lax") {
    return configured;
  }
  return "lax";
}

/**
 * Sets server-issued HttpOnly access & refresh cookies (CHK-04.01 / CHK-04.02).
 * Access cookie uses path="/" so Next.js SSR & API rewrites receive it;
 * refresh cookie uses path="/api" so both /api/auth/refresh and /api/v1/auth/refresh receive it.
 */
export function setAuthCookies(
  res: Response,
  accessToken?: string | null,
  refreshToken?: string | null,
  req?: Request
): void {
  const secure = shouldUseSecureCookie(req);
  const sameSite = resolveSameSite();

  if (accessToken) {
    res.cookie(AUTH_ACCESS_COOKIE, accessToken, {
      httpOnly: true,
      secure,
      sameSite,
      path: "/",
      maxAge: Math.max(60_000, getJwtExpiresInMs()),
    });
  }

  if (refreshToken) {
    res.cookie(AUTH_REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      secure,
      sameSite,
      path: "/api",
      maxAge: REFRESH_COOKIE_MAX_AGE_MS,
    });
  }
}

export function clearAuthCookies(res: Response, req?: Request): void {
  const secure = shouldUseSecureCookie(req);
  const sameSite = resolveSameSite();
  res.clearCookie(AUTH_ACCESS_COOKIE, { path: "/", httpOnly: true, secure, sameSite });
  res.clearCookie(AUTH_REFRESH_COOKIE, { path: "/api", httpOnly: true, secure, sameSite });
  // Also clear legacy path="/api/auth" cookie for existing browsers
  res.clearCookie(AUTH_REFRESH_COOKIE, { path: "/api/auth", httpOnly: true, secure, sameSite });
  res.clearCookie(IMPERSONATION_BACKUP_COOKIE, { path: "/", httpOnly: true, secure, sameSite });
}

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function extractOriginFromReferer(referer?: string): string | null {
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

/**
 * CSRF protection middleware for cookie-authenticated state-changing requests (CHK-04.07).
 * - Requests authenticated purely via Authorization: Bearer (mobile/API/SCIM) are immune to CSRF.
 * - Cookie-authenticated mutations MUST supply a valid same-origin/allowlisted Origin or Referer
 *   (or non-cross-site Sec-Fetch-Site header), blocking cross-site CSRF submissions with 403.
 */
export function csrfCookieProtectionMiddleware(req: Request, res: Response, next: NextFunction) {
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
    return next();
  }

  // Webhook/public callback endpoints signed by HMAC/provider signatures are exempt
  const path = req.path || "";
  if (
    path.includes("/webhook") ||
    path.includes("/iclock/") ||
    path.includes("/oauth/callback")
  ) {
    return next();
  }

  const hasBearer = Boolean(req.headers.authorization?.startsWith("Bearer "));
  const cookies = (req as any).cookies as Record<string, string> | undefined;
  const hasAuthCookie = Boolean(cookies?.[AUTH_ACCESS_COOKIE] || cookies?.[AUTH_REFRESH_COOKIE]);

  // Only enforce CSRF when request relies on cookies (not Bearer-only mobile/CLI API calls)
  if (!hasAuthCookie || hasBearer) {
    return next();
  }

  const secFetchSite = String(req.headers["sec-fetch-site"] || "").toLowerCase();
  if (secFetchSite === "cross-site") {
    return res.status(403).json({
      error: "Cross-site cookie mutation blocked by CSRF policy.",
      code: "CSRF_CROSS_SITE_BLOCKED",
    });
  }

  const originHeader = typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";
  const refererOrigin = extractOriginFromReferer(
    typeof req.headers.referer === "string" ? req.headers.referer : undefined
  );
  const candidateOrigin = originHeader || refererOrigin;

  if (!candidateOrigin) {
    // Allow explicit same-origin Fetch/XHR from same-host browser apps when sec-fetch-site is same-origin
    if (secFetchSite === "same-origin" || secFetchSite === "same-site") {
      return next();
    }
    return res.status(403).json({
      error: "Missing Origin or Referer header on cookie-authenticated mutation.",
      code: "CSRF_ORIGIN_REQUIRED",
    });
  }

  // Allow exact same-host origin (e.g. localhost/custom tenant domain) or allowlisted CORS origin
  const reqHost = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim().toLowerCase();
  let candidateHost = "";
  try {
    candidateHost = new URL(candidateOrigin).host.toLowerCase();
  } catch {}

  if ((reqHost && candidateHost === reqHost) || isOriginAllowed(candidateOrigin)) {
    return next();
  }

  return res.status(403).json({
    error: "Untrusted Origin/Referer on cookie-authenticated mutation.",
    code: "CSRF_ORIGIN_FORBIDDEN",
  });
}
