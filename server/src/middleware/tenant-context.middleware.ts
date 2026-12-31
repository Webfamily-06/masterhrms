const bannedIpCache = new Map<string, { rules: any[]; expiresAt: number }>();
import { Response, NextFunction } from "express";
import { AuthRequest } from "./auth";
import { TenantConnectionManager } from "../services/tenant-connection-manager.service";
import { tenantStorage, TenantContext } from "../context/tenant-context";
import { normalizeIp, matchIpOrCidr } from "../lib/ip-firewall";

export interface TenantContextRequest extends AuthRequest {
  tenantContext?: TenantContext;
}

/**
 * Express middleware to resolve, authorize, and bind the Request-Scoped Tenant Context.
 * Placed immediately after requireAuth.
 */
export async function resolveTenantContext(
  req: TenantContextRequest,
  res: Response,
  next: NextFunction
): Promise<void | Response> {
  try {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ error: "Unauthorized: Missing authentication context." });
    }

    const isPlatformSuper = Boolean(
      user.roles?.includes("super_admin") && !(user as any).isImpersonating
    );
    const tenantId =
      user.tenantId ||
      (isPlatformSuper && typeof req.query?.tenantId === "string" && req.query.tenantId.trim()
        ? req.query.tenantId.trim()
        : undefined);
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Missing tenant context." });
    }

    // ── Host-Resolved Tenant Isolation Enforcement (Flow 1 & Flow 2) ───
    const hostContext = (req as any).hostContext;
    const resolvedTenant = (req as any).resolvedTenant;
    if ((hostContext?.type === "tenant" || hostContext?.type === "custom_domain") && resolvedTenant) {
      if (user.tenantId !== resolvedTenant.id) {
        return res.status(403).json({
          error: "Cross-workspace access denied. Your session does not match this workspace host.",
          code: "HOST_TENANT_MISMATCH",
        });
      }
    }

    // Resolve tenant client and tenancy strategy via Connection Manager
    const connectionManager = TenantConnectionManager.getInstance();
    const { client, strategy, status } = await connectionManager.getClientForTenant(tenantId);

    const context: TenantContext = {
      tenantId,
      userId: user.userId || (user as any).id,
      roles: user.roles || [],
      status,
      tenancyStrategy: strategy,
      db: client,
    };

    // Active Banned IP Firewall Enforcement
    const rawIp =
      (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
      req.socket.remoteAddress ||
      req.ip ||
      "";
    const clientIp = normalizeIp(rawIp);
    if (clientIp) {
      try {
        let bannedRules: any[] = [];
        const cachedBanned = bannedIpCache.get(tenantId);
        if (cachedBanned && cachedBanned.expiresAt > Date.now()) {
          bannedRules = cachedBanned.rules;
        } else {
          bannedRules = await tenantStorage.run(context, async () => {
            return await client.bannedIp.findMany({
              where: { tenantId, isActive: true },
              select: { ipAddress: true, reason: true },
            });
          });
          bannedIpCache.set(tenantId, { rules: bannedRules, expiresAt: Date.now() + 60000 });
        }
        if (bannedRules.length > 0) {
          const matched = bannedRules.find((rule: any) => matchIpOrCidr(clientIp, rule.ipAddress));
          if (matched) {
            return res.status(403).json({
              error: "Access Denied: Your IP address is blocked by workspace security firewall.",
              code: "IP_BANNED",
              clientIp,
              reason: matched.reason || undefined,
            });
          }
        }
      } catch (firewallErr) {
        console.warn("[Firewall Check Warning]:", firewallErr);
      }
    }

    // Run remaining middleware and route handlers inside AsyncLocalStorage context scope
    console.log(`[PERF_CTX] resolveTenantContext done: ${Date.now() - (req as any)._tStart}ms`);
    tenantStorage.run(context, () => {
      next();
    });
  } catch (err: any) {
    const status = err.status || 500;
    const message = err.message || "Failed to resolve workspace context.";
    
    // Never expose raw database connection strings or passwords in API response
    const sanitizedMessage = message.replace(/mysql:\/\/.*?@/g, "mysql://[REDACTED]@");

    return res.status(status).json({
      error: sanitizedMessage,
      code: err.code || "TENANT_RESOLUTION_ERROR",
    });
  }
}

/**
 * Hybrid Tenant Context Middleware for routers that serve BOTH tenant workspaces
 * AND Super Admin platform-mode operations (e.g. files, settings, media, storage, company-profile).
 *
 * - All non-super users (including impersonation sessions) ALWAYS go through `resolveTenantContext`.
 * - Super Admins WITH a `tenantId` (or explicit `?tenantId=` query) go through `resolveTenantContext`
 *   so tenant-scoped Prisma models run inside a verified `AsyncLocalStorage` context.
 * - Platform-mode Super Admins (`roles.includes("super_admin") && !isImpersonating`) WITHOUT a
 *   `tenantId` pass through to platform-scoped handlers without breaking platform operations.
 */
export async function resolveTenantContextOrPlatformSuper(
  req: TenantContextRequest,
  res: Response,
  next: NextFunction
): Promise<void | Response> {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ error: "Unauthorized: Missing authentication context." });
  }

  const isPlatformSuper = Boolean(
    user.roles?.includes("super_admin") && !(user as any).isImpersonating
  );

  if (isPlatformSuper && !user.tenantId) {
    const queryTenantId =
      typeof req.query?.tenantId === "string" && req.query.tenantId.trim().length > 0
        ? req.query.tenantId.trim()
        : null;
    if (!queryTenantId) {
      return next();
    }
    try {
      const connectionManager = TenantConnectionManager.getInstance();
      const { client, strategy, status } = await connectionManager.getClientForTenant(queryTenantId);
      const context: TenantContext = {
        tenantId: queryTenantId,
        userId: user.userId || (user as any).id,
        roles: user.roles || [],
        status,
        tenancyStrategy: strategy,
        db: client,
      };
      req.tenantContext = context;
      return tenantStorage.run(context, () => {
        next();
      });
    } catch (err: any) {
      const status = err.status || 500;
      const sanitizedMessage = String(err.message || "Failed to resolve workspace context.").replace(
        /mysql:\/\/.*?@/g,
        "mysql://[REDACTED]@"
      );
      return res.status(status).json({
        error: sanitizedMessage,
        code: err.code || "TENANT_RESOLUTION_ERROR",
      });
    }
  }

  return resolveTenantContext(req, res, next);
}
