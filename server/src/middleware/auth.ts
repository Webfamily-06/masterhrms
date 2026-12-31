import { invalidateAuthMeCache } from "../lib/auth-me-cache";
import {
  createBoundedSecurityCache,
  isTokenRevokedInSecurityCache,
  revokeTokenInSecurityCache,
  unrevokeTokenInSecurityCache,
  clearRevokedTokensForTest,
  getDefaultSecurityCacheStore,
} from "../lib/security-cache";

export const WORKSPACE_USER_ACCESS_GROUP = "user_access";
const USER_DISABLED_CACHE_TTL_SECONDS = 7 * 24 * 60 * 60;
const DEVICE_REVOKED_CACHE_TTL_MS = 30_000;
const DEVICE_REVOKED_NEGATIVE_TTL_MS = 24 * 60 * 60 * 1000;

export function buildWorkspaceUserDisabledKey(userId: string): string {
  return `user_disabled:${userId}`;
}

export function buildDistributedUserDisabledCacheKey(tenantId: string, userId: string): string {
  return `user_disabled:${tenantId}:${userId}`;
}

const deviceRevokedCache = createBoundedSecurityCache<string>({
  namespace: "auth:device_revoked",
  maxKeys: 20_000,
  defaultTtlMs: DEVICE_REVOKED_CACHE_TTL_MS,
  serialize: (v) => v,
  deserialize: (raw) => raw,
});

export async function markDeviceUidRevokedInCache(
  tenantId: string | null | undefined,
  deviceUid: string | null | undefined,
  revoked: boolean
): Promise<void> {
  const cleanTenant = String(tenantId || "").trim();
  const cleanUid = String(deviceUid || "").trim();
  if (!cleanTenant || !cleanUid) return;
  const key = `${cleanTenant}:${cleanUid}`;
  if (revoked) {
    await deviceRevokedCache.setAsync(key, "1", DEVICE_REVOKED_NEGATIVE_TTL_MS);
  } else {
    await deviceRevokedCache.deleteAsync(key);
  }
}

export async function isDeviceUidRevoked(
  tenantId: string | null | undefined,
  _userId: string | null | undefined,
  deviceUid: string | null | undefined,
  optionalEmployeeId?: string | null
): Promise<boolean> {
  const cleanTenant = String(tenantId || "").trim();
  const cleanUid = String(deviceUid || "").trim();
  if (!cleanTenant || !cleanUid) return false;
  const cacheKey = `${cleanTenant}:${cleanUid}`;
  try {
    const cached = await deviceRevokedCache.getAsync(cacheKey);
    if (cached === "1") return true;
    if (cached === "0" && !optionalEmployeeId) return false;

    const db = rawPrisma || prisma;
    if (!db || typeof (db as any)?.employeeDeviceBinding?.findFirst !== "function") {
      return false;
    }
    const revokedRow = await (db as any).employeeDeviceBinding.findFirst({
      where: {
        tenantId: cleanTenant,
        deviceUid: cleanUid,
        status: "revoked",
        ...(optionalEmployeeId ? { employeeId: optionalEmployeeId } : {}),
      },
      select: { id: true },
    });
    if (revokedRow) {
      await deviceRevokedCache.setAsync(cacheKey, "1", DEVICE_REVOKED_NEGATIVE_TTL_MS);
      return true;
    }
    if (!optionalEmployeeId) {
      await deviceRevokedCache.setAsync(cacheKey, "0", DEVICE_REVOKED_CACHE_TTL_MS);
    }
    return false;
  } catch {
    return false;
  }
}

export async function markWorkspaceUserDisabled(
  tenantId: string | null | undefined,
  userId: string | null | undefined,
  disabled = true
): Promise<void> {
  if (!tenantId || !userId) return;
  const distKey = buildDistributedUserDisabledCacheKey(tenantId, userId);
  if (disabled) {
    await revokeTokenInSecurityCache(distKey, USER_DISABLED_CACHE_TTL_SECONDS, tenantId);
  } else {
    await unrevokeTokenInSecurityCache(distKey, tenantId);
  }
  invalidateAuthCache(userId, tenantId);
}

export async function isWorkspaceUserDisabled(
  tenantId: string | null | undefined,
  userId: string | null | undefined
): Promise<boolean> {
  if (!tenantId || !userId) return false;
  try {
    const distKey = buildDistributedUserDisabledCacheKey(tenantId, userId);
    if (await isTokenRevokedInSecurityCache(distKey, tenantId)) {
      return true;
    }
    const db = rawPrisma || prisma;
    if (!db?.setting?.findFirst) return false;
    const row = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: WORKSPACE_USER_ACCESS_GROUP,
        key: buildWorkspaceUserDisabledKey(userId),
      },
      select: { valueJson: true },
    });
    if (!row) return false;
    const val = row.valueJson as any;
    const disabled = val === true || val?.disabled === true;
    if (disabled) {
      await revokeTokenInSecurityCache(distKey, USER_DISABLED_CACHE_TTL_SECONDS, tenantId).catch(() => {});
    }
    return disabled;
  } catch {
    return false;
  }
}

export interface AuthAccountCacheRecord {
  account: any;
  userPermissions: string[];
  deniedPermissions?: string[];
  permissionScopes?: Record<string, string>;
  permissionVersion?: number;
  distributedUserPv?: string | null;
  distributedTenantPv?: string | null;
  roleAssignment?: any;
  aggregatedRoles?: Array<{ id: string; name: string; templateKey?: string | null; isActive: boolean }>;
  aggregatedRolePermCodes?: string[];
  roleAssignmentLoaded?: boolean;
  isWorkspaceDisabled?: boolean;
  expiresAt: number;
}

const AUTH_ACCOUNT_CACHE_TTL_MS = 60_000;
const AUTH_ACCOUNT_CACHE_MAX_KEYS = 10_000;
const TENANT_MODULE_CACHE_TTL_MS = 60_000;
const TENANT_MODULE_CACHE_MAX_KEYS = 2_000;

export const authAccountCache = createBoundedSecurityCache<AuthAccountCacheRecord>({
  namespace: "auth:account",
  maxKeys: AUTH_ACCOUNT_CACHE_MAX_KEYS,
  defaultTtlMs: AUTH_ACCOUNT_CACHE_TTL_MS,
});

const tenantModuleCache = createBoundedSecurityCache<{ disabledModules: Set<string>; expiresAt: number }>({
  namespace: "auth:tenant_modules",
  maxKeys: TENANT_MODULE_CACHE_MAX_KEYS,
  defaultTtlMs: TENANT_MODULE_CACHE_TTL_MS,
});

