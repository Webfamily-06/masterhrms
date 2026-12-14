"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authAccountCache = void 0;
exports.invalidateAuthCache = invalidateAuthCache;
exports.requireAuth = requireAuth;
exports.requireRole = requireRole;
exports.requireSuperAdmin = requireSuperAdmin;
exports.requirePermission = requirePermission;
exports.authAccountCache = new Map();
const tenantModuleCache = new Map();
function invalidateAuthCache(userId, tenantId) {
    if (!userId && !tenantId) {
        exports.authAccountCache.clear();
        tenantModuleCache.clear();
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
async function requireAuth(req, res, next) {
    if (req.user)
        return next();
    let token;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
        token = authHeader.split(" ")[1];
    }
    else if (req.query?.token && typeof req.query.token === "string") {
        token = req.query.token;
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
        const userId = decoded.userId || decoded.id;
        if (!userId) {
            return res.status(401).json({ error: "Unauthorized: Invalid token payload" });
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
        const isImpersonating = Boolean(decoded.isImpersonating);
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
            req.originalUrl?.startsWith("/api/commerce") ||
            req.originalUrl?.startsWith("/api/auth") ||
            req.originalUrl?.startsWith("/api/webhooks") ||
            req.originalUrl?.startsWith("/api/workspace/subscription");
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
        if (!isSuper && !tenantId && !req.originalUrl.startsWith("/api/auth/")) {
            return res.status(403).json({ error: "Complete workspace onboarding first." });
        }
        // Tenant-Scoped IP Restriction Enforcement (Applies ONLY to this tenantId; Super Admins & other tenants unaffected)
        const isLogoutRoute = req.originalUrl?.startsWith("/api/auth/logout");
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
        req.tenantId = tenantId ?? undefined;
        let userPermissions = cachedPermissions || (Array.isArray(decoded.permissions) ? [...decoded.permissions] : []);
        let deniedPermissions = cachedEntry?.deniedPermissions || [];
        let permissionScopes = cachedEntry?.permissionScopes || {};
        let resolvedAssignment = cachedEntry?.roleAssignmentLoaded ? cachedEntry.roleAssignment : undefined;
        let roleAssignmentLoaded = Boolean(cachedEntry?.roleAssignmentLoaded);
        if (!cachedPermissions && tenantId && userId) {
            try {
                const db = prisma_1.rawPrisma || prisma_1.prisma;
                const [assignment, overrides] = await Promise.all([
                    db.userRoleAssignment.findUnique({
                        where: { userId_tenantId: { userId, tenantId } },
                        include: {
                            role: {
                                include: {
                                    permissions: { include: { permission: true } },
                                },
                            },
                        },
                    }),
                    db.userPermissionOverride
                        ? db.userPermissionOverride.findMany({
                            where: { userId, tenantId },
                            include: { permission: { select: { code: true } } },
                        }).catch(() => [])
                        : Promise.resolve([]),
                ]);
                resolvedAssignment = assignment;
                roleAssignmentLoaded = true;
                const roleCodes = assignment?.role?.permissions
                    ? assignment.role.permissions.map((rp) => rp.permission.code)
                    : [];
                const eff = (0, permission_matcher_1.resolveEffectivePermissions)({
                    rolePermissions: Array.from(new Set([...userPermissions, ...roleCodes])),
                    roleScopes: assignment?.role?.permissionScopes || undefined,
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
            }
            catch { }
        }
        // Unify effective roles from active WorkspaceRole assignment (prevents dual-role split-brain — DEFECT-019)
        if (resolvedAssignment?.role?.isActive) {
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
            else if (["manager", "team lead", "department head"].includes(wsName)) {
                if (!roles.includes("manager"))
                    roles.push("manager");
            }
        }
        // Default system role administrative permissions
        const rawRoleNames = roles;
        if (rawRoleNames.includes("super_admin") ||
            rawRoleNames.includes("Workspace Admin") ||
            rawRoleNames.includes("admin") ||
            rawRoleNames.includes("hr_admin") ||
            rawRoleNames.includes("hr_manager")) {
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
            isImpersonating,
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
                        tenantModuleCache.set(tenantId, modEntry);
                    }
                    catch {
                        modEntry = { disabledModules: new Set(), expiresAt: Date.now() + 15000 };
                    }
                }
                if (modEntry.disabledModules.has(moduleKey)) {
                    return res.status(403).json({
                        error: "Forbidden: The " + moduleKey.toUpperCase() + " module is currently disabled for this workspace",
                    });
                }
            }
            // Super Admin actively impersonating a verified tenant acts with full Workspace Admin authority
            if (req.user.isImpersonating && req.user.roles.includes("super_admin") && tenantId) {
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
            // 3b. Enforce explicit DENY overrides first (takes precedence over role AND Workspace Admin)
            const userDeniedCodes = Array.isArray(req.user.deniedPermissions)
                ? req.user.deniedPermissions
                : [];
            if (userDeniedCodes.length > 0 && (0, permission_matcher_1.matchesPermissionCode)(permissionCode, userDeniedCodes)) {
                return res.status(403).json({
                    error: `Forbidden: Permission (${permissionCode}) is explicitly denied for your account`,
                    code: "RBAC_EXPLICIT_DENY",
                });
            }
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
