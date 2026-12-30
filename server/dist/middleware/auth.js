"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.QUERY_TOKEN_ALLOWED_PATTERNS = exports.isTokenRevokedInSecurityCache = exports.revokeTokenInSecurityCache = exports.authAccountCache = exports.WORKSPACE_USER_ACCESS_GROUP = void 0;
exports.buildWorkspaceUserDisabledKey = buildWorkspaceUserDisabledKey;
exports.isWorkspaceUserDisabled = isWorkspaceUserDisabled;
exports.getAuthSecurityCacheStats = getAuthSecurityCacheStats;
exports.invalidateAuthCache = invalidateAuthCache;
exports.isQueryTokenAllowedRequest = isQueryTokenAllowedRequest;
exports.requireAuth = requireAuth;
exports.requireRole = requireRole;
exports.requireSuperAdmin = requireSuperAdmin;
exports.requirePermission = requirePermission;
const auth_me_cache_1 = require("../lib/auth-me-cache");
const security_cache_1 = require("../lib/security-cache");
Object.defineProperty(exports, "isTokenRevokedInSecurityCache", { enumerable: true, get: function () { return security_cache_1.isTokenRevokedInSecurityCache; } });
Object.defineProperty(exports, "revokeTokenInSecurityCache", { enumerable: true, get: function () { return security_cache_1.revokeTokenInSecurityCache; } });
exports.WORKSPACE_USER_ACCESS_GROUP = "user_access";
function buildWorkspaceUserDisabledKey(userId) {
    return `user_disabled:${userId}`;
}
async function isWorkspaceUserDisabled(tenantId, userId) {
    if (!tenantId || !userId)
        return false;
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        if (!db?.setting?.findFirst)
            return false;
        const row = await db.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: exports.WORKSPACE_USER_ACCESS_GROUP,
                key: buildWorkspaceUserDisabledKey(userId),
            },
            select: { valueJson: true },
        });
        if (!row)
            return false;
        const val = row.valueJson;
        return val === true || val?.disabled === true;
    }
    catch {
        return false;
    }
}
const AUTH_ACCOUNT_CACHE_TTL_MS = 60_000;
const AUTH_ACCOUNT_CACHE_MAX_KEYS = 10_000;
const TENANT_MODULE_CACHE_TTL_MS = 60_000;
const TENANT_MODULE_CACHE_MAX_KEYS = 2_000;
exports.authAccountCache = (0, security_cache_1.createBoundedSecurityCache)({
    namespace: "auth:account",
    maxKeys: AUTH_ACCOUNT_CACHE_MAX_KEYS,
    defaultTtlMs: AUTH_ACCOUNT_CACHE_TTL_MS,
});
const tenantModuleCache = (0, security_cache_1.createBoundedSecurityCache)({
    namespace: "auth:tenant_modules",
    maxKeys: TENANT_MODULE_CACHE_MAX_KEYS,
    defaultTtlMs: TENANT_MODULE_CACHE_TTL_MS,
});
function getAuthSecurityCacheStats() {
    const store = (0, security_cache_1.getDefaultSecurityCacheStore)();
    return {
        backend: store.backend,
        isDistributed: store.isDistributed,
        scope: store.isDistributed ? "distributed_redis" : "process_local_bounded",
        accountCache: exports.authAccountCache.getStats(),
        tenantModuleCache: tenantModuleCache.getStats(),
    };
}
function invalidateAuthCache(userId, tenantId) {
    (0, auth_me_cache_1.invalidateAuthMeCache)(userId, tenantId);
    if (!userId && !tenantId) {
        exports.authAccountCache.clear();
        tenantModuleCache.clear();
        // Never clear revocations in production; reset between isolated test cases when running under test/Vitest
        if (process.env.NODE_ENV === "test" || process.env.VITEST) {
            (0, security_cache_1.clearRevokedTokensForTest)();
        }
        return;
    }
    if (tenantId) {
        tenantModuleCache.delete(tenantId);
    }
    else {
        tenantModuleCache.clear();
    }
    for (const key of Array.from(exports.authAccountCache.keys())) {
        const [uId, tId] = key.split(":");
        if ((!userId || uId === userId) && (!tenantId || tId === tenantId)) {
            exports.authAccountCache.delete(key);
        }
    }
}
const jwt_1 = require("../lib/jwt");
const pqc_crypto_1 = require("../lib/pqc-crypto");
const prisma_1 = require("../prisma");
const workspace_policy_service_1 = require("../services/workspace-policy.service");
const device_session_service_1 = require("../services/device-session.service");
const tenant_ip_restriction_service_1 = require("../services/tenant-ip-restriction.service");
const permission_matcher_1 = require("../lib/permission-matcher");
const role_templates_service_1 = require("../services/rbac/role-templates.service");
/**
 * Wave 2.2: Explicit allowlist of GET/HEAD download, media stream, PDF, attachment,
 * asset preview, export, and SSE endpoints where browser navigation / <img src> / EventSource
 * cannot attach an Authorization header and therefore may pass ?token=<jwt>.
 * All standard JSON API endpoints MUST authenticate via Authorization: Bearer or auth cookie.
 */
