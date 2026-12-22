"use strict";
/**
 * Short-TTL, size-bounded in-memory cache for GET /api/auth/me responses.
 * Keyed strictly by (userId, tenantId, impersonation/PQC context) so repeated
 * workspace page loads resolve in < 50 ms without ever leaking data across
 * tenants, users, or impersonation boundaries.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.authMeCache = exports.AuthMeCacheStore = exports.AUTH_ME_CACHE_MAX_ENTRIES = exports.AUTH_ME_CACHE_TTL_MS = void 0;
exports.onAuthMeCacheInvalidate = onAuthMeCacheInvalidate;
exports.buildAuthMeCacheKey = buildAuthMeCacheKey;
exports.getCachedAuthMe = getCachedAuthMe;
exports.setCachedAuthMe = setCachedAuthMe;
exports.invalidateAuthMeCache = invalidateAuthMeCache;
exports.AUTH_ME_CACHE_TTL_MS = 20_000; // 20s short-TTL window
exports.AUTH_ME_CACHE_MAX_ENTRIES = 500;
class AuthMeCacheStore {
    store = new Map();
    ttlMs;
    maxEntries;
    hits = 0;
    misses = 0;
    constructor(options) {
        this.ttlMs = options?.ttlMs ?? exports.AUTH_ME_CACHE_TTL_MS;
        this.maxEntries = options?.maxEntries ?? exports.AUTH_ME_CACHE_MAX_ENTRIES;
    }
    buildKey(input) {
        const uid = String(input.userId || "").trim();
        const tid = String(input.tenantId || "platform").trim() || "platform";
        const imp = input.isImpersonating
            ? `imp:${String(input.impersonatorEmail || "super").trim()}`
            : "std";
        const pqc = input.pqcVerified
            ? `pqc:${String(input.pqcAlg || "")}:${String(input.pqcKid || "")}`
            : "nopqc";
        return `${uid}::${tid}::${imp}::${pqc}`;
    }
    get(key, now = Date.now()) {
        const entry = this.store.get(key);
        if (!entry) {
            this.misses++;
            return null;
        }
        if (now >= entry.expiresAt) {
            this.store.delete(key);
            this.misses++;
            return null;
        }
        // Refresh LRU position on hit
        this.store.delete(key);
        this.store.set(key, entry);
        this.hits++;
        return entry.payload;
    }
    set(key, meta, payload, now = Date.now(), ttlOverrideMs) {
        // Evict expired or oldest entries if at capacity
        if (this.store.has(key)) {
            this.store.delete(key);
        }
        else if (this.store.size >= this.maxEntries) {
            this.pruneExpired(now);
            while (this.store.size >= this.maxEntries) {
                const oldestKey = this.store.keys().next().value;
                if (oldestKey === undefined)
                    break;
                this.store.delete(oldestKey);
            }
        }
        const ttl = ttlOverrideMs ?? this.ttlMs;
        const tid = String(meta.tenantId || "platform").trim() || "platform";
        const rTid = String(meta.resolvedTenantId || tid).trim() || tid;
        this.store.set(key, {
            userId: meta.userId,
            tenantId: tid,
            resolvedTenantId: rTid,
            payload,
            expiresAt: now + ttl,
        });
    }
    invalidate(userId, tenantId) {
        if (!userId && !tenantId) {
            const removed = this.store.size;
            this.store.clear();
            return removed;
        }
        let removed = 0;
        for (const [key, entry] of this.store.entries()) {
            const userMatches = !userId || entry.userId === userId;
            const tenantMatches = !tenantId || entry.tenantId === tenantId || entry.resolvedTenantId === tenantId;
            if (userMatches && tenantMatches) {
                this.store.delete(key);
                removed++;
            }
        }
        return removed;
    }
    pruneExpired(now = Date.now()) {
        let removed = 0;
        for (const [key, entry] of this.store.entries()) {
            if (now >= entry.expiresAt) {
                this.store.delete(key);
                removed++;
            }
        }
        return removed;
    }
    size() {
        return this.store.size;
    }
    stats() {
        return {
            size: this.store.size,
            maxEntries: this.maxEntries,
            ttlMs: this.ttlMs,
            hits: this.hits,
            misses: this.misses,
        };
    }
    clear() {
        this.store.clear();
        this.hits = 0;
        this.misses = 0;
    }
}
exports.AuthMeCacheStore = AuthMeCacheStore;
exports.authMeCache = new AuthMeCacheStore();
const authMeInvalidationListeners = new Set();
function onAuthMeCacheInvalidate(listener) {
    authMeInvalidationListeners.add(listener);
    return () => {
        authMeInvalidationListeners.delete(listener);
    };
}
function buildAuthMeCacheKey(input) {
    return exports.authMeCache.buildKey(input);
}
function getCachedAuthMe(key, now) {
    return exports.authMeCache.get(key, now);
}
function setCachedAuthMe(key, meta, payload, now) {
    exports.authMeCache.set(key, meta, payload, now);
}
function invalidateAuthMeCache(userId, tenantId) {
    const removed = exports.authMeCache.invalidate(userId, tenantId);
    for (const listener of authMeInvalidationListeners) {
        try {
            listener(userId, tenantId);
        }
        catch {
            // Never allow downstream cache listeners to break auth invalidation
        }
    }
    return removed;
}
