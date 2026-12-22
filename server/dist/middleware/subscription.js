"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.invalidateSubscriptionCache = invalidateSubscriptionCache;
exports.requireActiveSubscription = requireActiveSubscription;
const prisma_1 = require("../prisma");
const jwt_1 = require("../lib/jwt");
const bounded_cache_1 = require("../lib/bounded-cache");
// CHK-09.07 & CHK-10.06: Bounded LRU+TTL cache with in-flight stampede protection & write invalidation
const subscriptionCache = new bounded_cache_1.BoundedCache({
    maxEntries: 2000,
    defaultTtlMs: 60_000,
    jitterFraction: 0.1,
});
function invalidateSubscriptionCache(tenantId) {
    if (tenantId) {
        subscriptionCache.delete(`tenant:${tenantId}:subscription:latest`);
    }
    else {
        subscriptionCache.clear();
    }
}
const SAFE_PREFIXES = [
    "/api/billing",
    "/api/v1/billing",
    "/api/auth",
    "/api/v1/auth",
    "/api/webhooks",
    "/api/v1/webhooks",
    "/api/health",
    "/api/public",
    "/api/v1/public",
    "/api/calendar/public",
    "/api/v1/settings",
    "/api/v1/media",
    "/api/super",
    "/api/v1/super",
    "/api/digital-id/verify",
    "/api/v1/digital-id/verify",
    "/api/workspace/subscription",
    "/api/v1/workspace/subscription",
    "/api/workspace/check-slug",
    "/api/workspace/public",
];
async function requireActiveSubscription(req, res, next) {
    req._tStart = Date.now();
    try {
        // 1. CORS Preflight requests allowed (HEAD shares GET routing and must not bypass subscription checks)
        if (req.method === "OPTIONS") {
            return next();
        }
        // 2. Safe routes (billing, auth, webhooks, health, public, super, subscription status) always allowed
        const url = req.originalUrl || req.url || "";
        if (SAFE_PREFIXES.some((p) => url.startsWith(p))) {
            return next();
        }
        // 3. Platform Super Admin and impersonation bypass
        if (req.user?.roles?.includes("super_admin") || req.user?.isImpersonating) {
            return next();
        }
        // Check token if req.user is not yet populated
        let tenantId = req.user?.tenantId || req.tenantId || req.tenantContext?.tenantId;
        const authHeader = req.headers?.authorization;
        if (!tenantId && authHeader && authHeader.startsWith("Bearer ")) {
            try {
                const token = authHeader.split(" ")[1];
                const decoded = (0, jwt_1.verifyToken)(token);
                if (decoded.roles?.includes("super_admin") || decoded.isImpersonating) {
                    return next();
                }
                tenantId = decoded.tenantId;
            }
            catch {
                // Downstream requireAuth will reject if invalid
                return next();
            }
        }
        if (!tenantId) {
            return next();
        }
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const cacheKey = `tenant:${tenantId}:subscription:latest`;
        const sub = await subscriptionCache.getOrLoad(cacheKey, () => db.tenantSubscription.findFirst({
            where: { tenantId },
            orderBy: { createdAt: "desc" },
            include: { plan: true },
        }));
        if (!sub) {
            return next();
        }
        // 4. Suspension Enforcement: All business APIs blocked for suspended or cancelled workspaces
        if (["suspended", "cancelled"].includes(sub.status)) {
            return res.status(402).json({
                error: "Workspace account is suspended. Access to business operations is locked.",
                code: "SUBSCRIPTION_SUSPENDED",
                status: sub.status,
                tenantId,
                planName: sub.plan?.name || "Active Plan",
            });
        }
        // 5. Expiration Enforcement: All business APIs blocked once expiresAt timestamp is in the past
        if (sub.expiresAt && new Date(sub.expiresAt).getTime() < Date.now()) {
            return res.status(402).json({
                error: "Workspace subscription has expired. Access to business operations is locked.",
                code: "SUBSCRIPTION_EXPIRED",
                status: "expired",
                expiresAt: sub.expiresAt,
                tenantId,
                planName: sub.plan?.name || "Standard Plan",
            });
        }
        next();
    }
    catch (err) {
        console.error("[requireActiveSubscription] error:", err?.message || err);
        next(err);
    }
}
