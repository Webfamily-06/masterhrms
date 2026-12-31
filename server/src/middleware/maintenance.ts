import { Request, Response, NextFunction } from "express";
import { prisma, rawPrisma } from "../prisma";
import { verifyToken } from "../lib/jwt";
import { isTokenRevokedInSecurityCache } from "../lib/security-cache";
import { prefersHtmlErrorResponse, renderCompassOtterErrorHtml } from "../lib/compass-otter-error-page";
import { getBaseDomain } from "../lib/workspace-host";
import { SettingsService } from "../services/settings/settings.service";

export interface MaintenanceConfig {
  maintenanceMode: boolean;
  maintenanceScheduled: boolean;
  maintenanceNoticeMessage?: string;
  maintenanceStartTime?: string;
  maintenanceEndTime?: string;
  defaultTimezone?: string;
  supportEmail?: string;
}

let cachedConfig: (MaintenanceConfig & { cachedAt: number }) | null = null;
export const MAINTENANCE_CACHE_TTL_MS = 60_000; // 60-second in-memory cache (invalidated immediately on admin toggle)
const CACHE_TTL_MS = MAINTENANCE_CACHE_TTL_MS;

export async function getPlatformMaintenanceConfig(): Promise<MaintenanceConfig> {
  const now = Date.now();
  if (cachedConfig && now - cachedConfig.cachedAt < CACHE_TTL_MS) {
    return cachedConfig;
  }

  try {
    const [page, modeVal, msgVal] = await Promise.all([
      (rawPrisma || prisma).cmsPage.findUnique({
        where: { slug: "system-platform-settings" },
      }).catch(() => null),
      SettingsService.get("PLATFORM", null, "system.maintenance_mode").catch(() => null),
      SettingsService.get("PLATFORM", null, "system.maintenance_message").catch(() => null),
    ]);

    const content = (page?.content as any) || {};

    const maintenanceMode = Boolean(content.maintenanceMode) || Boolean(modeVal);
    const maintenanceScheduled = Boolean(content.maintenanceScheduled);
    const maintenanceNoticeMessage = content.maintenanceNoticeMessage || (msgVal ? String(msgVal) : undefined);
    const maintenanceStartTime = content.maintenanceStartTime || undefined;
    const maintenanceEndTime = content.maintenanceEndTime || undefined;
    const defaultTimezone = content.defaultTimezone || "Asia/Kolkata";
    const supportEmail = content.supportEmail || `support@${getBaseDomain()}`;

    cachedConfig = {
      maintenanceMode,
      maintenanceScheduled,
      maintenanceNoticeMessage,
      maintenanceStartTime,
      maintenanceEndTime,
      defaultTimezone,
      supportEmail,
      cachedAt: now,
    };
    return cachedConfig;
  } catch (err) {
    if (cachedConfig) return cachedConfig;
    return {
      maintenanceMode: false,
      maintenanceScheduled: false,
      defaultTimezone: "Asia/Kolkata",
      supportEmail: `support@${getBaseDomain()}`,
    };
  }
}

export function invalidateMaintenanceCache(): void {
  cachedConfig = null;
}