export function getAuthSecurityCacheStats() {
  const store = getDefaultSecurityCacheStore();
  return {
    backend: store.backend,
    isDistributed: store.isDistributed,
    scope: store.isDistributed ? "distributed_redis" : "process_local_bounded",
    accountCache: authAccountCache.getStats(),
    tenantModuleCache: tenantModuleCache.getStats(),
  };
}

export { revokeTokenInSecurityCache, isTokenRevokedInSecurityCache };

export async function bumpDistributedPermissionVersion(
  userId?: string,
  tenantId?: string
): Promise<void> {
  const store = getDefaultSecurityCacheStore();
  try {
    if (userId) {
      await store.increment(`rbac:pv:${userId}`, 86_400);
    } else if (tenantId) {
      await store.increment(`rbac:tpv:${tenantId}`, 86_400);
    }
  } catch {
    // Non-fatal fallback if distributed store is transiently unavailable
  }
}

export function invalidateAuthCache(userId?: string, tenantId?: string) {
  invalidateAuthMeCache(userId, tenantId);
  if (!userId && !tenantId) {
    authAccountCache.clear();
    tenantModuleCache.clear();
    // Never clear revocations in production; reset between isolated test cases when running under test/Vitest
    if (process.env.NODE_ENV === "test" || process.env.VITEST) {
      clearRevokedTokensForTest();
      deviceRevokedCache.clear();
      void getDefaultSecurityCacheStore().deleteByPrefix?.("rbac:pv:").catch(() => {});
      void getDefaultSecurityCacheStore().deleteByPrefix?.("rbac:tpv:").catch(() => {});
    }
    return;
  }
  // P1-RBAC-002: Propagate cache invalidation across serverless/multi-node instances via distributed version counter
  void bumpDistributedPermissionVersion(userId, tenantId);
  if (tenantId) {
    tenantModuleCache.delete(tenantId);
  } else {
    tenantModuleCache.clear();
  }
  for (const key of Array.from(authAccountCache.keys())) {
    const [uId, tId] = key.split(":");
    if ((!userId || uId === userId) && (!tenantId || tId === tenantId)) {
      authAccountCache.delete(key);
    }
  }
}
import { Request, Response, NextFunction } from "express";
import { verifyToken, JwtPayload } from "../lib/jwt";
import { verifyJwtWithPqc } from "../lib/pqc-crypto";
import { prisma, rawPrisma } from "../prisma";
import { getWorkspacePolicy, assertWorkspaceActive } from "../services/workspace-policy.service";
import { touchSession } from "../services/device-session.service";
import { checkTenantIpAccess } from "../services/tenant-ip-restriction.service";
import {
  matchesPermissionCode,
  resolveEffectivePermissions,
  isEffectivePermissionGranted,
} from "../lib/permission-matcher";
import { resolveAggregatedMultiRoleAssignment } from "../services/rbac/role-templates.service";
import { AuditService } from "../services/audit.service";
import { requestContextStorage } from "../lib/logger";

function emitAuthSecurityAudit(req: Request, params: {
  tenantId?: string | null;
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  category: "auth" | "mfa" | "session" | "rbac" | "tenant_config" | "security_failure" | "admin";
  outcome: "SUCCESS" | "FAILURE" | "DENIED";
  severity?: "info" | "warn" | "high" | "critical";
  entityType?: string;
  entityId?: string | null;
  ipAddress?: string | null;
  metadata?: Record<string, any>;
}): void {
  try {
    if (typeof (AuditService as any)?.logSecurityEvent !== "function") return;
    const headers = (req as any)?.headers || {};
    const fwd =
      typeof headers["x-forwarded-for"] === "string"
        ? headers["x-forwarded-for"].split(",")[0].trim()
        : "";
    const ipAddress = params.ipAddress ?? (fwd || (req as any)?.ip || (req as any)?.socket?.remoteAddress || null);
    const userAgent = typeof headers["user-agent"] === "string" ? headers["user-agent"] : null;
    void Promise.resolve(
      (AuditService as any).logSecurityEvent({
        ...params,
        ipAddress,
        userAgent,
      })
    ).catch(() => {});
  } catch {
    // Non-blocking best-effort audit emission
  }
}

export interface AuthRequest extends Request {
  tenantId?: string;
  user?: JwtPayload & {
    id?: string;
    workspaceRole?: string;
    permissions?: string[];
    deniedPermissions?: string[];
    permissionScopes?: Record<string, string>;
    permissionVersion?: number;
    isSuperAdminImpersonating?: boolean;
    pqcVerified?: boolean;
    pqcAuthProtocol?: string;
    profile?: { fullName?: string | null; avatarUrl?: string | null } | null;
  };
}

/**
 * Wave 2.2: Explicit allowlist of GET/HEAD download, media stream, PDF, attachment,
 * asset preview, export, and SSE endpoints where browser navigation / <img src> / EventSource
 * cannot attach an Authorization header and therefore may pass ?token=<jwt>.
 * All standard JSON API endpoints MUST authenticate via Authorization: Bearer or auth cookie.
 */
