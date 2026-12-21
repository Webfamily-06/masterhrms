import type { NextRequest } from "next/server";

const DEFAULT_BASE_DOMAIN = "masterhrms.com";

function getAllowedBaseDomain(): string {
  const raw =
    process.env.NEXT_PUBLIC_BASE_DOMAIN ||
    process.env.BASE_DOMAIN ||
    process.env.PLATFORM_BASE_DOMAIN ||
    DEFAULT_BASE_DOMAIN;
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/:\d+$/, "");
}

function isAllowedPublicHost(hostHeader: string): boolean {
  const trimmed = hostHeader.trim().toLowerCase();
  if (!trimmed || /[\s/\\@?#]/.test(trimmed)) return false;
  const hostWithoutPort = trimmed.replace(/:\d+$/, "");
  const baseDomain = getAllowedBaseDomain();

  if (
    hostWithoutPort === baseDomain ||
    hostWithoutPort.endsWith(`.${baseDomain}`)
  ) {
    return true;
  }

  const extraHosts = (process.env.ALLOWED_OAUTH_CALLBACK_HOSTS || "")
    .split(",")
    .map((h) =>
      h
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/\/.*$/, "")
        .replace(/:\d+$/, "")
    )
    .filter(Boolean);

  if (extraHosts.includes(hostWithoutPort)) {
    return true;
  }

  if (process.env.NODE_ENV !== "production") {
    if (
      hostWithoutPort === "localhost" ||
      hostWithoutPort.endsWith(".localhost") ||
      hostWithoutPort === "127.0.0.1"
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Resolves a validated public origin for OAuth callback redirects,
 * rejecting spoofed `X-Forwarded-Host` values outside the allowlisted platform domains.
 */
export function resolveSafePublicOrigin(req: NextRequest): string {
  const rawFwdHost = req.headers.get("x-forwarded-host");
  const rawFwdProto = (req.headers.get("x-forwarded-proto") || "https")
    .split(",")[0]
    .trim()
    .toLowerCase();
  const proto = rawFwdProto === "http" || rawFwdProto === "https" ? rawFwdProto : "https";

  if (rawFwdHost) {
    const candidateHost = rawFwdHost.split(",")[0].trim();
    if (isAllowedPublicHost(candidateHost)) {
      const safeProto = process.env.NODE_ENV === "production" ? "https" : proto;
      return `${safeProto}://${candidateHost}`;
    }
  }

  try {
    const reqOrigin = req.nextUrl.origin;
    const parsed = new URL(reqOrigin);
    if (isAllowedPublicHost(parsed.host)) {
      return reqOrigin;
    }
  } catch {
    // fall through to canonical default
  }

  const baseDomain = getAllowedBaseDomain();
  return process.env.NODE_ENV === "production"
    ? `https://${baseDomain}`
    : req.nextUrl.origin;
}