export function evaluateMaintenanceStatus(config: MaintenanceConfig): {
  isActive: boolean;
  isScheduled: boolean;
  status: "active" | "scheduled" | "completed" | "operational";
  retryAfterSeconds: number | null;
} {
  const now = Date.now();
  let startTimeMs: number | null = null;
  let endTimeMs: number | null = null;

  if (config.maintenanceStartTime) {
    const parsed = Date.parse(config.maintenanceStartTime);
    if (!isNaN(parsed)) startTimeMs = parsed;
  }
  if (config.maintenanceEndTime) {
    const parsed = Date.parse(config.maintenanceEndTime);
    if (!isNaN(parsed)) endTimeMs = parsed;
  }

  // 1. Explicit emergency / instant toggle enabled by Super Admin
  if (config.maintenanceMode) {
    let retryAfterSeconds: number | null = null;
    if (endTimeMs && endTimeMs > now) {
      retryAfterSeconds = Math.ceil((endTimeMs - now) / 1000);
    }
    return {
      isActive: true,
      isScheduled: Boolean(config.maintenanceScheduled),
      status: "active",
      retryAfterSeconds,
    };
  }

  // 2. Scheduled maintenance window check
  if (config.maintenanceScheduled && startTimeMs) {
    if (endTimeMs) {
      if (now >= startTimeMs && now < endTimeMs) {
        const retryAfterSeconds = Math.ceil((endTimeMs - now) / 1000);
        return {
          isActive: true,
          isScheduled: true,
          status: "active",
          retryAfterSeconds,
        };
      } else if (now < startTimeMs) {
        return {
          isActive: false,
          isScheduled: true,
          status: "scheduled",
          retryAfterSeconds: null,
        };
      } else if (now >= endTimeMs) {
        return {
          isActive: false,
          isScheduled: false,
          status: "completed",
          retryAfterSeconds: null,
        };
      }
    } else {
      // Scheduled maintenance started without configured or valid end time
      if (now >= startTimeMs) {
        return {
          isActive: true,
          isScheduled: true,
          status: "active",
          retryAfterSeconds: null,
        };
      } else {
        return {
          isActive: false,
          isScheduled: true,
          status: "scheduled",
          retryAfterSeconds: null,
        };
      }
    }
  }

  return {
    isActive: false,
    isScheduled: false,
    status: "operational",
    retryAfterSeconds: null,
  };
}

