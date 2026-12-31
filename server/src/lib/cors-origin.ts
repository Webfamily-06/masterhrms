import { getBaseDomain, getCachedCustomDomain } from "./workspace-host";

const defaultAllowedOrigins =
  process.env.NODE_ENV === "production"
    ? "https://masterhrms.com,https://staging.masterhrms.com,https://masterhrms.vercel.app,https://www.masterhrms.com"
    : "http://localhost:5173,http://localhost:3000,http://localhost:8080";

export const allowedOrigins = (process.env.CORS_ORIGIN || defaultAllowedOrigins)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

export const explicitPreviewOrigins = (process.env.ALLOWED_PREVIEW_ORIGINS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

export function isOriginAllowed(origin: string, extraAllowedOrigins?: string[]): boolean {
  if (
    allowedOrigins.includes(origin) ||
    explicitPreviewOrigins.includes(origin) ||
    (extraAllowedOrigins && (extraAllowedOrigins.includes(origin) || extraAllowedOrigins.includes("*")))
  ) {
    return true;
  }
  try {
    const url = new URL(origin);
    const host = url.hostname.toLowerCase();
    const protocol = url.protocol.toLowerCase();
    const baseDomain = getBaseDomain().toLowerCase();

    // Allow localhost and *.localhost only in non-production
    if (
      process.env.NODE_ENV !== "production" &&
      (host === "localhost" || host.endsWith(".localhost") || host === "127.0.0.1")
    ) {
      return true;
    }

    // In production, require HTTPS for canonical and tenant subdomains
    if (process.env.NODE_ENV === "production" && protocol !== "https:") {
      return false;
    }

    // Allow ONLY canonical production domains and their HTTPS tenant subdomains (never arbitrary *.vercel.app)
    if (
      host === "masterhrms.vercel.app" ||
      host === "www.masterhrms.com" ||
      host === "masterhrms.com" ||
      host.endsWith(".masterhrms.com")
    ) {
      return true;
    }

    // Allow configured BASE_DOMAIN and *.{BASE_DOMAIN}
    if (host === baseDomain || host.endsWith(`.${baseDomain}`)) {
      return true;
    }

    // Allow active verified & approved custom domains (Flow 2)
    const cachedCustom = getCachedCustomDomain(host);
    if (cachedCustom && cachedCustom.status === "approved" && cachedCustom.dnsStatus === "verified") {
      return true;
    }
  } catch { }
  return false;
}

function extractFirstHostValue(rawHeader?: string | string[]): string {
  if (!rawHeader) return "";
  const first = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  return String(first || "").split(",")[0].trim().toLowerCase();
}

function stripPortFromHost(hostWithPort: string): string {
  if (!hostWithPort) return "";
  if (hostWithPort.startsWith("[")) {
    const closingIdx = hostWithPort.indexOf("]");
    return closingIdx !== -1 ? hostWithPort.slice(1, closingIdx).toLowerCase() : hostWithPort.toLowerCase();
  }
  return hostWithPort.split(":")[0].trim().toLowerCase();
}

function getConfiguredAllowedHosts(): Set<string> {
  const hosts = new Set<string>();
  const extraEnvOrigins = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const candidate of [...allowedOrigins, ...explicitPreviewOrigins, ...extraEnvOrigins]) {
    try {
      const parsed = new URL(candidate);
      if (parsed.hostname) hosts.add(parsed.hostname.toLowerCase());
      if (parsed.host) hosts.add(parsed.host.toLowerCase());
    } catch {
      const cleaned = candidate.replace(/^https?:\/\//i, "").split("/")[0].trim().toLowerCase();
      if (cleaned) hosts.add(stripPortFromHost(cleaned));
    }
  }
  return hosts;
}

/**
 * P1-API-002: Validates whether an incoming `X-Forwarded-Host` header belongs to a trusted host
 * (local dev loopback, canonical platform domains, configured BASE_DOMAIN / *.BASE_DOMAIN,
 * configured ALLOWED_ORIGINS/CORS_ORIGIN hosts, or verified & approved tenant custom domains).
 */
export function isTrustedForwardedHost(forwardedHostHeader?: string | string[]): boolean {
  const hostValue = extractFirstHostValue(forwardedHostHeader);
  if (!hostValue) return false;
  if (/[\s/\\@"'<>]/.test(hostValue)) return false;

  const hostname = stripPortFromHost(hostValue);
  if (!hostname || !/^[a-z0-9.-]+$/.test(hostname)) return false;

  if (
    process.env.NODE_ENV !== "production" &&
    (hostname === "localhost" || hostname.endsWith(".localhost") || hostname === "127.0.0.1")
  ) {
    return true;
  }

  if (
    hostname === "masterhrms.vercel.app" ||
    hostname === "www.masterhrms.com" ||
    hostname === "masterhrms.com" ||
    hostname.endsWith(".masterhrms.com")
  ) {
    return true;
  }

  const baseDomain = getBaseDomain().toLowerCase();
  if (
    baseDomain &&
    (process.env.NODE_ENV !== "production" || (baseDomain !== "localhost" && baseDomain !== "127.0.0.1")) &&
    (hostname === baseDomain || hostname.endsWith(`.${baseDomain}`))
  ) {
    return true;
  }

  const configuredHosts = getConfiguredAllowedHosts();
  if (configuredHosts.has(hostValue) || configuredHosts.has(hostname)) {
    return true;
  }

  const cachedCustom = getCachedCustomDomain(hostname);
  if (cachedCustom && cachedCustom.status === "approved" && cachedCustom.dnsStatus === "verified") {
    return true;
  }

  return false;
}

/**
 * P1-API-002: Resolves the authoritative request host for CORS/CSRF same-host checks.
 * Accepts `X-Forwarded-Host` ONLY when it matches a verified trusted host; otherwise falls
 * back to `req.headers.host` so spoofed `X-Forwarded-Host` headers can never bypass CORS/CSRF.
 */
export function resolveTrustedRequestHost(headers: {
  host?: string | string[];
  "x-forwarded-host"?: string | string[];
}): string {
  const forwarded = headers?.["x-forwarded-host"];
  if (forwarded && isTrustedForwardedHost(forwarded)) {
    return extractFirstHostValue(forwarded);
  }
  return extractFirstHostValue(headers?.host);
}

/**
 * Returns true when an incoming browser Origin header exactly matches the request's trusted Host
 * (e.g. cold-start verified custom domain request before workspaceHostMiddleware populates cache).
 * When passed request headers or an explicit `forwardedHostHeader`, untrusted `X-Forwarded-Host`
 * values are ignored in favor of `Host`.
 */
export function isSameHostOrigin(
  origin: string,
  reqHostOrHeaders?: string | string[] | { host?: string | string[]; "x-forwarded-host"?: string | string[] },
  forwardedHostHeader?: string | string[]
): boolean {
  if (!origin || !reqHostOrHeaders) return false;
  let reqHost = "";
  if (typeof reqHostOrHeaders === "object" && !Array.isArray(reqHostOrHeaders)) {
    reqHost = resolveTrustedRequestHost(reqHostOrHeaders);
  } else if (forwardedHostHeader !== undefined) {
    reqHost = resolveTrustedRequestHost({
      host: reqHostOrHeaders,
      "x-forwarded-host": forwardedHostHeader,
    });
  } else {
    reqHost = extractFirstHostValue(reqHostOrHeaders);
  }
  if (!reqHost) return false;
  try {
    const parsed = new URL(origin);
    const protocol = parsed.protocol.toLowerCase();
    if (protocol !== "http:" && protocol !== "https:") {
      return false;
    }
    if (process.env.NODE_ENV === "production" && protocol !== "https:") {
      return false;
    }
    return parsed.host.toLowerCase() === reqHost;
  } catch {
    return false;
  }
}