export const QUERY_TOKEN_ALLOWED_PATTERNS: RegExp[] = [
  // File & Document streaming / downloads / binary previews
  /^\/api(?:\/v1)?\/files\/(?:nodes\/)?[^/]+\/(?:stream|download|preview|rich-preview)$/i,
  /^\/api(?:\/v1)?\/files\/stream$/i,
  /^\/api(?:\/v1)?\/documents\/[^/]+\/(?:stream|download|preview)$/i,
  // Certificate studio binary image previews (branding assets & signatory signatures)
  /^\/api(?:\/v1)?\/certificate-studio\/branding\/[^/]+\/preview$/i,
  /^\/api(?:\/v1)?\/certificate-studio\/signatories\/[^/]+\/signature-preview$/i,
  // Payroll statutory filings, bank disbursement batches, payslip PDF/Excel, forms & exports
  /^\/api(?:\/v1)?\/payroll\/statutory\/filings\/[^/]+\/download$/i,
  /^\/api(?:\/v1)?\/payroll\/disbursement\/batches\/[^/]+\/download$/i,
  /^\/api(?:\/v1)?\/(?:hr\/payroll|me\/payroll|ess|payroll)\/.+\/(?:download(?:\/(?:pdf|excel|csv))?|bank-export|export-bank|export(?:\/[a-z0-9_-]+)?|bundle)$/i,
  // Chat & Mailbox binary attachments
  /^\/api(?:\/v1)?\/chat\/attachments\/[^/]+\/download$/i,
  /^\/api(?:\/v1)?\/user-email(?:-accounts|-features)?\/[^/]+\/messages\/[^/]+\/(?:attachments\/[^/]+|attachments-zip)$/i,
  // PDF downloads for invoices, billing invoices, CRM proposals/quotations, awards
  /^\/api(?:\/v1)?\/(?:invoices|billing\/invoices)\/[^/]+\/(?:pdf|download)$/i,
  /^\/api(?:\/v1)?\/crm\/(?:proposals|quotations)\/[^/]+\/pdf$/i,
  /^\/api(?:\/v1)?\/awards\/certificates\/[^/]+\/download$/i,
  /^\/api(?:\/v1)?\/ess\/awards\/[^/]+\/certificate\/download$/i,
  // Backups, super transaction proof preview/download, activity/calendar/report exports
  /^\/api(?:\/v1)?\/super\/transactions\/[^/]+\/(?:preview|download)$/i,
  /^\/api(?:\/v1)?\/super\/backup\/download\/[^/]+$/i,
  /^\/api(?:\/v1)?\/backup-restore\/backups\/[^/]+\/download$/i,
  /^\/api(?:\/v1)?\/activity-logs\/export\/(?:csv|pdf|xlsx)$/i,
  /^\/api(?:\/v1)?\/calendar\/(?:export\/(?:ics|google-csv)|events\/[^/]+\/export\/ics)$/i,
  /^\/api(?:\/v1)?\/(?:ai-document|strategy-studio)\/documents\/[^/]+\/export$/i,
  /^\/api(?:\/v1)?\/smart-reports\/export(?:\/[^/]+)?$/i,
  // Private uploads served behind auth
  /^\/(?:api\/(?:v1\/)?)?uploads\/.+$/i,
  // Explicit Server-Sent Events (SSE) stream paths
  /^\/api(?:\/v1)?\/(?:sse|events\/stream|notifications\/stream|realtime\/stream)(?:\/[^/]+)?$/i,
  /^\/api(?:\/v1)?\/.+\/sse$/i,
];

