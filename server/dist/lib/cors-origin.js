"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.explicitPreviewOrigins = exports.allowedOrigins = void 0;
exports.isOriginAllowed = isOriginAllowed;
const workspace_host_1 = require("./workspace-host");
const defaultAllowedOrigins = process.env.NODE_ENV === "production"
    ? "https://masterhrms.com,https://staging.masterhrms.com,https://masterhrms.vercel.app,https://www.masterhrms.com"
    : "http://localhost:5173,http://localhost:3000,http://localhost:8080";
exports.allowedOrigins = (process.env.CORS_ORIGIN || defaultAllowedOrigins)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
exports.explicitPreviewOrigins = (process.env.ALLOWED_PREVIEW_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
function isOriginAllowed(origin, extraAllowedOrigins) {
    if (exports.allowedOrigins.includes(origin) ||
        exports.explicitPreviewOrigins.includes(origin) ||
        (extraAllowedOrigins && (extraAllowedOrigins.includes(origin) || extraAllowedOrigins.includes("*")))) {
        return true;
    }
    try {
        const url = new URL(origin);
        const host = url.hostname.toLowerCase();
        const protocol = url.protocol.toLowerCase();
        const baseDomain = (0, workspace_host_1.getBaseDomain)().toLowerCase();
        // Allow localhost and *.localhost only in non-production
        if (process.env.NODE_ENV !== "production" &&
            (host === "localhost" || host.endsWith(".localhost") || host === "127.0.0.1")) {
            return true;
        }
        // In production, require HTTPS for canonical and tenant subdomains
        if (process.env.NODE_ENV === "production" && protocol !== "https:") {
            return false;
        }
        // Allow ONLY canonical production domains (never arbitrary *.vercel.app)
        if (host === "masterhrms.vercel.app" ||
            host === "www.masterhrms.com" ||
            host === "masterhrms.com") {
            return true;
        }
        // Allow configured BASE_DOMAIN and *.{BASE_DOMAIN}
        if (host === baseDomain || host.endsWith(`.${baseDomain}`)) {
            return true;
        }
        // Allow active verified & approved custom domains (Flow 2)
        const cachedCustom = (0, workspace_host_1.getCachedCustomDomain)(host);
        if (cachedCustom && cachedCustom.status === "approved" && cachedCustom.dnsStatus === "verified") {
            return true;
        }
    }
    catch { }
    return false;
}