export async function maintenanceMiddleware(req: Request, res: Response, next: NextFunction) {
  try {
    const isPreflight = req.method === "OPTIONS" || req.method === "HEAD";
    if (isPreflight) return next();

    const url = req.originalUrl || req.url;

    // 1. Whitelisted Public & Auth Endpoints (Least Privilege)
    const isWhitelisted =
      url.startsWith("/api/health") ||
      url.startsWith("/api/system/maintenance-status") ||
      url.startsWith("/api/v1/public/app-config") ||
      url.startsWith("/api/public/app-config") ||
      url.startsWith("/api/app-config") ||
      url.startsWith("/api/v1/public/version-policy") ||
      url.startsWith("/api/public/version-policy") ||
      url.startsWith("/api/cms/pages/system-platform-settings") ||
      url.startsWith("/api/cms/pages/footer") ||
      url.startsWith("/api/auth/login") ||
      url.startsWith("/api/v1/auth/login") ||
      url.startsWith("/api/auth/super-login") ||
      url.startsWith("/api/v1/auth/super-login") ||
      url.startsWith("/api/auth/verify-2fa") ||
      url.startsWith("/api/auth/2fa/verify-login") ||
      url.startsWith("/api/v1/auth/2fa/verify-login") ||
      url.startsWith("/api/auth/2fa/resend-email-otp") ||
      url.startsWith("/api/v1/auth/2fa/resend-email-otp") ||
      url.startsWith("/api/auth/turnstile-config") ||
      url.startsWith("/api/v1/auth/turnstile-config") ||
      url.startsWith("/api/auth/logout") ||
      url.startsWith("/api/v1/auth/logout") ||
      url.startsWith("/api/auth/me") ||
      url.startsWith("/api/v1/auth/me") ||
      url.startsWith("/api/auth/oauth") ||
      url.startsWith("/api/v1/auth/oauth") ||
      url.startsWith("/api/auth/check-domain") ||
      url.startsWith("/api/v1/auth/check-domain") ||
      url.startsWith("/api/super/leave-impersonation") ||
      url.startsWith("/api/v1/super/leave-impersonation") ||
      // Specific payment webhook endpoints with signature validation
      url.startsWith("/api/payments/razorpay/webhook") ||
      url.startsWith("/api/webhooks/razorpay") ||
      url.startsWith("/api/billing/webhook") ||
      url.startsWith("/api/commerce/webhook") ||
      url.startsWith("/ui-assets") ||
      url.startsWith("/assets") ||
      url.startsWith("/favicon") ||
      url.startsWith("/logo");

    if (isWhitelisted) {
      return next();
    }

    const config = await getPlatformMaintenanceConfig();
    const evaluation = evaluateMaintenanceStatus(config);

    if (!evaluation.isActive) {
      return next();
    }

    // 2. Privileged Access Check: Authorized Super Admin Bypass
    // Supports both Authorization Bearer header and HttpOnly hrms_auth_token cookie;
    // strictly rejects MFA-pending tokens and revoked/expired DeviceSessions.
    const authHeader = req.headers.authorization;
    let token: string | null = null;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    } else if (typeof (req as any).cookies?.hrms_auth_token === "string" && (req as any).cookies.hrms_auth_token.trim()) {
      token = (req as any).cookies.hrms_auth_token.trim();
    } else if (typeof req.headers.cookie === "string") {
      const match = req.headers.cookie.match(/(?:^|;\s*)hrms_auth_token=([^;]+)/);
      if (match?.[1]) {
        try {
          token = decodeURIComponent(match[1].trim());
        } catch {
          token = match[1].trim();
        }
      }
    }

    if (token) {
      try {
        const decoded: any = verifyToken(token);
        const userId = decoded?.userId || decoded?.id;
        // Reject MFA-pending challenge tokens or impersonation tokens during maintenance
        if (userId && !decoded?.mfaPending && !decoded?.isImpersonating) {
          const sessionId = decoded?.sessionId;
          let sessionValid = true;
          if (sessionId) {
            const revokedInCache = await isTokenRevokedInSecurityCache(sessionId, decoded?.tenantId).catch(() => false);
            if (revokedInCache) {
              sessionValid = false;
            } else if (typeof ((rawPrisma || prisma) as any)?.deviceSession?.findUnique === "function") {
              const dbSession = await (rawPrisma || prisma).deviceSession
                .findUnique({
                  where: { id: sessionId },
                  select: { id: true, userId: true, revoked: true, expiresAt: true },
                })
                .catch(() => null);
              if (
                dbSession &&
                (dbSession.revoked ||
                  dbSession.userId !== userId ||
                  (dbSession.expiresAt && dbSession.expiresAt < new Date()))
              ) {
                sessionValid = false;
              }
            }
          }

          if (sessionValid) {
            const user = await (rawPrisma || prisma).user.findUnique({
              where: { id: userId },
              include: { roles: true },
            });
            const isSuperAdmin = user?.roles?.some((r: any) => r.role === "super_admin");
            if (isSuperAdmin) {
              // Authorized Super Admin with active non-revoked session can manage maintenance mode
              return next();
            }
          }
        }
      } catch {
        // Invalid/expired token during maintenance -> proceed to 503 response
      }
    }

    // 3. Block Non-Super Admin requests with HTTP 503 Service Unavailable
    if (evaluation.retryAfterSeconds && evaluation.retryAfterSeconds > 0) {
      res.setHeader("Retry-After", String(evaluation.retryAfterSeconds));
    }

    const maintenanceMessage =
      config.maintenanceNoticeMessage ||
      "System is currently undergoing scheduled maintenance. We are performing essential platform and database upgrades.";
    const supportEmail = config.supportEmail || `support@${getBaseDomain()}`;

    if (prefersHtmlErrorResponse(req)) {
      return res
        .status(503)
        .setHeader("Content-Type", "text/html; charset=utf-8")
        .send(
          renderCompassOtterErrorHtml({
            statusCode: 503,
            codeLabel: "503",
            badgeText: "MAINTENANCE IN PROGRESS",
            headline: "Tuning the compass — back shortly",
            subcopy: maintenanceMessage,
            ctaLabel: "Return to Home",
            ctaHref: "/",
            secondaryLabel: "Contact Support",
            secondaryHref: `mailto:${supportEmail}`,
            topActionLabel: "Sign in",
            topActionHref: "/auth",
          })
        );
    }

    return res.status(503).json({
      error: maintenanceMessage,
      code: "SYSTEM_MAINTENANCE",
      maintenance: {
        status: "active",
        startTime: config.maintenanceStartTime || null,
        endTime: config.maintenanceEndTime || null,
        message: config.maintenanceNoticeMessage || null,
        timezone: config.defaultTimezone || "Asia/Kolkata",
        supportEmail,
      },
    });
  } catch (err) {
    console.error("[maintenanceMiddleware Error]:", err);
    return next(err);
  }
}