export function isQueryTokenAllowedRequest(req: Pick<Request, "method" | "originalUrl" | "baseUrl" | "path" | "url">): boolean {
  const method = String(req.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    return false;
  }

  const rawUrl = String(req.originalUrl || `${req.baseUrl || ""}${req.path || ""}` || req.url || "");
  const rawPathname = rawUrl.split("?")[0] || "";

  // Reject path-traversal / encoded traversal tricks before allowlist evaluation
  if (
    !rawPathname ||
    rawPathname.includes("..") ||
    rawPathname.includes("\\") ||
    rawPathname.includes("\0") ||
    /%2e|%2f|%5c/i.test(rawPathname)
  ) {
    return false;
  }

  const normalized = rawPathname.replace(/\/{2,}/g, "/").replace(/\/+$/, "") || "/";
  return QUERY_TOKEN_ALLOWED_PATTERNS.some((pattern) => pattern.test(normalized));
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.user) return next();
  let token: string | undefined;
  const authHeader = req.headers.authorization;
  const rawQueryToken =
    req.query?.token && typeof req.query.token === "string" ? req.query.token.trim() : "";

  const rawBearer =
    authHeader && authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
  const validBearer =
    rawBearer && rawBearer !== "null" && rawBearer !== "undefined" ? rawBearer : "";

  if (validBearer) {
    token = validBearer;
  } else if ((req as any).cookies?.hrms_auth_token) {
    token = (req as any).cookies.hrms_auth_token;
  } else if ((req as any).cookies?.auth_token) {
    token = (req as any).cookies.auth_token;
  } else if ((req as any).cookies?.token) {
    token = (req as any).cookies.token;
  } else if (rawQueryToken) {
    if (!isQueryTokenAllowedRequest(req)) {
      return res.status(401).json({
        error:
          "Unauthorized: Query-string ?token= authentication is restricted to allowlisted download, media, PDF, and SSE endpoints. Use Authorization: Bearer header or auth cookie.",
        code: "QUERY_TOKEN_NOT_ALLOWED",
      });
    }
    token = rawQueryToken;
  }

  if (!token) {
    return res.status(401).json({ error: "Unauthorized: Missing or invalid token format" });
  }
  try {
    const decoded = verifyToken(token);
    if ((decoded as any).mfaPending) return res.status(401).json({ error: "Complete two-factor verification first." });

    let pqcVerified = token.includes("~");
    const rawPqcSig = req.headers["x-pqc-signature"];
    const pqcSigHeader = Array.isArray(rawPqcSig) ? rawPqcSig[0] : rawPqcSig;
    if (!pqcVerified && typeof pqcSigHeader === "string" && pqcSigHeader.trim().length > 0) {
      const pqcCheck = verifyJwtWithPqc(
        token,
        pqcSigHeader.trim(),
        decoded.pqcSigHash,
        decoded.pqcKid
      );
      if (!pqcCheck.valid) {
        return res.status(401).json({
          error: "Unauthorized: Invalid post-quantum session signature",
          code: "INVALID_PQC_SIGNATURE",
        });
      }
      pqcVerified = true;
    }

    // Authoritative session verification
    if (!decoded.sessionId || typeof decoded.sessionId !== "string") {
      return res.status(401).json({
        error: "Unauthorized: Active session required",
        code: "SESSION_REQUIRED",
      });
    }

    // FIX-016: Fail-closed route scope guard for alumni-only sessions (exited employees w/ alumni_access)
    if ((decoded as any).alumniOnly === true) {
      const reqPath = String(req.originalUrl || req.url || "").split("?")[0].replace(/\/{2,}/g, "/");
      const ALUMNI_ALLOWED_PREFIXES = [
        "/api/me/lifecycle/alumni",
        "/api/v1/me/lifecycle/alumni",
        "/api/auth/me",
        "/api/v1/auth/me",
        "/api/auth/logout",
        "/api/v1/auth/logout",
        "/api/auth/refresh",
        "/api/v1/auth/refresh",
      ];
      const allowed = ALUMNI_ALLOWED_PREFIXES.some(
        (prefix) => reqPath === prefix || reqPath.startsWith(`${prefix}/`)
      );
      if (!allowed) {
        return res.status(403).json({
          error: "Forbidden: Alumni portal sessions are restricted strictly to read-only alumni records.",
          code: "ALUMNI_SCOPE_RESTRICTED",
        });
      }
    }

    const userId = decoded.userId || (decoded as any).id;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized: Invalid token payload" });
    }

    // FIX-068: Fail-closed check against centralized security-cache revocation store
    if (await isTokenRevokedInSecurityCache(decoded.sessionId, decoded.tenantId)) {
      return res.status(401).json({
        error: "Unauthorized: Session has been revoked",
        code: "SESSION_REVOKED",
      });
    }

    // P2-SESS-006: Check distributed workspace user_disabled flag across all serverless nodes
    const isSuperTokenOnly =
      Array.isArray(decoded.roles) &&
      decoded.roles.includes("super_admin") &&
      !(decoded as any).isImpersonating;
    if (
      decoded.tenantId &&
      !isSuperTokenOnly &&
      (await isTokenRevokedInSecurityCache(
        buildDistributedUserDisabledCacheKey(decoded.tenantId, userId),
        decoded.tenantId
      ))
    ) {
      emitAuthSecurityAudit(req, {
        tenantId: decoded.tenantId,
        actorId: userId,
        actorEmail: decoded.email || null,
        action: "ACCOUNT_DEACTIVATED",
        category: "security_failure",
        outcome: "DENIED",
        severity: "warn",
        entityType: "User",
        entityId: userId,
        metadata: { path: req.originalUrl, method: req.method, source: "distributed_cache" },
      });
      return res.status(403).json({
        error: "Your login account for this workspace has been deactivated. Please contact your administrator.",
        code: "ACCOUNT_DEACTIVATED",
      });
    }

    const db = rawPrisma || prisma;
    const session = await db.deviceSession.findUnique({
      where: { id: decoded.sessionId },
      select: {
        id: true,
        userId: true,
        tenantId: true,
        revoked: true,
        expiresAt: true,
      },
    });

    if (!session) {
      return res.status(401).json({
        error: "Unauthorized: Session not found",
        code: "SESSION_NOT_FOUND",
      });
    }

    if (session.revoked) {
      void revokeTokenInSecurityCache(session.id, 3600, session.tenantId).catch(() => {});
      return res.status(401).json({
        error: "Unauthorized: Session has been revoked",
        code: "SESSION_REVOKED",
      });
    }

    if (session.expiresAt && session.expiresAt < new Date()) {
      return res.status(401).json({
        error: "Unauthorized: Session expired",
        code: "SESSION_EXPIRED",
      });
    }

    if (session.userId !== userId) {
      return res.status(401).json({
        error: "Unauthorized: Session user mismatch",
        code: "SESSION_USER_MISMATCH",
      });
    }

    touchSession(session.id).catch(() => { });

    const cacheKey = `${userId}:${decoded.tenantId || "default"}`;
    const securityStore = getDefaultSecurityCacheStore();
    const [distUserPv, distTenantPv] = await Promise.all([
      securityStore.get(`rbac:pv:${userId}`).catch(() => null),
      decoded.tenantId
        ? securityStore.get(`rbac:tpv:${decoded.tenantId}`).catch(() => null)
        : Promise.resolve(null),
    ]);
    const rawCachedEntry = authAccountCache.get(cacheKey);
    const isCacheVersionFresh = Boolean(
      rawCachedEntry &&
        rawCachedEntry.expiresAt > Date.now() &&
        (rawCachedEntry.distributedUserPv ?? null) === (distUserPv ?? null) &&
        (rawCachedEntry.distributedTenantPv ?? null) === (distTenantPv ?? null)
    );
    const cachedEntry = isCacheVersionFresh ? rawCachedEntry : undefined;
    if (rawCachedEntry && !isCacheVersionFresh) {
      authAccountCache.delete(cacheKey);
    }

    let account: any = null;
    let cachedPermissions: string[] | null = null;
    if (cachedEntry) {
      account = cachedEntry.account;
      cachedPermissions = cachedEntry.userPermissions;
    } else {
      account = await db.user.findUnique({ where: { id: userId }, include: { profile: true, roles: true } });
    }
    if (!account) return res.status(401).json({ error: "Account no longer exists." });
    const isSuper = account.roles.some((r: any) => r.role === "super_admin");
    const isImpersonating = Boolean(
      isSuper &&
      (decoded as any).isImpersonating &&
      (!(decoded as any).impersonatorUserId || (decoded as any).impersonatorUserId === userId)
    );

    // Host-to-JWT Tenant Binding Enforcement
    const resolvedTenant = (req as any).resolvedTenant;
    // Impersonation is session-scoped: the signed token's tenant wins over any persisted profile tenant,
    // so multiple Super Admin tabs can impersonate different workspaces without overwriting each other.
    let tenantId =
      isSuper && isImpersonating && decoded.tenantId
        ? decoded.tenantId
        : account.profile?.tenantId || (isSuper && decoded.tenantId ? decoded.tenantId : null);

    if (resolvedTenant) {
      if (!isSuper && !isImpersonating) {
        // Strict isolation: non-super-admin tokens cannot access a foreign host workspace
        if (tenantId && tenantId !== resolvedTenant.id) {
          emitAuthSecurityAudit(req, {
            tenantId,
            actorId: userId,
            actorEmail: account.email,
            action: "TENANT_HOST_MISMATCH",
            category: "security_failure",
            outcome: "DENIED",
            severity: "high",
            entityType: "Tenant",
            entityId: resolvedTenant.id,
            metadata: {
              hostTenantId: resolvedTenant.id,
              hostSlug: resolvedTenant.slug,
              tokenTenantId: tenantId,
              path: req.originalUrl,
              method: req.method,
            },
          });
          return res.status(403).json({
            error: "Tenant host mismatch: Authenticated workspace does not match the requested host workspace.",
            code: "TENANT_HOST_MISMATCH",
            hostTenantId: resolvedTenant.id,
            hostSlug: resolvedTenant.slug,
            tokenTenantId: tenantId,
          });
        }
      } else if (isImpersonating) {
        // Impersonated tokens must match the target host workspace
        const targetTenantId = decoded.tenantId || tenantId;
        if (targetTenantId && targetTenantId !== resolvedTenant.id) {
          emitAuthSecurityAudit(req, {
            tenantId: targetTenantId,
            actorId: userId,
            actorEmail: account.email,
            action: "TENANT_HOST_MISMATCH",
            category: "security_failure",
            outcome: "DENIED",
            severity: "high",
            entityType: "Tenant",
            entityId: resolvedTenant.id,
            metadata: {
              hostTenantId: resolvedTenant.id,
              hostSlug: resolvedTenant.slug,
              tokenTenantId: targetTenantId,
              impersonation: true,
              path: req.originalUrl,
              method: req.method,
            },
          });
          return res.status(403).json({
            error: "Tenant host mismatch: Impersonation token is not valid for this host workspace.",
            code: "TENANT_HOST_MISMATCH",
            hostTenantId: resolvedTenant.id,
            hostSlug: resolvedTenant.slug,
            tokenTenantId: targetTenantId,
          });
        }
      } else if (isSuper) {
        // Explicit audited Super Admin access to tenant workspace
        tenantId = resolvedTenant.id;
        try {
          const db = rawPrisma || prisma;
          await db.auditLog.create({
            data: {
              tenantId: resolvedTenant.id,
              actorId: userId,
              actorEmail: account.email,
              action: "SUPER_ADMIN_WORKSPACE_ACCESS",
              entityType: "Tenant",
              entityId: resolvedTenant.id,
              ipAddress: req.ip || null,
              afterJson: {
                host: req.headers.host,
                path: req.originalUrl,
                method: req.method,
                accessType: "direct_super_admin",
              },
            },
          });
        } catch (auditErr: any) {
          console.warn("[requireAuth] Super admin host audit record error:", auditErr?.message);
        }
      }
    }

    const baseRoles: string[] = account.roles
      .filter((r: any) => r.role === "super_admin" || r.tenantId === tenantId)
      .map((r: any) => r.role);
    // P22-SEC-001: Strictly sandbox impersonation sessions to target tenant admin scope (strip super_admin privileges)
    const roles: string[] =
      isSuper && isImpersonating && tenantId
        ? ["tenant_admin", "admin", "workspace_admin", "hr_admin"]
        : [...baseRoles];
    const isSafeRoute =
      req.originalUrl?.startsWith("/api/billing") ||
      req.originalUrl?.startsWith("/api/v1/billing") ||
      req.originalUrl?.startsWith("/api/commerce") ||
      req.originalUrl?.startsWith("/api/v1/commerce") ||
      req.originalUrl?.startsWith("/api/auth") ||
      req.originalUrl?.startsWith("/api/v1/auth") ||
      req.originalUrl?.startsWith("/api/webhooks") ||
      req.originalUrl?.startsWith("/api/v1/webhooks") ||
      req.originalUrl?.startsWith("/api/super") ||
      req.originalUrl?.startsWith("/api/v1/super") ||
      req.originalUrl?.startsWith("/api/digital-id/verify") ||
      req.originalUrl?.startsWith("/api/v1/digital-id/verify") ||
      req.originalUrl?.startsWith("/api/workspace/subscription") ||
      req.originalUrl?.startsWith("/api/v1/workspace/subscription");
    const isPreflight = req.method === "HEAD" || req.method === "OPTIONS";
    if (!isSuper && tenantId && !isSafeRoute && !isPreflight) {
      try {
        assertWorkspaceActive(await getWorkspacePolicy(tenantId));
      } catch (error: any) {
        const isExp = error.message?.includes("expired");
        return res.status(402).json({
          error: error.message || "Subscription is not active. Please renew to continue.",
          code: isExp ? "SUBSCRIPTION_EXPIRED" : "SUBSCRIPTION_SUSPENDED",
        });
      }
    }
    if (
      !isSuper &&
      !tenantId &&
      !req.originalUrl.startsWith("/api/auth/") &&
      !req.originalUrl.startsWith("/api/v1/auth/")
    ) {
      return res.status(403).json({ error: "Complete workspace onboarding first." });
    }

    // Tenant-Scoped IP Restriction Enforcement (Applies ONLY to this tenantId; Super Admins & other tenants unaffected)
    const isLogoutRoute =
      req.originalUrl?.startsWith("/api/auth/logout") ||
      req.originalUrl?.startsWith("/api/v1/auth/logout");
    if (!isSuper && tenantId && !isPreflight && !isLogoutRoute) {
      const ipCheck = await checkTenantIpAccess(tenantId, req, isSuper);
      if (!ipCheck.allowed) {
        emitAuthSecurityAudit(req, {
          tenantId,
          actorId: userId,
          actorEmail: account.email,
          action: "TENANT_IP_RESTRICTED",
          category: "security_failure",
          outcome: "DENIED",
          severity: "high",
          entityType: "Tenant",
          entityId: tenantId,
          ipAddress: ipCheck.clientIp || null,
          metadata: { path: req.originalUrl, method: req.method, reason: ipCheck.reason },
        });
        return res.status(403).json({
          error: ipCheck.reason || "Access restricted by your organization's IP Restriction policy.",
          code: "TENANT_IP_RESTRICTED",
          clientIp: ipCheck.clientIp,
        });
      }
    }

    // P1-SESS-004: Enforce X-Device-Uid revocation fail-closed for tenant users
    const rawDeviceUidHeader = req.headers["x-device-uid"];
    const deviceUidHeader = Array.isArray(rawDeviceUidHeader)
      ? String(rawDeviceUidHeader[0] || "").trim()
      : typeof rawDeviceUidHeader === "string"
        ? rawDeviceUidHeader.trim()
        : "";
    if (!isSuper && tenantId && deviceUidHeader && !isPreflight && !isLogoutRoute) {
      const revokedDevice = await isDeviceUidRevoked(tenantId, userId, deviceUidHeader);
      if (revokedDevice) {
        emitAuthSecurityAudit(req, {
          tenantId,
          actorId: userId,
          actorEmail: account.email,
          action: "DEVICE_REVOKED",
          category: "security_failure",
          outcome: "DENIED",
          severity: "high",
          entityType: "Device",
          entityId: deviceUidHeader,
          metadata: { path: req.originalUrl, method: req.method },
        });
        return res.status(403).json({
          error: "This device has been revoked by your organization administrator.",
          code: "DEVICE_REVOKED",
        });
      }
    }

    // M-P0-17: Enforce durable workspace-level disabled flag without destroying RBAC UserRoleAssignment
    let workspaceDisabled = false;
    if (!isSuper && tenantId && userId) {
      if (cachedEntry && cachedEntry.expiresAt > Date.now() && typeof cachedEntry.isWorkspaceDisabled === "boolean") {
        workspaceDisabled = cachedEntry.isWorkspaceDisabled;
      } else {
        workspaceDisabled = await isWorkspaceUserDisabled(tenantId, userId);
      }
      if (workspaceDisabled) {
        emitAuthSecurityAudit(req, {
          tenantId,
          actorId: userId,
          actorEmail: account.email,
          action: "ACCOUNT_DEACTIVATED",
          category: "security_failure",
          outcome: "DENIED",
          severity: "warn",
          entityType: "User",
          entityId: userId,
          metadata: { path: req.originalUrl, method: req.method, source: "workspace_flag" },
        });
        return res.status(403).json({
          error: "Your login account for this workspace has been deactivated. Please contact your administrator.",
          code: "ACCOUNT_DEACTIVATED",
        });
      }
    }

    req.tenantId = tenantId ?? undefined;

    // P1-RBAC-001: Never re-inject stale JWT `decoded.permissions` for tenant users!
    // Preserve decoded.permissions fallback ONLY when tenantId is null (Super Admin platform context).
    let userPermissions: string[] = cachedPermissions
      ? [...cachedPermissions]
      : !tenantId && Array.isArray(decoded.permissions)
        ? [...decoded.permissions]
        : [];
    let deniedPermissions: string[] = cachedEntry?.deniedPermissions ? [...cachedEntry.deniedPermissions] : [];
    let permissionScopes: Record<string, string> = cachedEntry?.permissionScopes ? { ...cachedEntry.permissionScopes } : {};
    let resolvedAssignment: any = cachedEntry?.roleAssignmentLoaded ? cachedEntry.roleAssignment : undefined;
    let resolvedAggregatedRoles: Array<{ id: string; name: string; templateKey?: string | null; isActive: boolean }> =
      cachedEntry?.aggregatedRoles ? [...cachedEntry.aggregatedRoles] : [];
    let resolvedAggregatedPermCodes: string[] =
      cachedEntry?.aggregatedRolePermCodes ? [...cachedEntry.aggregatedRolePermCodes] : [];
    let roleAssignmentLoaded = Boolean(cachedEntry?.roleAssignmentLoaded);

    if (!cachedPermissions && tenantId && userId) {
      try {
        const db = rawPrisma || prisma;
        const [aggregatedRoles, overrides] = await Promise.all([
          resolveAggregatedMultiRoleAssignment(db, tenantId, userId),
          db.userPermissionOverride
            ? db.userPermissionOverride.findMany({
                where: { userId, tenantId },
                include: { permission: { select: { code: true } } },
              }).catch(() => [])
            : Promise.resolve([]),
        ]);
        resolvedAssignment = aggregatedRoles.primaryAssignment;
        resolvedAggregatedRoles = aggregatedRoles.roles;
        resolvedAggregatedPermCodes = aggregatedRoles.permissionCodes;
        roleAssignmentLoaded = true;
        const roleCodes = aggregatedRoles.permissionCodes;
        const eff = resolveEffectivePermissions({
          rolePermissions: roleCodes,
          roleScopes: Object.keys(aggregatedRoles.permissionScopes).length > 0
            ? aggregatedRoles.permissionScopes
            : ((resolvedAssignment?.role as any)?.permissionScopes || undefined),
          overrides: (overrides || []).map((ov: any) => ({
            code: ov.permission?.code || "",
            effect: ov.effect,
            scope: ov.scope,
            expiresAt: ov.expiresAt,
          })),
        });
        userPermissions = eff.grantedPermissions;
        deniedPermissions = eff.deniedPermissions;
        permissionScopes = eff.permissionScopes;

        // Propagate multi-role semantic role keys (payroll_admin, recruiter, department_head, etc.)
        for (const assignedRole of aggregatedRoles.roles) {
          const rKey = String(assignedRole.templateKey || assignedRole.name || "")
            .toLowerCase()
            .trim()
            .replace(/\s+/g, "_");
          if (rKey && ["payroll_admin", "recruiter", "department_head", "hr_admin", "manager"].includes(rKey)) {
            if (!roles.includes(rKey)) roles.push(rKey);
          }
        }
      } catch { }
    }

    // Unify effective roles from active WorkspaceRole assignment (prevents dual-role split-brain — DEFECT-019)
    // FIX-016: Alumni-only sessions NEVER inherit active workspace role grants or admin permissions
    if ((decoded as any).alumniOnly === true) {
      roles.splice(0, roles.length, "alumni");
      userPermissions = [];
      deniedPermissions = [];
      permissionScopes = {};
    } else if (resolvedAssignment?.role?.isActive) {
      const wsName = String(resolvedAssignment.role.name || "").toLowerCase().trim();
      if (["workspace admin", "tenant admin", "administrator", "owner"].includes(wsName)) {
        for (const r of ["admin", "tenant_admin", "workspace_admin", "hr_admin"]) {
          if (!roles.includes(r)) roles.push(r);
        }
      } else if (
        ["hr manager", "hr admin", "hr administrator", "human resources"].includes(wsName)
      ) {
        for (const r of ["hr_admin", "hr_manager"]) {
          if (!roles.includes(r)) roles.push(r);
        }
      } else if (["store manager", "store_manager", "branch manager", "retail manager"].includes(wsName)) {
        for (const r of ["store_manager", "manager"]) {
          if (!roles.includes(r)) roles.push(r);
        }
      } else if (["cashier", "pos cashier", "till operator"].includes(wsName)) {
        if (!roles.includes("cashier")) roles.push("cashier");
      } else if (["manager", "team lead", "department head"].includes(wsName)) {
        if (!roles.includes("manager")) roles.push("manager");
      }
    }

    // Default system role administrative permissions (P4-HR01-008: include tenant_admin, workspace_admin, company_admin, owner & "HR Manager")
    const rawRoleNames: string[] = roles as any[];
    const normalizedRoleNames = rawRoleNames.map((r) => String(r || "").trim().toLowerCase());
    if (
      (decoded as any).alumniOnly !== true &&
      (
        rawRoleNames.includes("super_admin") ||
        rawRoleNames.includes("Workspace Admin") ||
        rawRoleNames.includes("HR Manager") ||
        rawRoleNames.includes("admin") ||
        rawRoleNames.includes("tenant_admin") ||
        rawRoleNames.includes("workspace_admin") ||
        rawRoleNames.includes("company_admin") ||
        rawRoleNames.includes("owner") ||
        rawRoleNames.includes("hr_admin") ||
        rawRoleNames.includes("hr_manager") ||
        normalizedRoleNames.some((r) =>
          ["super_admin", "workspace admin", "tenant admin", "company admin", "hr manager", "hr admin", "hr administrator", "admin", "tenant_admin", "workspace_admin", "company_admin", "owner", "hr_admin", "hr_manager"].includes(r)
        )
      )
    ) {
      userPermissions = Array.from(new Set([
        ...userPermissions,
        "hr:employee:sensitive:write",
        "hr:employee:sensitive:read",
        "hr:employees:read",
        "hr:employees:write",
        "hr:documents:delete",
        "hr:documents:verify",
        "hrm.sensitive.edit",
        "hrm.sensitive.view",
        "hrm.employees.view",
        "hrm.employees.create",
        "hrm.employees.edit",
        "hrm.employees.delete",
      ]));
    }

    // Re-apply explicit DENY overrides even after default system role grants
    if (deniedPermissions.length > 0) {
      userPermissions = userPermissions.filter(
        (code) => !matchesPermissionCode(code, deniedPermissions)
      );
    }

    const effectivePermissionVersion = Number((account as any).permissionVersion ?? 1);
    const effectiveCacheKey = `${userId}:${tenantId || decoded.tenantId || "default"}`;
    const effectiveTenantPv =
      tenantId && tenantId !== decoded.tenantId
        ? await securityStore.get(`rbac:tpv:${tenantId}`).catch(() => distTenantPv)
        : distTenantPv;
    const cacheRecord: AuthAccountCacheRecord = {
      account,
      userPermissions,
      deniedPermissions,
      permissionScopes,
      permissionVersion: effectivePermissionVersion,
      distributedUserPv: distUserPv ?? null,
      distributedTenantPv: effectiveTenantPv ?? null,
      roleAssignment: resolvedAssignment,
      aggregatedRoles: resolvedAggregatedRoles,
      aggregatedRolePermCodes: resolvedAggregatedPermCodes,
      roleAssignmentLoaded,
      isWorkspaceDisabled: workspaceDisabled,
      expiresAt: Date.now() + 60000,
    };
    authAccountCache.set(cacheKey, cacheRecord);
    if (effectiveCacheKey !== cacheKey) {
      authAccountCache.set(effectiveCacheKey, cacheRecord);
    }
    req.user = {
      ...decoded,
      sessionId: session.id,
      userId,
      tenantId: tenantId ?? null,
      roles,
      pqcVerified,
      pqcAuthProtocol: pqcVerified ? "HYBRID-PQC-AUTH-V1" : "HS256-COMPAT",
      workspaceRole:
        isSuper && isImpersonating && tenantId
          ? "Workspace Admin"
          : resolvedAssignment?.role?.name || (decoded as any).workspaceRole,
      permissions: userPermissions,
      deniedPermissions,
      permissionScopes,
      permissionVersion: effectivePermissionVersion,
      isImpersonating: Boolean(isSuper && isImpersonating && tenantId),
      isSuperAdminImpersonating: Boolean(isSuper && isImpersonating && tenantId),
      profile: account.profile
        ? {
          fullName: account.profile.fullName || account.email?.split("@")[0] || "User",
          avatarUrl: account.profile.avatarUrl || null,
        }
        : undefined,
    };
    (req.user as any).id = userId;
    const reqCtx = requestContextStorage.getStore();
    if (reqCtx) {
      if (tenantId) reqCtx.tenantId = tenantId;
      if (userId) reqCtx.userId = userId;
    }
    if (!res.headersSent) {
      res.setHeader("X-Permission-Version", String(effectivePermissionVersion));
    }
    next();
  } catch (err: any) {
    if (["JsonWebTokenError", "TokenExpiredError", "NotBeforeError"].includes(err.name)) {
      return res.status(401).json({ error: "Unauthorized: Token expired or invalid" });
    }
    console.error("[requireAuth] Error:", err?.message || err);
    return res.status(503).json({ error: err?.message || "Unable to verify workspace access. Please retry." });
  }
}

