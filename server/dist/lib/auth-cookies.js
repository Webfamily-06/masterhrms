"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EPHEMERAL_SESSION_TTL_MS = exports.REFRESH_COOKIE_MAX_AGE_MS = exports.IMPERSONATION_BACKUP_COOKIE = exports.AUTH_SESSION_HINT_COOKIE = exports.AUTH_REFRESH_COOKIE = exports.AUTH_ACCESS_COOKIE = void 0;
exports.buildAuthCookieOptions = buildAuthCookieOptions;
exports.resolveCookieDomain = resolveCookieDomain;
exports.setAuthCookies = setAuthCookies;
exports.clearAuthCookies = clearAuthCookies;
exports.csrfCookieProtectionMiddleware = csrfCookieProtectionMiddleware;
const jwt_1 = require("./jwt");
const cors_origin_1 = require("./cors-origin");
const workspace_host_1 = require("./workspace-host");
exports.AUTH_ACCESS_COOKIE = "hrms_auth_token";
exports.AUTH_REFRESH_COOKIE = "hrms_refresh_token";
exports.AUTH_SESSION_HINT_COOKIE = "hrms_session_present";
exports.IMPERSONATION_BACKUP_COOKIE = "hrms_impersonation_backup";
exports.REFRESH_COOKIE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
exports.EPHEMERAL_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
/**
 * FIX-082: Pure builder for auth cookie attributes.
 * - Preserves HttpOnly (access & refresh), Secure, SameSite, Path, and Domain.
 * - When `rememberMe === false`, omits `maxAge` so browsers create a session-scoped cookie
 *   that expires on browser close (while JWT `exp` & 24h DB DeviceSession bound server lifetime).
 * - When `rememberMe !== false` (default true), sets persistent `maxAge` (access JWT TTL / 30d refresh).
 */
function buildAuthCookieOptions(input) {
    const isPersistent = input.rememberMe !== false;
    const base = {
        httpOnly: input.kind !== "session_hint",
        secure: input.secure,
        sameSite: input.sameSite,
        path: input.kind === "refresh" ? "/api" : "/",
    };
    if (isPersistent) {
        base.maxAge =
            input.kind === "access"
                ? Math.max(60_000, input.accessMaxAgeMs ?? (0, jwt_1.getJwtExpiresInMs)())
                : exports.REFRESH_COOKIE_MAX_AGE_MS;
    }
    if (input.domain) {
        base.domain = input.domain;
    }
    return base;
}
function shouldUseSecureCookie(req) {
    if (process.env.COOKIE_SECURE === "true")
        return true;
    if (process.env.COOKIE_SECURE === "false")
        return false;
    if (process.env.NODE_ENV === "production")
        return true;
    if (req && (req.secure || req.headers["x-forwarded-proto"] === "https"))
        return true;
    return false;
}
function resolveSameSite() {
    const configured = String(process.env.COOKIE_SAMESITE || "lax").toLowerCase();
    if (configured === "strict" || configured === "none" || configured === "lax") {
        return configured;
    }
    return "lax";
}
function isIpOrLocalHost(hostname) {
    if (!hostname)
        return true;
    if (hostname === "localhost" ||
        hostname.endsWith(".localhost") ||
        hostname === "127.0.0.1" ||
        hostname === "0.0.0.0" ||
        hostname === "::1" ||
        hostname.startsWith("[") ||
        /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) ||
        hostname.endsWith(".vercel.app")) {
        return true;
    }
    return false;
}
/**
 * Resolves the cookie Domain attribute so root-domain & tenant-subdomain sessions
 * share HttpOnly auth cookies across `www.{BASE_DOMAIN}` and `{slug}.{BASE_DOMAIN}`
 * while keeping localhost, preview `*.vercel.app`, and third-party custom domains
 * strictly host-only.
 */
function resolveCookieDomain(req) {
    const explicit = String(process.env.COOKIE_DOMAIN || "").trim().toLowerCase();
    if (explicit) {
        return explicit.startsWith(".") ? explicit : `.${explicit}`;
    }
    if (!req)
        return undefined;
    const rawHost = String(req.headers["x-forwarded-host"] || req.headers["x-app-host"] || req.headers.host || "")
        .split(",")[0]
        .trim()
        .toLowerCase();
    const hostname = rawHost.split(":")[0].trim();
    if (!hostname || isIpOrLocalHost(hostname)) {
        return undefined;
    }
    const baseDomain = (0, workspace_host_1.getBaseDomain)().toLowerCase();
    if (baseDomain &&
        baseDomain.includes(".") &&
        !isIpOrLocalHost(baseDomain) &&
        (hostname === baseDomain || hostname.endsWith(`.${baseDomain}`))) {
        return `.${baseDomain}`;
    }
    if (hostname === "masterhrms.com" || hostname.endsWith(".masterhrms.com")) {
        return ".masterhrms.com";
    }
    return undefined;
}
/**
 * Sets server-issued HttpOnly access & refresh cookies (CHK-04.01 / CHK-04.02),
 * plus a non-secret `hrms_session_present=1` indicator cookie (no JWT, no PII)
 * so client shells know an active HttpOnly session exists after full-page reloads
 * and across tenant subdomains.
 */