exports.QUERY_TOKEN_ALLOWED_PATTERNS = [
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
function isQueryTokenAllowedRequest(req) {
    const method = String(req.method || "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") {
        return false;
    }
    const rawUrl = String(req.originalUrl || `${req.baseUrl || ""}${req.path || ""}` || req.url || "");
    const rawPathname = rawUrl.split("?")[0] || "";
    // Reject path-traversal / encoded traversal tricks before allowlist evaluation
    if (!rawPathname ||
        rawPathname.includes("..") ||
        rawPathname.includes("\\") ||
        rawPathname.includes("\0") ||
        /%2e|%2f|%5c/i.test(rawPathname)) {
        return false;
    }
    const normalized = rawPathname.replace(/\/{2,}/g, "/").replace(/\/+$/, "") || "/";
    return exports.QUERY_TOKEN_ALLOWED_PATTERNS.some((pattern) => pattern.test(normalized));
}
async function requireAuth(req, res, next) {
    if (req.user)
        return next();
    let token;
    const authHeader = req.headers.authorization;
    const rawQueryToken = req.query?.token && typeof req.query.token === "string" ? req.query.token.trim() : "";
    const rawBearer = authHeader && authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : "";
    const validBearer = rawBearer && rawBearer !== "null" && rawBearer !== "undefined" ? rawBearer : "";
    if (validBearer) {
        token = validBearer;
    }
    else if (req.cookies?.hrms_auth_token) {
        token = req.cookies.hrms_auth_token;
    }
    else if (req.cookies?.auth_token) {
        token = req.cookies.auth_token;
    }
    else if (req.cookies?.token) {
        token = req.cookies.token;
    }
    else if (rawQueryToken) {
        if (!isQueryTokenAllowedRequest(req)) {
            return res.status(401).json({
                error: "Unauthorized: Query-string ?token= authentication is restricted to allowlisted download, media, PDF, and SSE endpoints. Use Authorization: Bearer header or auth cookie.",
                code: "QUERY_TOKEN_NOT_ALLOWED",
            });
        }
        token = rawQueryToken;
    }
    if (!token) {
        return res.status(401).json({ error: "Unauthorized: Missing or invalid token format" });
    }
    try {
        const decoded = (0, jwt_1.verifyToken)(token);
        if (decoded.mfaPending)
            return res.status(401).json({ error: "Complete two-factor verification first." });
        let pqcVerified = token.includes("~");
        const rawPqcSig = req.headers["x-pqc-signature"];
        const pqcSigHeader = Array.isArray(rawPqcSig) ? rawPqcSig[0] : rawPqcSig;
        if (!pqcVerified && typeof pqcSigHeader === "string" && pqcSigHeader.trim().length > 0) {
            const pqcCheck = (0, pqc_crypto_1.verifyJwtWithPqc)(token, pqcSigHeader.trim(), decoded.pqcSigHash, decoded.pqcKid);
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
        if (decoded.alumniOnly === true) {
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
            const allowed = ALUMNI_ALLOWED_PREFIXES.some((prefix) => reqPath === prefix || reqPath.startsWith(`${prefix}/`));
            if (!allowed) {
                return res.status(403).json({
                    error: "Forbidden: Alumni portal sessions are restricted strictly to read-only alumni records.",
                    code: "ALUMNI_SCOPE_RESTRICTED",
                });
            }
        }
        const userId = decoded.userId || decoded.id;
        if (!userId) {
            return res.status(401).json({ error: "Unauthorized: Invalid token payload" });
        }
        // FIX-068: Fail-closed check against centralized security-cache revocation store
        if (await (0, security_cache_1.isTokenRevokedInSecurityCache)(decoded.sessionId, decoded.tenantId)) {
            return res.status(401).json({
                error: "Unauthorized: Session has been revoked",
                code: "SESSION_REVOKED",
            });
        }
        const db = prisma_1.rawPrisma || prisma_1.prisma;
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
            void (0, security_cache_1.revokeTokenInSecurityCache)(session.id, 3600, session.tenantId).catch(() => { });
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
        (0, device_session_service_1.touchSession)(session.id).catch(() => { });
        const cacheKey = `${userId}:${decoded.tenantId || "default"}`;
        const cachedEntry = exports.authAccountCache.get(cacheKey);
        let account = null;
        let cachedPermissions = null;
        if (cachedEntry && cachedEntry.expiresAt > Date.now()) {
            account = cachedEntry.account;
            cachedPermissions = cachedEntry.userPermissions;
        }
        else {
            account = await db.user.findUnique({ where: { id: userId }, include: { profile: true, roles: true } });
        }
        if (!account)
            return res.status(401).json({ error: "Account no longer exists." });
        const isSuper = account.roles.some((r) => r.role === "super_admin");
        const isImpersonating = Boolean(isSuper &&
            decoded.isImpersonating &&
            (!decoded.impersonatorUserId || decoded.impersonatorUserId === userId));
        // Host-to-JWT Tenant Binding Enforcement
        const resolvedTenant = req.resolvedTenant;
        // Impersonation is session-scoped: the signed token's tenant wins over any persisted profile tenant,
        // so multiple Super Admin tabs can impersonate different workspaces without overwriting each other.
        let tenantId = isSuper && isImpersonating && decoded.tenantId
            ? decoded.tenantId
            : account.profile?.tenantId || (isSuper && decoded.tenantId ? decoded.tenantId : null);
        if (resolvedTenant) {
            if (!isSuper && !isImpersonating) {
                // Strict isolation: non-super-admin tokens cannot access a foreign host workspace
                if (tenantId && tenantId !== resolvedTenant.id) {
                    return res.status(403).json({
                        error: "Tenant host mismatch: Authenticated workspace does not match the requested host workspace.",
                        code: "TENANT_HOST_MISMATCH",
                        hostTenantId: resolvedTenant.id,
                        hostSlug: resolvedTenant.slug,
                        tokenTenantId: tenantId,
                    });
                }
            }
            else if (isImpersonating) {
                // Impersonated tokens must match the target host workspace
                const targetTenantId = decoded.tenantId || tenantId;
                if (targetTenantId && targetTenantId !== resolvedTenant.id) {
                    return res.status(403).json({
                        error: "Tenant host mismatch: Impersonation token is not valid for this host workspace.",
                        code: "TENANT_HOST_MISMATCH",
                        hostTenantId: resolvedTenant.id,
                        hostSlug: resolvedTenant.slug,
                        tokenTenantId: targetTenantId,
                    });
                }
            }
            else if (isSuper) {
                // Explicit audited Super Admin access to tenant workspace
                tenantId = resolvedTenant.id;
                try {
                    const db = prisma_1.rawPrisma || prisma_1.prisma;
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
                }
                catch (auditErr) {
                    console.warn("[requireAuth] Super admin host audit record error:", auditErr?.message);
                }
            }
        }
        const baseRoles = account.roles
            .filter((r) => r.role === "super_admin" || r.tenantId === tenantId)
            .map((r) => r.role);
        // P22-SEC-001: Strictly sandbox impersonation sessions to target tenant admin scope (strip super_admin privileges)
        const roles = isSuper && isImpersonating && tenantId
            ? ["tenant_admin", "admin", "workspace_admin", "hr_admin"]
            : [...baseRoles];
        const isSafeRoute = req.originalUrl?.startsWith("/api/billing") ||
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
                (0, workspace_policy_service_1.assertWorkspaceActive)(await (0, workspace_policy_service_1.getWorkspacePolicy)(tenantId));
            }
            catch (error) {
                const isExp = error.message?.includes("expired");
                return res.status(402).json({
                    error: error.message || "Subscription is not active. Please renew to continue.",
                    code: isExp ? "SUBSCRIPTION_EXPIRED" : "SUBSCRIPTION_SUSPENDED",
                });
            }
        }
        if (!isSuper &&
            !tenantId &&
            !req.originalUrl.startsWith("/api/auth/") &&
            !req.originalUrl.startsWith("/api/v1/auth/")) {
            return res.status(403).json({ error: "Complete workspace onboarding first." });
        }
        // Tenant-Scoped IP Restriction Enforcement (Applies ONLY to this tenantId; Super Admins & other tenants unaffected)
        const isLogoutRoute = req.originalUrl?.startsWith("/api/auth/logout") ||
            req.originalUrl?.startsWith("/api/v1/auth/logout");
        if (!isSuper && tenantId && !isPreflight && !isLogoutRoute) {
            const ipCheck = await (0, tenant_ip_restriction_service_1.checkTenantIpAccess)(tenantId, req, isSuper);
            if (!ipCheck.allowed) {
                return res.status(403).json({
                    error: ipCheck.reason || "Access restricted by your organization's IP Restriction policy.",
                    code: "TENANT_IP_RESTRICTED",
                    clientIp: ipCheck.clientIp,
                });
            }
        }
        // M-P0-17: Enforce durable workspace-level disabled flag without destroying RBAC UserRoleAssignment
        let workspaceDisabled = false;
        if (!isSuper && tenantId && userId) {
            if (cachedEntry && cachedEntry.expiresAt > Date.now() && typeof cachedEntry.isWorkspaceDisabled === "boolean") {
                workspaceDisabled = cachedEntry.isWorkspaceDisabled;
            }
            else {
                workspaceDisabled = await isWorkspaceUserDisabled(tenantId, userId);
            }
            if (workspaceDisabled) {
                return res.status(403).json({
                    error: "Your login account for this workspace has been deactivated. Please contact your administrator.",
                    code: "ACCOUNT_DEACTIVATED",
                });
            }
        }
        req.tenantId = tenantId ?? undefined;
        let userPermissions = cachedPermissions || (Array.isArray(decoded.permissions) ? [...decoded.permissions] : []);
        let deniedPermissions = cachedEntry?.deniedPermissions || [];
        let permissionScopes = cachedEntry?.permissionScopes || {};
        let resolvedAssignment = cachedEntry?.roleAssignmentLoaded ? cachedEntry.roleAssignment : undefined;
        let roleAssignmentLoaded = Boolean(cachedEntry?.roleAssignmentLoaded);
        if (!cachedPermissions && tenantId && userId) {
            try {
                const db = prisma_1.rawPrisma || prisma_1.prisma;
                const [aggregatedRoles, overrides] = await Promise.all([
                    (0, role_templates_service_1.resolveAggregatedMultiRoleAssignment)(db, tenantId, userId),
                    db.userPermissionOverride
                        ? db.userPermissionOverride.findMany({
                            where: { userId, tenantId },
                            include: { permission: { select: { code: true } } },
                        }).catch(() => [])
                        : Promise.resolve([]),
                ]);
                resolvedAssignment = aggregatedRoles.primaryAssignment;
                roleAssignmentLoaded = true;
                const roleCodes = aggregatedRoles.permissionCodes;
                const eff = (0, permission_matcher_1.resolveEffectivePermissions)({
                    rolePermissions: Array.from(new Set([...userPermissions, ...roleCodes])),
                    roleScopes: Object.keys(aggregatedRoles.permissionScopes).length > 0
                        ? aggregatedRoles.permissionScopes
                        : (resolvedAssignment?.role?.permissionScopes || undefined),
                    overrides: (overrides || []).map((ov) => ({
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
                        if (!roles.includes(rKey))
                            roles.push(rKey);
                    }
                }
            }
            catch { }
        }
        // Unify effective roles from active WorkspaceRole assignment (prevents dual-role split-brain — DEFECT-019)
        // FIX-016: Alumni-only sessions NEVER inherit active workspace role grants or admin permissions
        if (decoded.alumniOnly === true) {
            roles.splice(0, roles.length, "alumni");
            userPermissions = [];
            deniedPermissions = [];
            permissionScopes = {};
        }
        else if (resolvedAssignment?.role?.isActive) {
            const wsName = String(resolvedAssignment.role.name || "").toLowerCase().trim();
            if (["workspace admin", "tenant admin", "administrator", "owner"].includes(wsName)) {
                for (const r of ["admin", "tenant_admin", "workspace_admin", "hr_admin"]) {
                    if (!roles.includes(r))
                        roles.push(r);
                }
            }
            else if (["hr manager", "hr admin", "hr administrator", "human resources"].includes(wsName)) {
                for (const r of ["hr_admin", "hr_manager"]) {
                    if (!roles.includes(r))
                        roles.push(r);
                }
            }
            else if (["store manager", "store_manager", "branch manager", "retail manager"].includes(wsName)) {
                for (const r of ["store_manager", "manager"]) {
                    if (!roles.includes(r))
                        roles.push(r);
                }
            }
            else if (["cashier", "pos cashier", "till operator"].includes(wsName)) {
                if (!roles.includes("cashier"))
                    roles.push("cashier");
            }
            else if (["manager", "team lead", "department head"].includes(wsName)) {
                if (!roles.includes("manager"))
                    roles.push("manager");
            }
        }
        // Default system role administrative permissions
        const rawRoleNames = roles;
        if (decoded.alumniOnly !== true &&
            (rawRoleNames.includes("super_admin") ||
                rawRoleNames.includes("Workspace Admin") ||
                rawRoleNames.includes("admin") ||
                rawRoleNames.includes("hr_admin") ||
                rawRoleNames.includes("hr_manager"))) {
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
            userPermissions = userPermissions.filter((code) => !(0, permission_matcher_1.matchesPermissionCode)(code, deniedPermissions));
        }
        const effectiveCacheKey = `${userId}:${tenantId || decoded.tenantId || "default"}`;
        const cacheRecord = {
            account,
            userPermissions,
            deniedPermissions,
            permissionScopes,
            permissionVersion: account.permissionVersion ?? 1,
            roleAssignment: resolvedAssignment,
            roleAssignmentLoaded,
            isWorkspaceDisabled: workspaceDisabled,
            expiresAt: Date.now() + 60000,
        };
        exports.authAccountCache.set(cacheKey, cacheRecord);
        if (effectiveCacheKey !== cacheKey) {
            exports.authAccountCache.set(effectiveCacheKey, cacheRecord);
        }
        req.user = {
            ...decoded,
            sessionId: session.id,
            userId,
            tenantId: tenantId ?? null,
            roles,
            pqcVerified,
            pqcAuthProtocol: pqcVerified ? "HYBRID-PQC-AUTH-V1" : "HS256-COMPAT",
            workspaceRole: isSuper && isImpersonating && tenantId
                ? "Workspace Admin"
                : resolvedAssignment?.role?.name || decoded.workspaceRole,
            permissions: userPermissions,
            deniedPermissions,
            permissionScopes,
            permissionVersion: account.permissionVersion ?? 1,
            isImpersonating: Boolean(isSuper && isImpersonating && tenantId),
            isSuperAdminImpersonating: Boolean(isSuper && isImpersonating && tenantId),
            profile: account.profile
                ? {
                    fullName: account.profile.fullName || account.email?.split("@")[0] || "User",
                    avatarUrl: account.profile.avatarUrl || null,
                }
                : undefined,
        };
        req.user.id = userId;
        next();
    }
    catch (err) {
        if (["JsonWebTokenError", "TokenExpiredError", "NotBeforeError"].includes(err.name)) {
            return res.status(401).json({ error: "Unauthorized: Token expired or invalid" });
        }
        console.error("[requireAuth] Error:", err?.message || err);
        return res.status(503).json({ error: err?.message || "Unable to verify workspace access. Please retry." });
    }
}
function requireRole(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        const hasRole = req.user.roles.some((r) => allowedRoles.includes(r));
        if (!hasRole) {
            return res.status(403).json({ error: "Forbidden: Insufficient permissions" });
        }
        next();
    };
}
function requireSuperAdmin(req, res, next) {
    return requireRole("super_admin")(req, res, next);
}
/**
 * requirePermission - Dynamic permission validator
 * Resolves user role, active status, module enablement, and action permission.
 * Format: module.resource.action (e.g. finance.invoices.view)
 */
function requirePermission(permissionCode) {
    return async (req, res, next) => {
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
            const db = prisma_1.rawPrisma || prisma_1.prisma;
            if (moduleKey && !platformBuckets.has(moduleKey)) {
                let modEntry = tenantModuleCache.get(tenantId);
                if (!modEntry || modEntry.expiresAt <= Date.now()) {
                    try {
                        const mods = await db.tenantModule.findMany({
                            where: { tenantId, isEnabled: false },
                            select: { moduleKey: true },
                        });
                        modEntry = {
                            disabledModules: new Set(mods.map((m) => m.moduleKey)),
                            expiresAt: Date.now() + 60000,
                        };
                        tenantModuleCache.set(tenantId, modEntry, TENANT_MODULE_CACHE_TTL_MS);
                    }
                    catch {
                        modEntry = { disabledModules: new Set(), expiresAt: Date.now() + 15000 };
                        tenantModuleCache.set(tenantId, modEntry, 15_000);
                    }
                }
                if (modEntry.disabledModules.has(moduleKey)) {
                    return res.status(403).json({
                        error: "Forbidden: The " + moduleKey.toUpperCase() + " module is currently disabled for this workspace",
                    });
                }
            }
            // 2b. Enforce explicit DENY overrides before any administrative/impersonation grant
            const userDeniedCodes = Array.isArray(req.user.deniedPermissions)
                ? req.user.deniedPermissions
                : [];
            if (userDeniedCodes.length > 0 && (0, permission_matcher_1.matchesPermissionCode)(permissionCode, userDeniedCodes)) {
                return res.status(403).json({
                    error: `Forbidden: Permission (${permissionCode}) is explicitly denied for your account`,
                    code: "RBAC_EXPLICIT_DENY",
                });
            }
            // Verified Super Admin actively impersonating a tenant acts with full Workspace Admin authority
            // (P22-SEC-001 strips "super_admin" from req.user.roles during impersonation, so rely on the
            // server-verified isSuperAdminImpersonating flag set by requireAuth.)
            const isVerifiedSuperImpersonation = Boolean(req.user.isImpersonating &&
                (req.user.isSuperAdminImpersonating || req.user.roles.includes("super_admin")) &&
                tenantId);
            if (isVerifiedSuperImpersonation) {
                return next();
            }
            // 3. Resolve User Role Assignment (reuse cached assignment from requireAuth when fresh)
            const cacheKey = `${req.user.userId}:${tenantId}`;
            const cachedAuth = exports.authAccountCache.get(cacheKey);
            let assignment = null;
            if (cachedAuth && cachedAuth.expiresAt > Date.now() && cachedAuth.roleAssignmentLoaded) {
                assignment = cachedAuth.roleAssignment;
            }
            else {
                try {
                    assignment = await db.userRoleAssignment.findUnique({
                        where: {
                            userId_tenantId: {
                                userId: req.user.userId,
                                tenantId,
                            },
                        },
                        include: {
                            role: {
                                include: {
                                    permissions: {
                                        include: { permission: true },
                                    },
                                },
                            },
                        },
                    });
                    if (cachedAuth && cachedAuth.expiresAt > Date.now()) {
                        cachedAuth.roleAssignment = assignment;
                        cachedAuth.roleAssignmentLoaded = true;
                    }
                }
                catch {
                    assignment = null;
                }
            }
            // SEC-009: Deny-by-default RBAC enforcement.
            // Never bypass permission checks when role assignment is missing, inactive, or belongs to a different tenant.
            if (!assignment || !assignment.role || !assignment.role.isActive) {
                return res.status(403).json({
                    error: "Forbidden: No active role assigned in this workspace",
                    code: "RBAC_NO_ACTIVE_ROLE",
                });
            }
            if (assignment.tenantId !== tenantId || (assignment.role.tenantId && assignment.role.tenantId !== tenantId)) {
                return res.status(403).json({
                    error: "Forbidden: Role assignment does not belong to the authenticated workspace",
                    code: "RBAC_TENANT_MISMATCH",
                });
            }
            // 3b. Explicit DENY overrides were already checked in step 2b above.
            // Workspace Admin role has full access within its own verified tenant (unless explicitly denied above)
            if (assignment.role.name === "Workspace Admin") {
                return next();
            }
            // 4. Verify permission exists on role or active ALLOW overrides (including normalized resource & action aliases)
            const rolePermCodes = Array.isArray(assignment.role.permissions)
                ? assignment.role.permissions.map((rp) => rp.permission?.code).filter(Boolean)
                : [];
            const effectiveGranted = Array.from(new Set([...rolePermCodes, ...(req.user.permissions || [])]));
            const hasPerm = (0, permission_matcher_1.isEffectivePermissionGranted)(permissionCode, effectiveGranted, userDeniedCodes);
            if (!hasPerm) {
                return res.status(403).json({
                    error: "Forbidden: You do not have permission (" + permissionCode + ") to perform this action",
                    code: "RBAC_PERMISSION_DENIED",
                });
            }
            next();
        }
        catch (err) {
            return res.status(500).json({ error: "Internal authorization check error: " + err.message });
        }
    };
}