export function requireRole(...allowedRoles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const hasRole = req.user.roles.some((r) => allowedRoles.includes(r));
    if (!hasRole) {
      emitAuthSecurityAudit(req, {
        tenantId: req.user.tenantId || null,
        actorId: req.user.userId || req.user.id || null,
        actorEmail: req.user.email || null,
        action: "RBAC_DENIED",
        category: "rbac",
        outcome: "DENIED",
        severity: "warn",
        entityType: "Route",
        entityId: `${req.method} ${String(req.originalUrl || req.url || "").split("?")[0]}`.slice(0, 64),
        metadata: {
          allowedRoles,
          userRoles: req.user.roles,
          path: String(req.originalUrl || req.url || "").split("?")[0],
          method: req.method,
        },
      });
      return res.status(403).json({ error: "Forbidden: Insufficient permissions" });
    }

    next();
  };
}

export function requireSuperAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  return requireRole("super_admin")(req, res, next);
}

/**
 * requirePermission - Dynamic permission validator
 * Resolves user role, active status, module enablement, and action permission.
 * Format: module.resource.action (e.g. finance.invoices.view)
 */
export function requirePermission(permissionCode: string) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    // 1. Strict Role Separation: Super Admin does not automatically bypass tenant checks on tenant-scoped endpoints
    const tenantId = req.user.tenantId;
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Valid workspace context is required for tenant-scoped operations" });
    }

    try {
      // 2. Check if Module is enabled in this workspace (cached 60s per tenant, cleared by invalidateAuthCache)
      const moduleKey = permissionCode.split(".")[0]?.toLowerCase() || "";
      const platformBuckets = new Set(["tenant", "general", "analytics", "core", "system"]);
      const db = rawPrisma || prisma;
      if (moduleKey && !platformBuckets.has(moduleKey)) {
        let modEntry = tenantModuleCache.get(tenantId);
        if (!modEntry || modEntry.expiresAt <= Date.now()) {
          try {
            const mods = await db.tenantModule.findMany({
              where: { tenantId, isEnabled: false },
              select: { moduleKey: true },
            });
            modEntry = {
              disabledModules: new Set(mods.map((m: any) => m.moduleKey)),
              expiresAt: Date.now() + 60000,
            };
            tenantModuleCache.set(tenantId, modEntry, TENANT_MODULE_CACHE_TTL_MS);
          } catch {
            modEntry = { disabledModules: new Set(), expiresAt: Date.now() + 15000 };
            tenantModuleCache.set(tenantId, modEntry, 15_000);
          }
        }

        if (modEntry.disabledModules.has(moduleKey)) {
          emitAuthSecurityAudit(req, {
            tenantId,
            actorId: req.user.userId || req.user.id || null,
            actorEmail: req.user.email || null,
            action: "RBAC_DENIED",
            category: "rbac",
            outcome: "DENIED",
            severity: "warn",
            entityType: "Permission",
            entityId: permissionCode,
            metadata: {
              permissionCode,
              reason: "MODULE_DISABLED",
              moduleKey,
              path: String(req.originalUrl || req.url || "").split("?")[0],
              method: req.method,
            },
          });
          return res.status(403).json({
            error: "Forbidden: The " + moduleKey.toUpperCase() + " module is currently disabled for this workspace",
          });
        }
      }

      // 2b. Enforce explicit DENY overrides before any administrative/impersonation grant
      const userDeniedCodes: string[] = Array.isArray(req.user.deniedPermissions)
        ? req.user.deniedPermissions
        : [];
      if (userDeniedCodes.length > 0 && matchesPermissionCode(permissionCode, userDeniedCodes)) {
        emitAuthSecurityAudit(req, {
          tenantId,
          actorId: req.user.userId || req.user.id || null,
          actorEmail: req.user.email || null,
          action: "RBAC_EXPLICIT_DENY",
          category: "rbac",
          outcome: "DENIED",
          severity: "warn",
          entityType: "Permission",
          entityId: permissionCode,
          metadata: {
            permissionCode,
            path: String(req.originalUrl || req.url || "").split("?")[0],
            method: req.method,
          },
        });
        return res.status(403).json({
          error: `Forbidden: Permission (${permissionCode}) is explicitly denied for your account`,
          code: "RBAC_EXPLICIT_DENY",
        });
      }

      // Verified Super Admin actively impersonating a tenant acts with full Workspace Admin authority
      // (P22-SEC-001 strips "super_admin" from req.user.roles during impersonation, so rely on the
      // server-verified isSuperAdminImpersonating flag set by requireAuth.)
      const isVerifiedSuperImpersonation = Boolean(
        req.user.isImpersonating &&
          (req.user.isSuperAdminImpersonating || req.user.roles.includes("super_admin")) &&
          tenantId
      );
      if (isVerifiedSuperImpersonation) {
        return next();
      }

      // 3. Resolve User Role Assignment (reuse cached multi-role assignment from requireAuth when fresh)
      const cacheKey = `${req.user.userId}:${tenantId}`;
      const cachedAuth = authAccountCache.get(cacheKey);
      let assignment: any = null;
      let aggregatedRoles: Array<{ id: string; name: string; templateKey?: string | null; isActive: boolean }> = [];
      let aggregatedPermCodes: string[] = [];

      if (cachedAuth && cachedAuth.expiresAt > Date.now() && cachedAuth.roleAssignmentLoaded) {
        assignment = cachedAuth.roleAssignment;
        aggregatedRoles = cachedAuth.aggregatedRoles || [];
        aggregatedPermCodes = cachedAuth.aggregatedRolePermCodes || [];
      } else {
        try {
          // P1-RBAC-002: Load aggregated multi-role assignment on cache miss so secondary roles are never dropped
          const aggregated = await resolveAggregatedMultiRoleAssignment(db, tenantId, req.user.userId);
          assignment = aggregated.primaryAssignment;
          aggregatedRoles = aggregated.roles;
          aggregatedPermCodes = aggregated.permissionCodes;
          if (cachedAuth && cachedAuth.expiresAt > Date.now()) {
            cachedAuth.roleAssignment = assignment;
            cachedAuth.aggregatedRoles = aggregatedRoles;
            cachedAuth.aggregatedRolePermCodes = aggregatedPermCodes;
            cachedAuth.roleAssignmentLoaded = true;
          }
        } catch {
          assignment = null;
          aggregatedRoles = [];
          aggregatedPermCodes = [];
        }
      }

      // SEC-009: Deny-by-default RBAC enforcement.
      // Never bypass permission checks when role assignment is missing, inactive, or belongs to a different tenant.
      const hasAnyActiveMultiRole = aggregatedRoles.some((r) => r.isActive);
      if ((!assignment || !assignment.role || !assignment.role.isActive) && !hasAnyActiveMultiRole) {
        emitAuthSecurityAudit(req, {
          tenantId,
          actorId: req.user.userId || req.user.id || null,
          actorEmail: req.user.email || null,
          action: "RBAC_DENIED",
          category: "rbac",
          outcome: "DENIED",
          severity: "warn",
          entityType: "Permission",
          entityId: permissionCode,
          metadata: {
            permissionCode,
            reason: "RBAC_NO_ACTIVE_ROLE",
            path: String(req.originalUrl || req.url || "").split("?")[0],
            method: req.method,
          },
        });
        return res.status(403).json({
          error: "Forbidden: No active role assigned in this workspace",
          code: "RBAC_NO_ACTIVE_ROLE",
        });
      }

      if (
        assignment &&
        (assignment.tenantId !== tenantId || (assignment.role?.tenantId && assignment.role.tenantId !== tenantId))
      ) {
        emitAuthSecurityAudit(req, {
          tenantId,
          actorId: req.user.userId || req.user.id || null,
          actorEmail: req.user.email || null,
          action: "RBAC_DENIED",
          category: "rbac",
          outcome: "DENIED",
          severity: "high",
          entityType: "Permission",
          entityId: permissionCode,
          metadata: {
            permissionCode,
            reason: "RBAC_TENANT_MISMATCH",
            path: String(req.originalUrl || req.url || "").split("?")[0],
            method: req.method,
          },
        });
        return res.status(403).json({
          error: "Forbidden: Role assignment does not belong to the authenticated workspace",
          code: "RBAC_TENANT_MISMATCH",
        });
      }

      // 3b. Explicit DENY overrides were already checked in step 2b above.
      // Workspace Admin role (primary or secondary multi-role) has full access within its own verified tenant
      const hasWorkspaceAdminRole =
        assignment?.role?.name === "Workspace Admin" ||
        aggregatedRoles.some((r) => r.isActive && r.name === "Workspace Admin");
      if (hasWorkspaceAdminRole) {
        return next();
      }

      // 4. Verify permission exists on primary/secondary roles or active ALLOW overrides (including normalized resource & action aliases)
      const primaryRolePermCodes: string[] = Array.isArray(assignment?.role?.permissions)
        ? assignment.role.permissions.map((rp: any) => rp.permission?.code).filter(Boolean)
        : [];
      const effectiveGranted = Array.from(
        new Set([...primaryRolePermCodes, ...aggregatedPermCodes, ...(req.user.permissions || [])])
      );
      const hasPerm = isEffectivePermissionGranted(permissionCode, effectiveGranted, userDeniedCodes);

      if (!hasPerm) {
        emitAuthSecurityAudit(req, {
          tenantId,
          actorId: req.user.userId || req.user.id || null,
          actorEmail: req.user.email || null,
          action: "RBAC_DENIED",
          category: "rbac",
          outcome: "DENIED",
          severity: "warn",
          entityType: "Permission",
          entityId: permissionCode,
          metadata: {
            permissionCode,
            reason: "RBAC_PERMISSION_DENIED",
            path: String(req.originalUrl || req.url || "").split("?")[0],
            method: req.method,
          },
        });
        return res.status(403).json({
          error: "Forbidden: You do not have permission (" + permissionCode + ") to perform this action",
          code: "RBAC_PERMISSION_DENIED",
        });
      }

      next();
    } catch (err: any) {
      return res.status(500).json({ error: "Internal authorization check error: " + err.message });
    }
  };
}
