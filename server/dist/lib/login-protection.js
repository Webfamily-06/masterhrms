"use strict";
/**
 * Per-Account Progressive Brute-Force Lockout Protection (PENTEST-005 / PERF-001 / FIX-068)
 *
 * Isolates brute-force attacks strictly to the targeted account (and optional tenant scope) so:
 * - An attacker rotating proxy IPs against `admin@company.com` is locked out after 5 wrong passwords (HTTP 423).
 * - Legitimate employees behind the same corporate office NAT IP are NEVER affected.
 * - Uses the centralized `security-cache.ts` bounded TTL abstraction (strict max capacity, TTL expiry,
 *   safe LRU eviction, and optional Redis write-through when Redis is configured).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkAccountLockout = checkAccountLockout;
exports.checkAccountLockoutAsync = checkAccountLockoutAsync;
exports.recordFailedLogin = recordFailedLogin;
exports.recordFailedLoginAsync = recordFailedLoginAsync;
exports.clearFailedLogins = clearFailedLogins;
exports.resetAllAccountLockoutsForTest = resetAllAccountLockoutsForTest;
exports.getLockoutTrackerStats = getLockoutTrackerStats;
const security_cache_1 = require("./security-cache");
const WINDOW_MS = 15 * 60 * 1000; // 15-minute sliding window
const MAX_FAILURES_BEFORE_LOCK = Math.max(3, Number(process.env.AUTH_LOCKOUT_THRESHOLD || 5));
const LOCKOUT_TIERS_MS = [
    60 * 1000, // Tier 1 (5 failures): 1 minute
    5 * 60 * 1000, // Tier 2 (10 failures): 5 minutes
    15 * 60 * 1000, // Tier 3 (15+ failures): 15 minutes
];
const MAX_TRACKED_ACCOUNTS = 50_000;
const failureStore = (0, security_cache_1.createBoundedSecurityCache)({
    namespace: "auth:login_lockout",
    maxKeys: MAX_TRACKED_ACCOUNTS,
    defaultTtlMs: WINDOW_MS + LOCKOUT_TIERS_MS[LOCKOUT_TIERS_MS.length - 1],
    serialize: (rec) => JSON.stringify(rec),
    deserialize: (raw) => {
        try {
            const parsed = JSON.parse(raw);
            if (parsed &&
                typeof parsed.failures === "number" &&
                typeof parsed.firstFailedAt === "number" &&
                typeof parsed.lockedUntil === "number" &&
                typeof parsed.lockoutTier === "number") {
                return parsed;
            }
            return null;
        }
        catch {
            return null;
        }
    },
});
function normalizeKey(email, tenantId) {
    const cleanEmail = String(email || "").trim().toLowerCase().slice(0, 254);
    if (!cleanEmail)
        return "";
    const cleanTenant = tenantId ? String(tenantId).trim().slice(0, 64) : "";
    return cleanTenant ? `${cleanTenant}:${cleanEmail}` : cleanEmail;
}
function evaluateRecordState(rec, key, now) {
    if (!rec)
        return { locked: false, retryAfterSeconds: 0, failures: 0, lockoutTier: 0 };
    if (rec.lockedUntil > now) {
        return {
            locked: true,
            retryAfterSeconds: Math.max(1, Math.ceil((rec.lockedUntil - now) / 1000)),
            failures: rec.failures,
            lockoutTier: rec.lockoutTier,
        };
    }
    // Expire stale window once lock has elapsed
    if (now - rec.firstFailedAt > WINDOW_MS) {
        failureStore.delete(key);
        return { locked: false, retryAfterSeconds: 0, failures: 0, lockoutTier: 0 };
    }
    return { locked: false, retryAfterSeconds: 0, failures: rec.failures, lockoutTier: rec.lockoutTier };
}
function computeNextFailureRecord(existing, now) {
    const base = !existing || (existing.lockedUntil <= now && now - existing.firstFailedAt > WINDOW_MS)
        ? { failures: 0, firstFailedAt: now, lockedUntil: 0, lockoutTier: 0 }
        : { ...existing };
    base.failures += 1;
    if (base.failures >= MAX_FAILURES_BEFORE_LOCK && base.failures % MAX_FAILURES_BEFORE_LOCK === 0) {
        const tierIdx = Math.min(LOCKOUT_TIERS_MS.length - 1, Math.floor(base.failures / MAX_FAILURES_BEFORE_LOCK) - 1);
        base.lockoutTier = tierIdx + 1;
        base.lockedUntil = now + LOCKOUT_TIERS_MS[tierIdx];
    }
    return base;
}
function computeRecordTtlMs(rec, now) {
    const remainingWindow = Math.max(1000, rec.firstFailedAt + WINDOW_MS - now);
    const remainingLock = rec.lockedUntil > now ? rec.lockedUntil - now : 0;
    return Math.max(remainingWindow, remainingLock);
}
function checkAccountLockout(email, tenantId) {
    const key = normalizeKey(email, tenantId);
    if (!key)
        return { locked: false, retryAfterSeconds: 0, failures: 0, lockoutTier: 0 };
    const now = Date.now();
    return evaluateRecordState(failureStore.get(key, now), key, now);
}
async function checkAccountLockoutAsync(email, tenantId) {
    const key = normalizeKey(email, tenantId);
    if (!key)
        return { locked: false, retryAfterSeconds: 0, failures: 0, lockoutTier: 0 };
    const now = Date.now();
    const rec = await failureStore.getAsync(key, now);
    return evaluateRecordState(rec, key, now);
}
function recordFailedLogin(email, tenantId) {
    const key = normalizeKey(email, tenantId);
    if (!key)
        return { locked: false, retryAfterSeconds: 0, failures: 0, lockoutTier: 0 };
    const now = Date.now();
    const nextRec = computeNextFailureRecord(failureStore.get(key, now), now);
    failureStore.set(key, nextRec, computeRecordTtlMs(nextRec, now), now);
    const locked = nextRec.lockedUntil > now;
    return {
        locked,
        retryAfterSeconds: locked ? Math.max(1, Math.ceil((nextRec.lockedUntil - now) / 1000)) : 0,
        failures: nextRec.failures,
        lockoutTier: nextRec.lockoutTier,
    };
}
const inFlightAccountOps = (0, security_cache_1.createBoundedSecurityCache)({
    namespace: "auth:login_lockout_inflight",
    maxKeys: 10_000,
    defaultTtlMs: 30_000,
});
async function recordFailedLoginAsync(email, tenantId) {
    const key = normalizeKey(email, tenantId);
    if (!key)
        return { locked: false, retryAfterSeconds: 0, failures: 0, lockoutTier: 0 };
    // Serialize concurrent increments for the same account key to avoid lost counts across async awaits
    const previous = inFlightAccountOps.get(key) ?? Promise.resolve();
    const nextOp = previous
        .catch(() => undefined)
        .then(async () => {
        const now = Date.now();
        const existing = await failureStore.getAsync(key, now);
        const nextRec = computeNextFailureRecord(existing, now);
        await failureStore.setAsync(key, nextRec, computeRecordTtlMs(nextRec, now), now);
        const locked = nextRec.lockedUntil > now;
        return {
            locked,
            retryAfterSeconds: locked ? Math.max(1, Math.ceil((nextRec.lockedUntil - now) / 1000)) : 0,
            failures: nextRec.failures,
            lockoutTier: nextRec.lockoutTier,
        };
    });
    inFlightAccountOps.set(key, nextOp, 30_000);
    try {
        return await nextOp;
    }
    finally {
        if (inFlightAccountOps.get(key) === nextOp) {
            inFlightAccountOps.delete(key);
        }
    }
}
function clearFailedLogins(email, tenantId) {
    const key = normalizeKey(email, tenantId);
    if (key)
        failureStore.delete(key);
}
function resetAllAccountLockoutsForTest() {
    failureStore.clear();
}
function getLockoutTrackerStats() {
    const now = Date.now();
    let activeLocks = 0;
    for (const rec of failureStore.values()) {
        if (rec.lockedUntil > now)
            activeLocks++;
    }
    const cacheStats = failureStore.getStats();
    const defaultStore = (0, security_cache_1.getDefaultSecurityCacheStore)();
    return {
        trackedAccounts: failureStore.size,
        activeLocks,
        maxTrackedAccounts: MAX_TRACKED_ACCOUNTS,
        threshold: MAX_FAILURES_BEFORE_LOCK,
        backend: cacheStats.backend,
        isDistributed: Boolean(defaultStore.isDistributed && cacheStats.isDistributed),
        scope: cacheStats.scope,
        evictions: cacheStats.evictions,
    };
}