function setAuthCookies(res, accessToken, refreshToken, req, options) {
    const secure = shouldUseSecureCookie(req);
    const sameSite = resolveSameSite();
    const domain = resolveCookieDomain(req);
    const rememberMe = options?.rememberMe !== false;
    if (accessToken) {
        // When issuing a domain-scoped cookie (e.g. .masterhrms.com), expire any legacy
        // host-only cookie on www.masterhrms.com so browsers never send conflicting duplicates.
        if (domain) {
            res.clearCookie(exports.AUTH_ACCESS_COOKIE, { path: "/", httpOnly: true, secure, sameSite });
        }
        res.cookie(exports.AUTH_ACCESS_COOKIE, accessToken, buildAuthCookieOptions({ kind: "access", rememberMe, secure, sameSite, domain }));
    }
    if (refreshToken) {
        if (domain) {
            res.clearCookie(exports.AUTH_REFRESH_COOKIE, { path: "/api", httpOnly: true, secure, sameSite });
        }
        res.cookie(exports.AUTH_REFRESH_COOKIE, refreshToken, buildAuthCookieOptions({ kind: "refresh", rememberMe, secure, sameSite, domain }));
    }
    if (accessToken || refreshToken) {
        if (domain) {
            res.clearCookie(exports.AUTH_SESSION_HINT_COOKIE, { path: "/", httpOnly: false, secure, sameSite });
        }
        res.cookie(exports.AUTH_SESSION_HINT_COOKIE, "1", buildAuthCookieOptions({ kind: "session_hint", rememberMe, secure, sameSite, domain }));
    }
}
function clearAuthCookies(res, req) {
    const secure = shouldUseSecureCookie(req);
    const sameSite = resolveSameSite();
    const domain = resolveCookieDomain(req);
    const clearVariant = (opts) => {
        res.clearCookie(exports.AUTH_ACCESS_COOKIE, { path: "/", httpOnly: true, secure, sameSite, ...opts });
        res.clearCookie(exports.AUTH_REFRESH_COOKIE, { path: "/api", httpOnly: true, secure, sameSite, ...opts });
        res.clearCookie(exports.AUTH_REFRESH_COOKIE, { path: "/api/auth", httpOnly: true, secure, sameSite, ...opts });
        res.clearCookie(exports.AUTH_SESSION_HINT_COOKIE, { path: "/", httpOnly: false, secure, sameSite, ...opts });
        res.clearCookie(exports.IMPERSONATION_BACKUP_COOKIE, { path: "/", httpOnly: true, secure, sameSite, ...opts });
    };
    clearVariant({});
    if (domain) {
        clearVariant({ domain });
    }
}
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
function extractOriginFromReferer(referer) {
    if (!referer)
        return null;
    try {
        return new URL(referer).origin;
    }
    catch {
        return null;
    }
}
/**
 * CSRF protection middleware for cookie-authenticated state-changing requests (CHK-04.07).
 * - Requests authenticated purely via Authorization: Bearer (mobile/API/SCIM) are immune to CSRF.
 * - Cookie-authenticated mutations MUST supply a valid same-origin/allowlisted Origin or Referer
 *   (or non-cross-site Sec-Fetch-Site header), blocking cross-site CSRF submissions with 403.
 */
function csrfCookieProtectionMiddleware(req, res, next) {
    if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
        return next();
    }
    // Webhook/public callback endpoints signed by HMAC/provider signatures are exempt
    const path = req.path || "";
    if (path.includes("/webhook") ||
        path.includes("/iclock/") ||
        path.includes("/oauth/callback")) {
        return next();
    }
    const rawBearer = req.headers.authorization?.startsWith("Bearer ")
        ? req.headers.authorization.slice(7).trim()
        : "";
    const hasBearer = Boolean(rawBearer && rawBearer !== "null" && rawBearer !== "undefined");
    const cookies = req.cookies;
    const hasAuthCookie = Boolean(cookies?.[exports.AUTH_ACCESS_COOKIE] || cookies?.[exports.AUTH_REFRESH_COOKIE]);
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
    const refererOrigin = extractOriginFromReferer(typeof req.headers.referer === "string" ? req.headers.referer : undefined);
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
    }
    catch { }
    if ((reqHost && candidateHost === reqHost) || (0, cors_origin_1.isOriginAllowed)(candidateOrigin)) {
        return next();
    }
    return res.status(403).json({
        error: "Untrusted Origin/Referer on cookie-authenticated mutation.",
        code: "CSRF_ORIGIN_FORBIDDEN",
    });
}
